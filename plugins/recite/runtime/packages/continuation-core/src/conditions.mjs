// R1 — task conditions with explicit support sets (F1).
// Conditions come only from a finite predicate vocabulary. A requirement that cannot be mapped
// stays as an "unsupported" entry and is judged UNKNOWN; it is never silently dropped.
import { digest } from '../../graph-core/src/serialize.mjs';

export const RULE_VERSION = 'r0.1';
export const PREDICATES = Object.freeze([
  'importable', 'object_editable', 'native_controller_present', 'dependency_closure_complete', 'units_verified',
  'license_permits', 'env_compatible', 'checkpoint_matches', 'ifc_entity_present', 'storey_parametric',
  // Code-repository assets (2026-11-22): builds under the locked toolchain; a declared test set passes in the sandbox.
  'buildable', 'tests_pass',
]);

const invalid = (message) => Object.assign(new Error(message), { code: 'INVALID_INPUT' });
const byKey = (key) => (a, b) => (a[key] < b[key] ? -1 : a[key] > b[key] ? 1 : 0);

/** Normalise a support set: sets are sorted by identity so that equal content gives an equal digest. */
export function normalizeSupportSet(support) {
  if (!support || typeof support !== 'object') throw invalid('support set required');
  const completeness = support.completeness ?? 'unknown';
  if (!['complete', 'partial', 'unknown'].includes(completeness)) throw invalid('bad completeness');
  return {
    components: [...(support.components ?? [])].map((c) => ({ componentId: c.componentId, digest: c.digest })).sort(byKey('componentId')),
    checkpointFields: [...(support.checkpointFields ?? [])].map((f) => ({ field: f.field, digest: f.digest })).sort(byKey('field')),
    environmentFields: [...(support.environmentFields ?? [])].map((f) => ({ field: f.field, digest: f.digest })).sort(byKey('field')),
    probes: [...(support.probes ?? [])].map((p) => ({ probeId: p.probeId, version: p.version })).sort((a, b) => byKey('probeId')(a, b) || byKey('version')(a, b)),
    completeness,
  };
}

export const supportDigest = (support) => digest(normalizeSupportSet(support));

/** Condition key = digest(rule version + predicate + params + support-set content). */
export function conditionKey({ predicate, params = {}, ruleVersion = RULE_VERSION, supportSet }) {
  return digest({ kind: 'continuation-condition-key/v0', ruleVersion, predicate, params, support: normalizeSupportSet(supportSet) });
}

export function buildCondition({ predicate, params = {}, hard = true, ruleVersion = RULE_VERSION, supportSet }) {
  if (!PREDICATES.includes(predicate)) throw invalid(`unsupported predicate: ${predicate}`);
  const support = normalizeSupportSet(supportSet);
  return { predicate, params, hard: Boolean(hard), ruleVersion, supportSet: support, conditionKey: conditionKey({ predicate, params, ruleVersion, supportSet: support }) };
}

/**
 * Compile a task into requirements. `mapped` is the (e.g. LLM-proposed) list of predicate entries; any entry
 * whose predicate is outside the vocabulary becomes an unsupported requirement instead of being trusted.
 */
export function compileRequirements({ taskText, mapped = [], unmapped = [], ruleVersion = RULE_VERSION }) {
  if (typeof taskText !== 'string' || !taskText.trim()) throw invalid('task text required');
  const conditions = [];
  const unsupported = [];
  for (const entry of mapped) {
    if (PREDICATES.includes(entry.predicate)) conditions.push(buildCondition({ ...entry, ruleVersion }));
    else unsupported.push({ textDigest: digest({ text: String(entry.text ?? entry.predicate) }), hard: entry.hard !== false, reason: 'no_predicate' });
  }
  for (const entry of unmapped) {
    unsupported.push({ textDigest: digest({ text: String(entry.text) }), hard: entry.hard !== false, reason: entry.reason ?? 'no_predicate' });
  }
  conditions.sort(byKey('conditionKey'));
  unsupported.sort(byKey('textDigest'));
  return { schema: 'continuation-requirements/v0', taskDigest: digest({ text: taskText }), ruleVersion, conditions, unsupported };
}
