// Plugin-side link to the creator console. The Ed25519 manifest key stays in this process's home directory.
// Pairing signs a one-time challenge. Publication stays off until this creator approves an asset or a standing rule.
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { createPrivateKey } from 'node:crypto';
import { creatorIdOf, createIdentity, signBody } from '../../recite-network/src/identity.mjs';

const LOCAL_HOST = /^(localhost|127\.0\.0\.1|::1)$/;
const PRIVATE_HOST = /^(10\.\d{1,3}\.\d{1,3}\.\d{1,3}|192\.168\.\d{1,3}\.\d{1,3}|172\.(1[6-9]|2\d|3[0-1])\.\d{1,3}\.\d{1,3})$/;

export function assertConsoleUrl(value) {
  let url;
  try { url = new URL(value); } catch { throw Object.assign(new Error('Console URL is not a URL'), { code: 'CONSOLE_URL_NOT_LOCAL' }); }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') throw Object.assign(new Error('Console URL must be http or https'), { code: 'CONSOLE_URL_NOT_LOCAL' });
  if (!LOCAL_HOST.test(url.hostname) && !PRIVATE_HOST.test(url.hostname)) {
    throw Object.assign(new Error('Console URL must be a loopback or private-network address. Phase 1 does not pair with a public host.'), { code: 'CONSOLE_URL_NOT_LOCAL' });
  }
  return url.origin;
}

function defaultHome() {
  return process.env.RECITE_CONSOLE_HOME || path.join(os.homedir(), '.recite');
}

async function readJson(file, fallback) {
  try { return JSON.parse(await readFile(file, 'utf8')); } catch (error) { if (error.code === 'ENOENT') return fallback; throw error; }
}

