// R3 — budgeted, gap-driven probe planning (F3).
// Greedy: pick the applicable probe with the highest (newly covered unknown conditions / marginal cost);
// inputs already acquired cost nothing more; ties broken by probeId then version; stop when covered,
// when the budget cannot afford any applicable probe, or when no applicable probe remains.
// Only catalogue entries are eligible: asset-embedded code or text can never be a probe.
// No global optimality is claimed.

const invalid = (message) => Object.assign(new Error(message), { code: 'INVALID_INPUT' });
const COST_FLOOR = 1e-9;

/** Cost scalar used for ranking: bytes normalised to MiB plus seconds (documented, frozen per rule version). */
const scalar = (bytes, seconds) => bytes / 1048576 + seconds;

export function planProbes({ unknownConditions, catalog, budget, acquiredInputs = [], satisfiedPredicates = [] }) {
  if (!Array.isArray(catalog)) throw invalid('catalog required');
  if (!budget || !Number.isInteger(budget.bytes) || budget.bytes < 0 || typeof budget.seconds !== 'number' || budget.seconds < 0) throw invalid('budget {bytes, seconds} required');
  const plan = { schema: 'continuation-probe-plan/v0', budget: { bytes: budget.bytes, seconds: budget.seconds }, steps: [], uncovered: [], stopReason: 'nothing_unknown' };
  let remaining = new Map(unknownConditions.map((c) => [c.conditionKey, c]));
  if (!remaining.size) return plan;
  const acquired = new Set(acquiredInputs);
  const satisfied = new Set(satisfiedPredicates);
  const used = new Set();
  let bytesLeft = budget.bytes;
  let secondsLeft = budget.seconds;
  for (;;) {
    let best = null;
    let lastBlock = 'no_applicable_probe';
    for (const probe of catalog) {
      const id = `${probe.probeId}@${probe.version}`;
      if (used.has(id)) continue;
      if (!probe.preconditions.every((p) => satisfied.has(p))) continue;
      const covers = [...remaining.values()].filter((c) => probe.covers.includes(c.predicate)).map((c) => c.conditionKey).sort();
      if (!covers.length) continue;
      const marginalBytes = acquired.has(probe.input.key) ? 0 : probe.cost.bytes;
      const marginalSeconds = probe.cost.seconds;
      if (marginalBytes > bytesLeft || marginalSeconds > secondsLeft) { lastBlock = 'budget_exhausted'; continue; }
      const ratio = covers.length / Math.max(scalar(marginalBytes, marginalSeconds), COST_FLOOR);
      const candidate = { probe, covers, marginalBytes, marginalSeconds, ratio };
      if (!best || ratio > best.ratio || (ratio === best.ratio && (probe.probeId < best.probe.probeId || (probe.probeId === best.probe.probeId && probe.version < best.probe.version)))) best = candidate;
    }
    if (!best) { plan.stopReason = lastBlock; break; }
    used.add(`${best.probe.probeId}@${best.probe.version}`);
    acquired.add(best.probe.input.key);
    bytesLeft -= best.marginalBytes;
    secondsLeft -= best.marginalSeconds;
    plan.steps.push({ probeId: best.probe.probeId, version: best.probe.version, covers: best.covers, marginalBytes: best.marginalBytes, marginalSeconds: best.marginalSeconds });
    for (const key of best.covers) remaining.delete(key);
    if (!remaining.size) { plan.stopReason = 'covered'; break; }
  }
  plan.uncovered = [...remaining.keys()].sort();
  return plan;
}

/** Reject any attempt to register a probe that is not a catalogue entry with a pinned implementation digest. */
export function assertCatalogProbe(catalog, probeRef) {
  const hit = catalog.find((p) => p.probeId === probeRef?.probeId && p.version === probeRef?.version);
  if (!hit) throw Object.assign(new Error('probe is not in the trusted catalogue'), { code: 'UNTRUSTED_PROBE' });
  return hit;
}
