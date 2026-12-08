import path from 'node:path';
import { randomUUID, createHash } from 'node:crypto';
import { readFile, copyFile, constants } from 'node:fs/promises';
import { digest, canonicalize } from '../../graph-core/src/serialize.mjs';
import { assertReciteClientRecord } from '../../graph-core/src/recite-client.mjs';
import { assertReciteWebHandoff } from '../../graph-core/src/recite-web-handoff.mjs';
import { validateContinuationRecord } from '../../graph-core/src/continuation-takeover.mjs';
import { compileRequirements, supportDigest } from '../../continuation-core/src/conditions.mjs';
import { judgeRequirements, unknownHardConditions } from '../../continuation-core/src/judge.mjs';
import { planProbes } from '../../continuation-core/src/planner.mjs';
import { issueTakeoverCredential, verifyAndCommit, inspectWorkingCopy } from '../../continuation-core/src/takeover.mjs';
import { createReciteStore, checkedPath, ensureDirectory, hashFile, relativePath, failure } from './store.mjs';

const PROBE = Object.freeze({ probeId: 'recite-controlled-blender', version: '1' });
const TRUSTED = new Set([`${PROBE.probeId}@${PROBE.version}`]);
const PREDICATES = ['importable', 'object_editable', 'dependency_closure_complete', 'env_compatible', 'checkpoint_matches', 'license_permits'];
const LICENSES = new Set(['CC0-1.0', 'CC-BY-4.0', 'CC-BY-SA-4.0', 'MIT']);
const LIMITATIONS = ['Private local registration only; nothing is announced or published.', 'Licence is the registering user’s declaration; ownership and third-party rights are not independently verified.', 'Only a self-contained Blender scene and one isolated MESH/EMPTY location change are supported.', 'Local verification and local adoption records are not ledger anchors; no Fabric connection is configured.'];
const clone = value => structuredClone(value);
const now = () => new Date().toISOString();
const id = prefix => `${prefix}-${randomUUID()}`;
const core = (kind, value) => { const result = validateContinuationRecord(kind, value); if (!result.ok) throw Object.assign(failure('CORE_RECORD_INVALID'), { kind, errors: result.errors }); return value; };
const strictArgs = (value, allowed) => { if (!value || typeof value !== 'object' || Array.isArray(value) || Object.keys(value).some(k => !allowed.includes(k))) throw failure('INVALID_INPUT'); };
const text = (value, max) => { if (typeof value !== 'string' || !value.trim() || value.length > max || /[\x00-\x08\x0b\x0c\x0e-\x1f]/.test(value)) throw failure('INVALID_INPUT'); return value.trim(); };
const operationValue = operation => { assertReciteClientRecord('operation', operation); if (!operation.location.every(Number.isFinite)) throw failure('INVALID_INPUT'); return clone(operation); };
const pick = (list, key, value, code) => { const found = list.find(item => item[key] === value); if (!found) throw failure(code); return found; };
const sameLocation = (a, b) => a?.length === 3 && b?.length === 3 && a.every((n, i) => Math.abs(n - b[i]) <= 1e-5);
const checkpointFor = (file, inspection) => digest({ kind: 'recite-native-checkpoint/v0', fileDigest: file.digest, bytes: file.bytes, inspection });
const authorizationFor = asset => ({ assetId: asset.assetId, sourceVersion: asset.version, creator: asset.creator, license: asset.license, handoffDigest: asset.webSource?.handoffDigest || null, scope: 'private-local-single-file' });

function sceneIssues(inspection, operation) {
  const issues = [];
  if (!inspection || !Array.isArray(inspection.objects) || !Array.isArray(inspection.dependencies)) return ['probe_result_invalid'];
  if (inspection.hasDrivers) issues.push('scene_has_drivers');
  if (inspection.hasAnimation) issues.push('scene_has_animation');
  if (inspection.hasLinkedLibraries) issues.push('scene_has_linked_libraries');
  if (inspection.dependencies.some(item => item.packed !== true)) issues.push('external_dependency_not_supported');
  if (inspection.objects.some(item => item.constraintCount > 0 || item.modifierCount > 0 || item.animated || item.linked)) issues.push('scene_has_unsupported_behaviour');
  const target = inspection.objects.find(item => item.name === operation.objectName);
  if (target && (target.parent || target.children?.length)) issues.push('target_has_parent_or_children');
  return issues;
}

