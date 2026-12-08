// R4 — takeover credential and acquisition-side staged re-verification (F4).
// A credential is issued only when every hard condition is TRUE. The fetched asset is placed in an isolated
// staging directory, re-verified member by member against the credential (closure, checkpoint, environment,
// authorisation), and only then committed to `ready/` by a same-volume rename. A ready directory counts only if its
// receipt marker exists and the members still match it; a result directory alone never implies success.
import { createHash } from 'node:crypto';
import { mkdir, readdir, readFile, rename, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { canonicalize, digest } from '../../graph-core/src/serialize.mjs';
import { JUDGE_VERSION } from './judge.mjs';

export const RECEIPT_MARKER = '.takeover-receipt.json';
const invalid = (message, code = 'INVALID_INPUT') => Object.assign(new Error(message), { code });

export function normalizeSelection(selection) {
  return {
    assetId: selection.assetId,
    version: selection.version,
    closure: [...selection.closure].map((m) => ({ path: m.path, digest: m.digest, bytes: m.bytes })).sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0)),
    checkpointDigest: selection.checkpointDigest,
  };
}

function credentialBody(c) {
  const { credentialId, ...rest } = c;
  return rest;
}

export function issueTakeoverCredential({ requirements, judgmentSet, selection, environment, evidence, authorization, issuedAt }) {
  if (judgmentSet.requirementsDigest !== digest(requirements)) throw invalid('judgments do not belong to these requirements', 'BINDING_MISMATCH');
  if (judgmentSet.verdict !== 'eligible') throw invalid(`takeover refused: verdict is ${judgmentSet.verdict}`, 'NOT_ELIGIBLE');
  if (judgmentSet.judgments.some((j) => j.hard && j.value !== 'TRUE')) throw invalid('takeover refused: a hard condition is not TRUE', 'NOT_ELIGIBLE');
  const usedIds = new Set(judgmentSet.judgments.flatMap((j) => j.evidenceIds));
  const usedEvidence = evidence.filter((e) => usedIds.has(e.evidenceId)).sort((a, b) => (a.evidenceId < b.evidenceId ? -1 : 1));
  const sel = normalizeSelection(selection);
  const body = {
    schema: 'continuation-takeover-credential/v0',
    requirementsDigest: judgmentSet.requirementsDigest,
    judgmentsDigest: digest(judgmentSet),
    selection: sel,
    selectionDigest: digest(sel),
    environmentDigest: digest(environment),
    evidenceSetDigest: digest(usedEvidence),
    authorizationDigest: digest(authorization),
    judgeVersion: JUDGE_VERSION,
    issuedAt,
  };
  return { credentialId: `takeover-${digest(body).slice(7)}`, ...body };
}

export function credentialIntact(credential) {
  return credential.credentialId === `takeover-${digest(credentialBody(credential)).slice(7)}`
    && credential.selectionDigest === digest(normalizeSelection(credential.selection));
}

async function listMembers(root) {
  const out = [];
  async function walk(dir) {
    for (const entry of await readdir(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) await walk(full);
      else if (entry.isFile()) {
        const rel = path.relative(root, full).split(path.sep).join('/');
        if (rel === RECEIPT_MARKER) continue;
        const bytes = await readFile(full);
        out.push({ path: rel, digest: `sha256:${createHash('sha256').update(bytes).digest('hex')}`, bytes: bytes.length });
      }
    }
  }
  await walk(root);
  return out.sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));
}

/**
 * Re-verify a staged directory against a credential and commit it if everything matches.
 * `actual` carries what the trusted runner observed now: checkpointDigest (computed by the adapter from staged
 * bytes), environment and authorization. Nothing in the asset is executed here.
 */
export async function verifyAndCommit({ credential, stagingDir, workRoot, actual }) {
  const checks = [];
  const fail = (failure) => ({ schema: 'continuation-staging-receipt/v0', credentialId: credential.credentialId, state: 'failed', failure, checks, workingCopy: null });
  const intact = credentialIntact(credential);
  checks.push({ field: 'credential', ok: intact });
  if (!intact) return fail('credential_tampered');

  const members = await listMembers(stagingDir);
  const expected = new Map(credential.selection.closure.map((m) => [m.path, m]));
  const seen = new Map(members.map((m) => [m.path, m]));
  let failure = null;
  for (const [p, m] of expected) {
    const got = seen.get(p);
    if (!got) { checks.push({ field: 'closure_member', path: p, ok: false }); failure ??= 'member_missing'; continue; }
    const ok = got.digest === m.digest && got.bytes === m.bytes;
    checks.push({ field: 'closure_member', path: p, ok });
    if (!ok) failure ??= 'member_digest_mismatch';
  }
  for (const p of seen.keys()) if (!expected.has(p)) { checks.push({ field: 'closure_extra', path: p, ok: false }); failure ??= 'extra_member'; }
  const checkpointOk = actual.checkpointDigest === credential.selection.checkpointDigest;
  checks.push({ field: 'checkpoint', ok: checkpointOk });
  if (!checkpointOk) failure ??= 'checkpoint_mismatch';
  const envOk = digest(actual.environment) === credential.environmentDigest;
  checks.push({ field: 'environment', ok: envOk });
  if (!envOk) failure ??= 'environment_mismatch';
  const authOk = digest(actual.authorization) === credential.authorizationDigest;
  checks.push({ field: 'authorization', ok: authOk });
  if (!authOk) failure ??= 'authorization_mismatch';
  if (failure) return fail(failure);

  const target = path.join(workRoot, 'ready', credential.credentialId.slice(0, 24));
  const marker = { schema: 'continuation-staging-receipt/v0', credentialId: credential.credentialId, state: 'ready', failure: null, checks, workingCopy: path.relative(workRoot, target).split(path.sep).join('/') };
  await writeFile(path.join(stagingDir, RECEIPT_MARKER), canonicalize({ receipt: marker, members }), { flag: 'wx' });
  await mkdir(path.dirname(target), { recursive: true });
  await rename(stagingDir, target); // same-volume atomic commit; cross-volume moves are not claimed atomic
  return marker;
}

/** Recovery: a working copy is ready only if its marker exists and its members still match the marker. */
export async function inspectWorkingCopy(dir) {
  let raw;
  try { raw = JSON.parse(await readFile(path.join(dir, RECEIPT_MARKER), 'utf8')); }
  catch { return { state: 'not_ready', reason: 'no_receipt' }; }
  const members = await listMembers(dir);
  if (canonicalize(members) !== canonicalize(raw.members)) return { state: 'not_ready', reason: 'members_changed' };
  return { state: 'ready', credentialId: raw.receipt.credentialId };
}

export async function isDirectory(p) {
  try { return (await stat(p)).isDirectory(); } catch { return false; }
}
