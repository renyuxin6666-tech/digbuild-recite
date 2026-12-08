// R2 — three-valued judgment with scoped evidence (F2).
// Rules (deterministic, order-independent):
//  * Only probe evidence from the trusted catalogue can decide; a claim alone never yields TRUE.
//  * Evidence applies only if it names this condition key AND its scope matches the condition's current support digest.
//  * Any applicable "fails" -> FALSE; applicable "holds" with a complete support set -> TRUE;
//    holds with partial/unknown support -> UNKNOWN (conservative); otherwise UNKNOWN with a reason.
//  * Retrieval scores are not an input of this module.
import { digest } from '../../graph-core/src/serialize.mjs';
import { supportDigest } from './conditions.mjs';

export const JUDGE_VERSION = 'j0.1';

export function judgeCondition(condition, evidenceList, { trustedProbes } = {}) {
  const own = evidenceList.filter((e) => e.conditionKey === condition.conditionKey);
  const base = { conditionKey: condition.conditionKey, hard: condition.hard };
  if (!own.length) return { ...base, value: 'UNKNOWN', reason: 'no_applicable_evidence', evidenceIds: [] };
  const currentScope = supportDigest(condition.supportSet);
  const isTrusted = (e) => e.kind === 'probe' && e.probe && (!trustedProbes || trustedProbes.has(`${e.probe.probeId}@${e.probe.version}`));
  const scoped = own.filter((e) => e.scope?.supportDigest === currentScope);
  const decisive = scoped.filter(isTrusted);
  const ids = (list) => list.map((e) => e.evidenceId).sort();
  if (!decisive.length) {
    if (own.every((e) => e.kind === 'claim')) return { ...base, value: 'UNKNOWN', reason: 'claim_only', evidenceIds: ids(own) };
    if (!scoped.length) return { ...base, value: 'UNKNOWN', reason: 'scope_mismatch', evidenceIds: ids(own) };
    return { ...base, value: 'UNKNOWN', reason: 'no_applicable_evidence', evidenceIds: ids(own) };
  }
  const fails = decisive.filter((e) => e.outcome === 'fails');
  const holds = decisive.filter((e) => e.outcome === 'holds');
  if (fails.length && holds.length) return { ...base, value: 'UNKNOWN', reason: 'conflicting_evidence', evidenceIds: ids(decisive) };
  if (fails.length) return { ...base, value: 'FALSE', reason: 'probe_fails', evidenceIds: ids(fails) };
  if (holds.length) {
    if (condition.supportSet.completeness !== 'complete') return { ...base, value: 'UNKNOWN', reason: 'support_incomplete', evidenceIds: ids(holds) };
    return { ...base, value: 'TRUE', reason: 'probe_holds', evidenceIds: ids(holds) };
  }
  return { ...base, value: 'UNKNOWN', reason: 'inconclusive', evidenceIds: ids(decisive) };
}

/** Judge all conditions; unsupported hard requirements are UNKNOWN by construction. */
export function judgeRequirements(requirements, evidenceList, options = {}) {
  const judgments = requirements.conditions.map((c) => judgeCondition(c, evidenceList, options));
  for (const u of requirements.unsupported) {
    judgments.push({ conditionKey: u.textDigest, hard: u.hard, value: 'UNKNOWN', reason: 'unsupported_requirement', evidenceIds: [] });
  }
  judgments.sort((a, b) => (a.conditionKey < b.conditionKey ? -1 : a.conditionKey > b.conditionKey ? 1 : 0));
  const hard = judgments.filter((j) => j.hard);
  const verdict = hard.some((j) => j.value === 'FALSE') ? 'rejected' : hard.every((j) => j.value === 'TRUE') ? 'eligible' : 'unknown';
  return { schema: 'continuation-judgments/v0', requirementsDigest: digest(requirements), judgments, verdict };
}

/** Unknown hard conditions that a planner may try to resolve (unsupported requirements are excluded: no probe can cover them). */
export function unknownHardConditions(requirements, judgmentSet) {
  const unknown = new Set(judgmentSet.judgments.filter((j) => j.hard && j.value === 'UNKNOWN' && j.reason !== 'unsupported_requirement').map((j) => j.conditionKey));
  return requirements.conditions.filter((c) => unknown.has(c.conditionKey));
}