/** The adapter parameter is a trusted in-process testing seam; no MCP tool accepts it. */
export async function createReciteService({ projectRoot, blenderPath, adapter: injectedAdapter } = {}) {
  const store = await createReciteStore(projectRoot), root = store.root;
  const adapter = injectedAdapter || await import('./blender.mjs');
  const evidenceLevel = injectedAdapter ? 'injected_test' : 'local_runtime';
  for (const name of ['inspectBlend', 'transformBlend', 'blenderEnvironment']) if (typeof adapter[name] !== 'function') throw failure('ADAPTER_UNAVAILABLE');

  async function environment() {
    const runtime = await adapter.blenderEnvironment({ blenderPath });
    if (!runtime || typeof runtime !== 'object' || Array.isArray(runtime)) throw failure('ENVIRONMENT_UNAVAILABLE');
    const implementationFiles = ['./service.mjs', './store.mjs', './blender.mjs', '../../continuation-core/src/conditions.mjs', '../../continuation-core/src/judge.mjs', '../../continuation-core/src/planner.mjs', '../../continuation-core/src/takeover.mjs', '../../graph-core/src/serialize.mjs', '../../graph-core/src/json-schema-lite.mjs', '../../graph-core/src/continuation-takeover.mjs', '../../graph-core/src/recite-client.mjs', '../../graph-core/schemas/continuation-takeover.schema.json', '../../graph-core/schemas/recite-client.schema.json', '../../graph-core/schemas/recite-blender.schema.json'];
    implementationFiles.push('../../graph-core/src/recite-web-handoff.mjs', '../../graph-core/schemas/recite-web-handoff.schema.json');
    const implementation = await Promise.all(implementationFiles.map(async file => ({ file, digest: `sha256:${createHash('sha256').update(await readFile(new URL(file, import.meta.url))).digest('hex')}` })));
    return { runtime, clientVersion: 'recite-client/0.1', probeImplementationDigest: digest(implementation), evidenceLevel };
  }
  // Short opaque probe folders keep native Blender paths below common Windows limits.
  const probeDirectory = label => ensureDirectory(root, `.recite/p/${digest({ label }).slice(7, 23)}`);
  async function observe(asset, relative, workRelative, timeoutMs = 30000) {
    const file = await hashFile(root, relative, { source: relative === asset.file });
    if (file.digest !== asset.digest || file.bytes !== asset.bytes) throw failure('SOURCE_CHANGED');
    const workDir = await probeDirectory(workRelative);
    const inspection = await adapter.inspectBlend({ blenderPath, inputPath: file.full, workDir, timeoutMs });
    if (!inspection || !Array.isArray(inspection.objects) || !Array.isArray(inspection.dependencies) || typeof inspection.blenderVersion !== 'string') throw failure('PROBE_RESULT_INVALID');
    const after = await hashFile(root, relative, { source: relative === asset.file });
    if (after.digest !== file.digest || after.bytes !== file.bytes) throw failure('SOURCE_CHANGED');
    return { file, inspection, checkpoint: checkpointFor(file, inspection) };
  }
  async function checkedSource(asset, check, scope) {
    if (digest(asset) !== check.assetDigest || asset.version !== check.sourceVersion) throw failure('SOURCE_CHANGED');
    const env = await environment();
    if (canonicalize(env) !== canonicalize(check.environment)) throw failure('ENVIRONMENT_CHANGED');
    const observed = await observe(asset, asset.file, `.recite/probes/${scope}/source`);
    if (observed.checkpoint !== check.checkpoint) throw failure('CHECKPOINT_CHANGED');
    if (sceneIssues(observed.inspection, check.operation).length) throw failure('SCENE_UNSUPPORTED');
    return { ...observed, environment: env };
  }
  function requirementsFor(asset, operation, env, extra) {
    const supportSet = {
      components: [{ componentId: 'source-blend', digest: asset.digest }],
      checkpointFields: [{ field: 'file-bytes', digest: asset.digest }, { field: 'authorization-declaration', digest: digest(authorizationFor(asset)) }],
      environmentFields: [{ field: 'runner', digest: digest(env) }], probes: [PROBE], completeness: 'complete',
    };
    return core('requirements', compileRequirements({
      taskText: JSON.stringify({ operation, additionalRequirements: extra }),
      mapped: PREDICATES.map(predicate => ({ predicate, hard: true, params: predicate === 'object_editable' ? { objectName: operation.objectName, operation: operation.kind } : {}, supportSet })),
      unmapped: extra.map(requirement => ({ text: requirement, hard: true, reason: 'out_of_scope' })),
    }));
  }
  function evidenceFor(requirements, asset, inspection, operation, createdAt) {
    const target = inspection.objects.find(item => item.name === operation.objectName);
    const issues = sceneIssues(inspection, operation);
    const outcomes = {
      importable: 'holds', object_editable: !target || target.editable !== true || !['MESH', 'EMPTY'].includes(target.type) ? 'fails' : issues.some(x => x !== 'external_dependency_not_supported') ? 'inconclusive' : 'holds',
      dependency_closure_complete: issues.includes('external_dependency_not_supported') || inspection.hasLinkedLibraries ? 'inconclusive' : 'holds',
      env_compatible: 'holds', checkpoint_matches: 'holds', license_permits: [asset.license, ...(asset.webSource ? [asset.webSource.handoff.source.licenseId, ...asset.webSource.handoff.source.attribution.map(entry => entry.licenseId)] : [])].every(license => LICENSES.has(license)) ? 'holds' : 'inconclusive',
    };
    return requirements.conditions.map(condition => core('evidence', {
      evidenceId: `evidence-${condition.conditionKey.slice(7, 39)}`, conditionKey: condition.conditionKey,
      kind: 'probe', probe: PROBE, scope: { supportDigest: supportDigest(condition.supportSet) }, outcome: outcomes[condition.predicate],
      resultDigest: digest({ inspection, authorizationDeclaration: authorizationFor(asset), predicate: condition.predicate, outcome: outcomes[condition.predicate] }),
      verifier: 'recite-controlled-local-runner', observedAt: createdAt,
    }));
  }
  const event = (unit, phase, inputCheckpoint, outputCheckpoint = null) => core('callEvent', {
    schema: 'continuation-call-event/v0', unitId: unit.unitId, requestId: `request-${unit.unitId.slice(5)}`, attemptId: `attempt-${unit.unitId.slice(5)}`,
    phase, operation: 'edit', inputCheckpoint, outputCheckpoint, components: [{ componentId: 'source-blend', digest: unit.credential.selection.closure[0].digest }], coverage: 'observed', at: now(),
  });

  // Only a process holding the store lock can recover interrupted work. It never reruns it.
  await store.transact(async (state, save) => {
    let changed = false;
    for (const unit of state.units) if (unit.state === 'executing') {
      unit.state = 'interrupted'; unit.localStatus = 'not_verified'; unit.error = 'EXECUTION_INTERRUPTED'; unit.updatedAt = now();
      unit.events.push(event(unit, 'failed', unit.credential.selection.checkpointDigest)); changed = true;
    }
    if (changed) await save();
  });

  const api = {
    async status() {
      const state = await store.read();
      let runtime;
      try { runtime = { available: true, environment: await environment() }; } catch { runtime = { available: false, error: 'BLENDER_UNAVAILABLE' }; }
      return { schema: 'recite-client-status/v0', projectRoot: root, assetCount: state.assets.length, checkCount: state.checks.length, recordCount: state.units.length, acceptedCount: state.units.filter(u => u.state === 'accepted').length, ledgerStatus: 'not_configured', publicationStatus: 'private_local', supportedOperations: ['set_object_location'], runtime, limitations: [...LIMITATIONS] };
    },
    async listAssets() { return (await store.read()).assets; },
    async listRecords() { return (await store.read()).units; },
    async getRecord(args) { strictArgs(args, ['unitId']); return clone(pick((await store.read()).units, 'unitId', args.unitId, 'UNIT_NOT_FOUND')); },
    async registerAsset(args) {
      strictArgs(args, ['file', 'title', 'creator', 'license']);
      const file = relativePath(args.file, { source: true });
      if (!/\.blend$/i.test(file)) throw failure('UNSUPPORTED_FORMAT');
      const title = text(args.title, 200), creator = text(args.creator, 200), license = text(args.license, 100);
      return store.transact(async (state, save) => {
        const hashed = await hashFile(root, file, { source: true });
        const assetId = `asset-${digest({ file }).slice(7, 39)}`, previous = state.assets.find(a => a.assetId === assetId);
        if (previous && !previous.webSource && previous.digest === hashed.digest && previous.title === title && previous.creator === creator && previous.license === license) return clone(previous);
        const asset = assertReciteClientRecord('asset', { assetId, version: `v-${hashed.digest.slice(7)}`, file, title, creator, license, licenseStatus: 'declared_not_independently_verified', state: 'local_registered', digest: hashed.digest, bytes: hashed.bytes, registeredAt: now() });
        state.assets = state.assets.filter(a => a.assetId !== assetId); state.assets.push(asset); await save(); return clone(asset);
      });
    },
    async registerHandoff(args) {
      strictArgs(args, ['file', 'handoff']);
      const handoff = clone(assertReciteWebHandoff(args.handoff));
      const file = relativePath(args.file, { source: true });
      if (!/\.blend$/i.test(file)) throw failure('UNSUPPORTED_FORMAT');
      if (path.posix.basename(file) !== handoff.selectedAsset.name) throw failure('HANDOFF_FILE_MISMATCH', '文件名、SHA-256 或字节数与交接不一致。');
      const title = text(handoff.source.title, 200);
      const creator = text([...new Set(handoff.source.attribution.map(entry => entry.authorName.trim()))].join(' / '), 200);
      const license = text(handoff.selectedAsset.license, 100);
      const webSource = { trust: 'handoff_declared', fileMatch: 'sha256_size_matched', handoffDigest: digest(handoff), handoff };
      return store.transact(async (state, save) => {
        const hashed = await hashFile(root, file, { source: true }).catch(error => {
          if (error.code === 'ENOENT') throw failure('HANDOFF_FILE_MISSING', '项目目录中找不到所选文件。请确认你已获授权并持有该版本。');
          throw error;
        });
        if (hashed.digest !== `sha256:${handoff.selectedAsset.sha256}` || hashed.bytes !== handoff.selectedAsset.bytes) {
          throw failure('HANDOFF_FILE_MISMATCH', '文件名、SHA-256 或字节数与交接不一致。');
        }
        const assetId = `asset-${digest({ file }).slice(7, 39)}`, previous = state.assets.find(a => a.assetId === assetId);
        if (previous?.webSource?.handoffDigest === webSource.handoffDigest && previous.digest === hashed.digest) return clone(previous);
        const asset = assertReciteClientRecord('asset', { assetId, version: `v-${hashed.digest.slice(7)}`, file, title, creator, license, licenseStatus: 'declared_not_independently_verified', state: 'local_registered', digest: hashed.digest, bytes: hashed.bytes, registeredAt: now(), webSource });
        state.assets = state.assets.filter(a => a.assetId !== assetId); state.assets.push(asset); await save(); return clone(asset);
      });
    },
    async checkTask(args) {
      strictArgs(args, ['assetId', 'operation', 'additionalRequirements', 'budgetSeconds']);
      const operation = operationValue(args.operation);
      const additionalRequirements = args.additionalRequirements === undefined ? [] : args.additionalRequirements;
      if (!Array.isArray(additionalRequirements) || additionalRequirements.length > 20) throw failure('INVALID_INPUT');
      const extra = additionalRequirements.map(v => text(v, 2000));
      const budgetSeconds = args.budgetSeconds ?? 30;
      if (!Number.isFinite(budgetSeconds) || budgetSeconds < 0 || budgetSeconds > 120) throw failure('INVALID_INPUT');
      return store.transact(async (state, save) => {
        const asset = pick(state.assets, 'assetId', args.assetId, 'ASSET_NOT_FOUND'), checkId = id('check'), createdAt = now();
        const bytes = await hashFile(root, asset.file, { source: true });
        if (bytes.digest !== asset.digest || bytes.bytes !== asset.bytes) throw failure('SOURCE_CHANGED');
        let env = null, inspection = null, checkpoint = null, evidence = [];
        const limitations = [...LIMITATIONS];
        try { env = await environment(); } catch { limitations.push('BLENDER_UNAVAILABLE'); }
        const requirements = requirementsFor(asset, operation, env, extra);
        const initial = judgeRequirements(requirements, [], { trustedProbes: TRUSTED });
        const catalog = [core('probeCatalogEntry', { ...PROBE, implementationDigest: env?.probeImplementationDigest || digest({ unavailable: true }), covers: PREDICATES, preconditions: [], input: { kind: 'whole_file', key: asset.assetId }, cost: { bytes: asset.bytes, seconds: 5 } })];
        const probePlan = core('probePlan', planProbes({ unknownConditions: unknownHardConditions(requirements, initial), catalog, budget: { bytes: asset.bytes, seconds: budgetSeconds } }));
        if (env && probePlan.steps.length) {
          try {
            const observed = await observe(asset, asset.file, `.recite/probes/${checkId}/check`, Math.max(1, Math.floor(budgetSeconds * 1000)));
            if (canonicalize(await environment()) !== canonicalize(env)) throw failure('ENVIRONMENT_CHANGED');
            inspection = observed.inspection; checkpoint = observed.checkpoint;
            evidence = evidenceFor(requirements, asset, inspection, operation, createdAt);
            limitations.push(...sceneIssues(inspection, operation));
          } catch (error) { limitations.push(error.code && /^[A-Z0-9_]+$/.test(error.code) ? error.code : 'PROBE_FAILED'); }
        }
        if (!probePlan.steps.length) limitations.push('PROBE_BUDGET_EXHAUSTED');
        if (extra.length) limitations.push('Additional free-text requirements remain unsupported hard UNKNOWN conditions.');
        const judgmentSet = core('judgmentSet', judgeRequirements(requirements, evidence, { trustedProbes: TRUSTED }));
        const check = assertReciteClientRecord('check', { checkId, assetId: asset.assetId, assetDigest: digest(asset), sourceVersion: asset.version, operation, additionalRequirements: extra, budgetSeconds, environment: env, checkpoint, inspection, requirements, evidence, judgmentSet, probePlan, verdict: judgmentSet.verdict, limitations, createdAt, evidenceLevel });
        state.checks.push(check); await save(); return clone(check);
      });
    },
    async acquire(args) {
      strictArgs(args, ['checkId']);
      return store.transact(async (state, save) => {
        const check = pick(state.checks, 'checkId', args.checkId, 'CHECK_NOT_FOUND');
        if (check.verdict !== 'eligible' || check.judgmentSet.verdict !== 'eligible') throw failure('NOT_ELIGIBLE');
        const existing = state.units.find(unit => unit.checkId === check.checkId);
        const asset = pick(state.assets, 'assetId', check.assetId, 'ASSET_NOT_FOUND'), unitId = `unit-${digest({ checkId: check.checkId, version: check.sourceVersion }).slice(7, 39)}`;
        const source = await checkedSource(asset, check, unitId);
        if (existing) {
          if (existing.state === 'acquired') {
            const existingFile = await checkedPath(root, existing.workingFile, { file: true });
            if ((await inspectWorkingCopy(path.dirname(existingFile))).state !== 'ready') throw failure('WORKING_COPY_CHANGED');
          }
          return clone(existing);
        }
        const authorization = authorizationFor(asset);
        const credential = core('takeoverCredential', issueTakeoverCredential({ requirements: check.requirements, judgmentSet: check.judgmentSet, selection: { assetId: asset.assetId, version: asset.version, closure: [{ path: 'source.blend', digest: asset.digest, bytes: asset.bytes }], checkpointDigest: source.checkpoint }, environment: source.environment, evidence: check.evidence, authorization, issuedAt: now() }));
        const stagingRelative = `.recite/staging/${unitId}-${randomUUID()}`, stagingDir = await ensureDirectory(root, stagingRelative);
        await copyFile(source.file.full, path.join(stagingDir, 'source.blend'), constants.COPYFILE_EXCL);
        const staged = await observe(asset, `${stagingRelative}/source.blend`, `.recite/probes/${unitId}/staged`);
        const currentEnv = await environment();
        await checkedSource(asset, check, `${unitId}-recheck`);
        const workRoot = await ensureDirectory(root, '.recite/workspaces');
        const receipt = core('stagingReceipt', await verifyAndCommit({ credential, stagingDir, workRoot, actual: { checkpointDigest: staged.checkpoint, environment: currentEnv, authorization: authorizationFor(asset) } }));
        if (receipt.state !== 'ready') throw failure('STAGING_RECHECK_FAILED');
        const createdAt = now();
        const unit = assertReciteClientRecord('unit', { unitId, checkId: check.checkId, assetId: asset.assetId, sourceVersion: asset.version, sourceAsset: clone(asset), operation: clone(check.operation), state: 'acquired', localStatus: 'staged_verified', ledgerStatus: 'not_configured', workingFile: `.recite/workspaces/${receipt.workingCopy}/source.blend`, outputFile: null, credential, stagingReceipt: receipt, events: [], adoption: null, provenance: null, effectiveReferenceCount: 0, error: null, createdAt, updatedAt: createdAt, evidenceLevel });
        state.units.push(unit); await save(); return clone(unit);
      });
    },
    async execute(args) {
      strictArgs(args, ['unitId']);
      return store.transact(async (state, save) => {
        const unit = pick(state.units, 'unitId', args.unitId, 'UNIT_NOT_FOUND');
        if (unit.state !== 'acquired') return clone(unit);
        const check = pick(state.checks, 'checkId', unit.checkId, 'CHECK_NOT_FOUND'), asset = pick(state.assets, 'assetId', unit.assetId, 'ASSET_NOT_FOUND');
        try {
          await checkedSource(asset, check, `${unit.unitId}-execute-source`);
          const input = await observe(asset, unit.workingFile, `.recite/probes/${unit.unitId}/execute-input`);
          const readyDir = path.dirname(await checkedPath(root, unit.workingFile, { file: true }));
          if ((await inspectWorkingCopy(readyDir)).state !== 'ready' || input.checkpoint !== check.checkpoint) throw failure('WORKING_COPY_CHANGED');
          const beforeTarget = input.inspection.objects.find(o => o.name === check.operation.objectName);
          if (!beforeTarget || sameLocation(beforeTarget.location, check.operation.location)) throw failure('NO_EFFECTIVE_CHANGE');
          unit.state = 'executing'; unit.localStatus = 'not_verified'; unit.events.push(event(unit, 'start', input.checkpoint)); unit.updatedAt = now(); await save();
          const outputDir = await ensureDirectory(root, `.recite/outputs/${unit.unitId}`);
          const outputFile = `.recite/outputs/${unit.unitId}/result.blend`, outputPath = await checkedPath(root, outputFile, { allowMissing: true });
          const transformed = await adapter.transformBlend({ blenderPath, inputPath: input.file.full, outputPath, workDir: await probeDirectory(`${unit.unitId}/transform`), operation: check.operation, timeoutMs: 120000 });
          const resultHash = await hashFile(root, outputFile);
          const outputInspection = await adapter.inspectBlend({ blenderPath, inputPath: resultHash.full, workDir: await probeDirectory(`${unit.unitId}/output-reopen`), timeoutMs: 30000 });
          const afterHash = await hashFile(root, outputFile);
          if (resultHash.digest !== afterHash.digest || resultHash.bytes !== afterHash.bytes) throw failure('OUTPUT_CHANGED');
          const target = outputInspection.objects?.find(o => o.name === check.operation.objectName);
          const beforeOthers = input.inspection.objects.filter(o => o.name !== check.operation.objectName).sort((a, b) => a.name.localeCompare(b.name));
          const afterOthers = (outputInspection.objects || []).filter(o => o.name !== check.operation.objectName).sort((a, b) => a.name.localeCompare(b.name));
          const otherUnchanged = beforeOthers.length === afterOthers.length && beforeOthers.every((o, i) => o.name === afterOthers[i].name && o.fingerprint === afterOthers[i].fingerprint);
          const { objects: beforeObjects, ...beforeScene } = input.inspection;
          const { objects: afterObjects, ...afterScene } = outputInspection;
          const sceneUnchanged = canonicalize(beforeScene) === canonicalize(afterScene);
          const resultChecks = transformed?.resultChecks;
          if (resultHash.digest === asset.digest || !resultChecks?.targetLocation || !resultChecks?.otherObjectsUnchanged || !resultChecks?.reopened || !target || !sameLocation(target.location, check.operation.location) || !otherUnchanged || !sceneUnchanged || beforeTarget.contentFingerprint !== target.contentFingerprint || sceneIssues(outputInspection, check.operation).length) throw failure('RESULT_CHECK_FAILED');
          if (canonicalize(await environment()) !== canonicalize(check.environment)) throw failure('ENVIRONMENT_CHANGED');
          await checkedSource(asset, check, `${unit.unitId}-execute-final-source`);
          const unchangedInput = await observe(asset, unit.workingFile, `.recite/probes/${unit.unitId}/execute-final-input`);
          if (unchangedInput.checkpoint !== input.checkpoint) throw failure('WORKING_COPY_CHANGED');
          const commitOutput = await hashFile(root, outputFile);
          if (commitOutput.digest !== resultHash.digest || commitOutput.bytes !== resultHash.bytes) throw failure('OUTPUT_CHANGED');
          const outputCheckpoint = checkpointFor(resultHash, outputInspection);
          unit.events.push(event(unit, 'completed', input.checkpoint, outputCheckpoint));
          const provenance = core('versionProvenance', { schema: 'continuation-version-provenance/v0', versionId: `v-${resultHash.digest.slice(7)}`, outputDigest: resultHash.digest, parents: [{ assetId: asset.assetId, version: asset.version }], componentSources: [{ componentId: 'source-blend', sourceAssetId: asset.assetId, sourceVersion: asset.version, relation: 'used' }] });
          const adoptionBody = { schema: 'continuation-adoption-credential/v0', unitId: unit.unitId, takeoverCredentialId: unit.credential.credentialId, sources: [{ assetId: asset.assetId, version: asset.version, componentId: 'source-blend', relation: 'used' }], inputCheckpoint: input.checkpoint, outputCheckpoint, resultCheck: 'passed', ruleVersion: 'recite-local-v0.1', state: 'accepted' };
          unit.adoption = core('adoptionCredential', { adoptionId: `adoption-${digest(adoptionBody).slice(7)}`, ...adoptionBody });
          unit.provenance = provenance; unit.outputFile = path.relative(root, path.join(outputDir, 'result.blend')).split(path.sep).join('/'); unit.effectiveReferenceCount = 1;
          unit.state = 'accepted'; unit.localStatus = 'local_verified'; unit.error = null;
        } catch (error) {
          unit.events.push(event(unit, unit.state === 'executing' ? 'failed' : 'refused', check.checkpoint));
          unit.state = 'rejected'; unit.localStatus = 'not_verified'; unit.error = error.code && /^[A-Z0-9_]+$/.test(error.code) ? error.code : 'EXECUTION_FAILED';
          unit.effectiveReferenceCount = 0; unit.adoption = null; unit.provenance = null;
        }
        unit.updatedAt = now(); assertReciteClientRecord('unit', unit); await save(); return clone(unit);
      });
    },
  };
  return api;
}