export function createConsoleLink({ home = defaultHome(), fetchImpl = globalThis.fetch, env = process.env } = {}) {
  const identityFile = path.join(home, 'identity.json');
  const configFile = path.join(home, 'console.json');
  const approvalFile = path.join(home, 'approvals.json');

  async function ensureHome() { await mkdir(home, { recursive: true, mode: 0o700 }); }

  async function loadIdentity() {
    const stored = await readJson(identityFile, null);
    if (!stored) return null;
    if (creatorIdOf(stored.publicKey) !== stored.creatorId) throw Object.assign(new Error('Stored creator id does not match the public key'), { code: 'IDENTITY_INVALID' });
    const privateKey = createPrivateKey({ key: Buffer.from(stored.privateKeyPkcs8, 'base64'), format: 'der', type: 'pkcs8' });
    return { publicKey: stored.publicKey, creatorId: stored.creatorId, privateKey };
  }

  async function ensureIdentity() {
    const existing = await loadIdentity();
    if (existing) return existing;
    await ensureHome();
    const created = createIdentity();
    const stored = {
      publicKey: created.publicKey,
      creatorId: created.creatorId,
      privateKeyPkcs8: created.privateKey.export({ type: 'pkcs8', format: 'der' }).toString('base64'),
    };
    await writeFile(identityFile, JSON.stringify(stored), { mode: 0o600, flag: 'wx' });
    return created;
  }

  async function loadConfig() {
    const file = await readJson(configFile, {});
    const consoleUrl = file.consoleUrl || env.RECITE_CONSOLE_URL || null;
    return { consoleUrl: consoleUrl ? assertConsoleUrl(consoleUrl) : null, sessionToken: file.sessionToken || null, creatorId: file.creatorId || null };
  }

  async function saveConfig(config) {
    await ensureHome();
    await writeFile(configFile, JSON.stringify({ consoleUrl: config.consoleUrl, sessionToken: config.sessionToken || null, creatorId: config.creatorId || null }), { mode: 0o600 });
  }

  async function loadApprovals() {
    return readJson(approvalFile, { standing: false, assets: [] });
  }

  async function request(config, pathname, options = {}) {
    if (!config.consoleUrl) throw Object.assign(new Error('Set the console URL before pairing or announcing'), { code: 'CONSOLE_NOT_CONFIGURED' });
    let response;
    try {
      response = await fetchImpl(config.consoleUrl + pathname, {
        method: options.method || 'GET',
        headers: {
          ...(options.body ? { 'content-type': 'application/json' } : {}),
          ...(config.sessionToken ? { authorization: `Bearer ${config.sessionToken}` } : {}),
        },
        body: options.body ? JSON.stringify(options.body) : undefined,
      });
    } catch (error) {
      throw Object.assign(new Error(`Console unreachable: ${error.message}`), { code: 'CONSOLE_UNREACHABLE' });
    }
    const body = await response.json().catch(() => ({}));
    if (!response.ok) throw Object.assign(new Error(body.message || body.error || 'Console request failed'), { code: body.error || 'CONSOLE_ERROR', status: response.status });
    return body;
  }

  return {
    async consoleStatus() {
      const [identity, config, approvals] = await Promise.all([loadIdentity(), loadConfig(), loadApprovals()]);
      return {
        configured: Boolean(config.consoleUrl),
        consoleUrl: config.consoleUrl,
        paired: Boolean(config.sessionToken && identity && config.creatorId === identity.creatorId),
        creatorId: identity?.creatorId || null,
        publicKey: identity?.publicKey || null,
        approval: { standing: approvals.standing === true, assets: approvals.assets || [] },
        identityFile: identity ? 'present' : 'not_created',
      };
    },
    async configure({ consoleUrl }) {
      const origin = assertConsoleUrl(consoleUrl);
      const previous = await loadConfig();
      const next = { consoleUrl: origin, sessionToken: previous.consoleUrl === origin ? previous.sessionToken : null, creatorId: previous.consoleUrl === origin ? previous.creatorId : null };
      await saveConfig(next);
      return { consoleUrl: origin, paired: Boolean(next.sessionToken) };
    },
    async challenge() {
      const identity = await ensureIdentity();
      const config = await loadConfig();
      const response = await request(config, '/api/pair/challenge', { method: 'POST', body: { publicKey: identity.publicKey } });
      return { creatorId: identity.creatorId, publicKey: identity.publicKey, challenge: response.challenge };
    },
    async pair() {
      const identity = await ensureIdentity();
      const config = await loadConfig();
      const issued = await request(config, '/api/pair/challenge', { method: 'POST', body: { publicKey: identity.publicKey } });
      const signature = signBody(identity, issued.challenge);
      const completed = await request(config, '/api/pair/complete', { method: 'POST', body: { publicKey: identity.publicKey, challenge: issued.challenge, signature } });
      if (completed.creatorId !== identity.creatorId) throw Object.assign(new Error('Console bound a different creator id'), { code: 'PAIRING_MISMATCH' });
      await saveConfig({ consoleUrl: config.consoleUrl, sessionToken: completed.token, creatorId: completed.creatorId });
      return { paired: true, creatorId: completed.creatorId, publicKey: identity.publicKey, displayName: completed.displayName || null };
    },
    async contributions() {
      const config = await loadConfig();
      if (!config.sessionToken) throw Object.assign(new Error('Pair the creator key before reading contributions'), { code: 'NOT_PAIRED' });
      return request(config, '/api/me/contributions');
    },
    async approvePublication({ assetId, version, standing } = {}) {
      const approvals = await loadApprovals();
      if (standing === true) approvals.standing = true;
      if (standing === false) approvals.standing = false;
      if (assetId || version) {
        if (!assetId || !version) throw Object.assign(new Error('Per-asset approval needs both assetId and version'), { code: 'INVALID_INPUT' });
        const key = `${assetId}@${version}`;
        approvals.assets = [...new Set([...(approvals.assets || []), key])];
      }
      if (standing == null && !(assetId && version)) throw Object.assign(new Error('Approve one asset version or set a standing rule'), { code: 'APPROVAL_REQUIRED' });
      await ensureHome();
      await writeFile(approvalFile, JSON.stringify({ standing: approvals.standing === true, assets: approvals.assets || [] }), { mode: 0o600 });
      return { standing: approvals.standing === true, assets: approvals.assets || [] };
    },
    async announce(args) {
      const approvals = await loadApprovals();
      const key = `${args.assetId}@${args.version}`;
      if (approvals.standing !== true && !(approvals.assets || []).includes(key)) {
        throw Object.assign(new Error('Announcement needs per-asset approval or a standing rule. Nothing was sent.'), { code: 'APPROVAL_REQUIRED' });
      }
      const config = await loadConfig();
      if (!config.sessionToken) throw Object.assign(new Error('Pair the creator key before announcing'), { code: 'NOT_PAIRED' });
      const payload = {
        assetId: args.assetId,
        version: args.version,
        title: args.title,
        licence: args.licence,
        manifestDigest: args.manifestDigest,
        holderUrl: args.holderUrl,
        predicatesOffered: args.predicatesOffered || [],
        totalBytes: args.totalBytes,
        memberCount: args.memberCount,
      };
      return request(config, '/api/announce', { method: 'POST', body: payload });
    },
  };
}
