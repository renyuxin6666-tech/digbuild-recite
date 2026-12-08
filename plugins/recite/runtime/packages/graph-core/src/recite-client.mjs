import { readFile } from 'node:fs/promises';
import { createValidator } from './json-schema-lite.mjs';
import { validateContinuationRecord } from './continuation-takeover.mjs';
import { digest } from './serialize.mjs';
import { validateReciteWebHandoff } from './recite-web-handoff.mjs';

export const reciteClientSchema = JSON.parse(await readFile(new URL('../schemas/recite-client.schema.json', import.meta.url), 'utf8'));
const validator = createValidator(reciteClientSchema);
export const RECITE_CLIENT_KINDS = Object.freeze(['operation', 'asset', 'check', 'unit', 'state']);
export function validateReciteClientRecord(kind, value) {
  if (!RECITE_CLIENT_KINDS.includes(kind)) throw Object.assign(new Error('Unknown ReCite client record'), { code: 'INVALID_INPUT' });
  const result = validator.validate(kind, value);
  if (!result.ok) return result;
  const errors = [];
  if (kind === 'asset' && value.webSource) {
    const source = value.webSource;
    for (const error of validateReciteWebHandoff(source.handoff).errors) errors.push({ ...error, path: `webSource.handoff.${error.path}` });
    if (source.handoffDigest !== digest(source.handoff) || value.digest !== `sha256:${source.handoff.selectedAsset?.sha256}` || value.bytes !== source.handoff.selectedAsset?.bytes || value.license !== source.handoff.selectedAsset?.license) errors.push({ path: 'webSource', code: 'HANDOFF_BINDING_MISMATCH' });
  }
  const nested = (name, data, at) => { for (const error of validateContinuationRecord(name, data).errors) errors.push({ ...error, path: `${at}.${error.path || ''}` }); };
  if (kind === 'check') {
    nested('requirements', value.requirements, 'requirements');
    nested('judgmentSet', value.judgmentSet, 'judgmentSet');
    nested('probePlan', value.probePlan, 'probePlan');
    value.evidence.forEach((entry, i) => nested('evidence', entry, `evidence[${i}]`));
    if (value.verdict !== value.judgmentSet.verdict) errors.push({ path: 'verdict', code: 'STATE_MISMATCH', message: 'Verdict must match the scoped judgments' });
  }
  if (kind === 'unit') {
    for (const error of validateReciteClientRecord('asset', value.sourceAsset).errors) errors.push({ ...error, path: `sourceAsset.${error.path}` });
    if (value.sourceAsset.assetId !== value.assetId || value.sourceAsset.version !== value.sourceVersion) errors.push({ path: 'sourceAsset', code: 'SOURCE_MISMATCH', message: 'The frozen source identity and version must match the unit' });
    nested('takeoverCredential', value.credential, 'credential');
    nested('stagingReceipt', value.stagingReceipt, 'stagingReceipt');
    value.events.forEach((entry, i) => nested('callEvent', entry, `events[${i}]`));
    if (value.adoption) nested('adoptionCredential', value.adoption, 'adoption');
    if (value.provenance) nested('versionProvenance', value.provenance, 'provenance');
    if (value.state === 'accepted' && (value.adoption?.state !== 'accepted' || !value.provenance || value.effectiveReferenceCount !== 1 || value.localStatus !== 'local_verified')) errors.push({ path: 'state', code: 'STATE_MISMATCH', message: 'Accepted local use requires its verified record and one deduplicated reference' });
    if (value.state !== 'accepted' && (value.adoption || value.provenance || value.effectiveReferenceCount !== 0)) errors.push({ path: 'state', code: 'STATE_MISMATCH', message: 'Unaccepted work cannot carry an accepted adoption or reference count' });
  }
  if (kind === 'state') {
    for (const [field, itemKind] of [['assets', 'asset'], ['checks', 'check'], ['units', 'unit']]) value[field].forEach((entry, i) => {
      for (const error of validateReciteClientRecord(itemKind, entry).errors) errors.push({ ...error, path: `${field}[${i}].${error.path || ''}` });
    });
    for (const [i, unit] of value.units.entries()) {
      const check = value.checks.find(item => item.checkId === unit.checkId);
      if (!check || check.assetDigest !== digest(unit.sourceAsset) || check.sourceVersion !== unit.sourceVersion || check.assetId !== unit.assetId || digest(check.operation) !== digest(unit.operation) || unit.credential.requirementsDigest !== digest(check.requirements)) errors.push({ path: `units[${i}]`, code: 'CHECK_BINDING_MISMATCH', message: 'The immutable source and operation must match their checked input' });
    }
  }
  return { ok: errors.length === 0, errors };
}
export function assertReciteClientRecord(kind, value) {
  const result = validateReciteClientRecord(kind, value);
  if (!result.ok) throw Object.assign(new Error(`Invalid ReCite ${kind} record`), { code: 'INVALID_INPUT', errors: result.errors });
  return value;
}
