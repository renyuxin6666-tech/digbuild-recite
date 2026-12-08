import { readFile } from 'node:fs/promises';
import { createValidator } from './json-schema-lite.mjs';
import { digest } from './serialize.mjs';

export const reciteWebHandoffSchema = JSON.parse(await readFile(new URL('../schemas/recite-web-handoff.schema.json', import.meta.url), 'utf8'));
const validator = createValidator({ $defs: { ...reciteWebHandoffSchema.$defs, handoff: reciteWebHandoffSchema.$defs?.handoff || reciteWebHandoffSchema } });

export function validateReciteWebHandoff(value) {
  const result = validator.validate('handoff', value);
  if (!result.ok) return result;
  const errors = [];
  if (!/\.blend$/i.test(value.selectedAsset.name) || value.selectedAsset.role !== 'source') errors.push({ path: 'selectedAsset', code: 'SOURCE_REQUIRED' });
  if (!value.assets.some(asset => digest(asset) === digest(value.selectedAsset))) errors.push({ path: 'selectedAsset', code: 'ASSET_MISMATCH' });
  if (new Set(value.assets.map(asset => asset.name)).size !== value.assets.length) errors.push({ path: 'assets', code: 'AMBIGUOUS_ASSETS' });
  if (!value.source.attribution.length || value.source.attribution.some(entry => !entry.authorName.trim())) errors.push({ path: 'source.attribution', code: 'AUTHOR_REQUIRED' });
  if (!value.selectedAsset.license.trim() || !value.source.licenseId.trim() || value.source.attribution.some(entry => !entry.licenseId.trim())) errors.push({ path: 'source', code: 'LICENCE_REQUIRED' });
  if (value.selectedAsset.bytes > 268435456) errors.push({ path: 'selectedAsset.bytes', code: 'FILE_TOO_LARGE' });
  return { ok: errors.length === 0, errors };
}

export function assertReciteWebHandoff(value) {
  const result = validateReciteWebHandoff(value);
  if (!result.ok) throw Object.assign(new Error('Invalid fixed-version website handoff'), { code: 'INVALID_HANDOFF', errors: result.errors });
  return value;
}
