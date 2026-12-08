// Contract helpers for agent continuation of editable assets (R1–R7; patent draft F1–F8).
// Planned mechanism under local development. A record passing this validator is well-formed,
// not "verified": verification states come only from the judge, staging and adoption steps.
import { readFile } from 'node:fs/promises';
import { createValidator } from './json-schema-lite.mjs';

export const continuationTakeoverSchema = JSON.parse(await readFile(new URL('../schemas/continuation-takeover.schema.json', import.meta.url), 'utf8'));
const validator = createValidator(continuationTakeoverSchema);

export const CONTINUATION_KINDS = Object.freeze([
  'requirements', 'evidence', 'judgmentSet', 'probeCatalogEntry', 'probePlan', 'takeoverCredential',
  'stagingReceipt', 'callEvent', 'adoptionCredential', 'versionProvenance',
]);

export function validateContinuationRecord(kind, value) {
  if (!CONTINUATION_KINDS.includes(kind)) throw Object.assign(new Error(`unknown continuation record kind: ${kind}`), { code: 'INVALID_INPUT' });
  return validator.validate(kind, value);
}
