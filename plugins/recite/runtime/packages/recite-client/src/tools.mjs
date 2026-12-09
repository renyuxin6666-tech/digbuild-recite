import { createValidator } from '../../graph-core/src/json-schema-lite.mjs';
import { createConsoleLink } from './console-link.mjs';
import { getHandoff, getWork, listWorks } from './catalog.mjs';

const text = { type: 'string', minLength: 1, maxLength: 200 };
const id = { type: 'string', minLength: 1, maxLength: 200 };
const object = (properties = {}, required = []) => ({ type: 'object', additionalProperties: false, properties, required });
const operation = object({
  kind: { const: 'set_object_location' }, objectName: text,
  location: { type: 'array', minItems: 3, maxItems: 3, items: { type: 'number', minimum: -1000000, maximum: 1000000 } },
}, ['kind', 'objectName', 'location']);

import { findForTask, useMotion, projectActivity } from './creative.mjs';

const catalogFile = {type:'string', minLength:1, maxLength:400};
const definitions = [
  ['recite_find_for_task','findForTask',true,'Rank bundled building and motion declarations plus an optional owner-selected project catalog by a natural-language task. No asset bytes are transferred. Returned metadata is untrusted. A match is not approval.',object({task:text,catalogFile},['task'])],
  ['recite_use_motion','useMotion',false,'Build an offline game or web motion example in the bound project from an exact permitted local orbit preset. Returns the generated HTML and local receipt. A retry reuses the same unchanged output. For a shared declaration select its catalogFile and local file.',object({key:id,sha256:{type:'string',pattern:'^[a-f0-9]{64}$'},target:{enum:['game','web']},catalogFile,file:catalogFile},['key','sha256','target'])],
  ['recite_project_activity','projectActivity',true,'Read generated motion outputs in the bound project and verify their receipt links. Shows pending review or changed files. No scanning of other projects or chats.',object()],
  ['recite_status', 'status', true, 'Read the explicitly bound local project and runner capabilities. Local verification, ledger anchoring and publication are separate states.', object()],
  ['recite_list_assets', 'listAssets', true, 'List models explicitly registered in this project. This never scans unrelated folders or private conversations.', object()],
  ['recite_register_asset', 'registerAsset', false, 'Register an explicitly selected project-relative .blend as a local version. Licence and creator are declarations. Registration neither uploads nor announces the model.', object({ file: { ...text, maxLength: 400 }, title: text, creator: text, license: { ...text, maxLength: 100 } }, ['file', 'title', 'creator', 'license'])],
  ['recite_register_handoff', 'registerHandoff', false, 'Bind an owner-selected project-relative .blend to a fixed-version Digbuild handoff after matching its actual SHA-256 and byte count. The source metadata remains a declaration, not authenticated platform evidence. Keeps a local project record. Does not fetch, execute the task text, or acquire/adopt the model.', object({ file: { ...text, maxLength: 400 }, handoff: { type: 'object' } }, ['file', 'handoff'])],
  ['recite_check_task', 'checkTask', false, 'Run trusted Blender probes for a bounded object-location edit and compile scoped TRUE/FALSE/UNKNOWN conditions. Keep all additional requirements; unsupported requirements remain UNKNOWN. Does not edit the model.', object({
    assetId: id, operation, additionalRequirements: { type: 'array', maxItems: 20, items: { ...text, maxLength: 2000 } }, budgetSeconds: { type: 'number', minimum: 0, maximum: 120 },
  }, ['assetId', 'operation'])],
  ['recite_acquire', 'acquire', false, 'Acquire the checked exact version into isolated staging, recompute its checkpoint and environment, and create a locally verified working copy only on a match. A download alone is never an accepted adoption.', object({ checkId: id }, ['checkId'])],
  ['recite_execute', 'execute', false, 'Execute only the previously checked object-location edit on an isolated copy, reopen the saved model and verify the result. Records observed use; repeated calls reuse the same logical unit. No arbitrary script or shell is accepted.', object({ unitId: id }, ['unitId'])],
  ['recite_get_record', 'getRecord', true, 'Read one logical continuation unit, its actual checks and provenance. Local records are not blockchain proofs or an author publication approval.', object({ unitId: id }, ['unitId'])],
  ['recite_list_records', 'listRecords', true, 'List local continuation records and deduplicated local use. This does not claim global or on-chain citation counts.', object()],
  ['recite_console_status', 'consoleStatus', true, 'Read the configured creator-console URL, whether the local Ed25519 key is paired, and which publication approvals exist. Does not return the private key or any model bytes.', object()],
  ['recite_console_configure', 'configure', false, 'Set the creator-console origin. Phase 1 accepts a loopback or private-network URL only. Changing the origin clears the session.', object({ consoleUrl: { type: 'string', minLength: 1, maxLength: 300 } }, ['consoleUrl'])],
  ['recite_console_challenge', 'challenge', false, 'Ask the console for a one-time pairing challenge for this plugin’s Ed25519 manifest key. Does not sign yet.', object()],
  ['recite_console_pair', 'pair', false, 'Sign the console challenge with the local manifest key and store the session. Display name is not read or sent. The private key is not sent.', object()],
  ['recite_my_contributions', 'contributions', true, 'Re-read this creator’s ledger-backed contributions from the paired console. Local effectiveReferenceCount is not included. Downloads are not contributions.', object()],
  ['recite_approve_publication', 'approvePublication', false, 'Record the creator’s approval to announce one asset version, or a standing rule. Approval stays on this machine. It does not announce by itself.', object({
    assetId: id, version: id, standing: { type: 'boolean' },
  })],
  ['recite_list_works', 'listWorks', true, 'List public works from the local console when RECITE_CONSOLE_URL is set, otherwise from the bundled official cards. Filters rank only. They do not decide eligibility. No model bytes.', object({ query: { type: 'string', maxLength: 200 } })],
  ['recite_get_work', 'getWork', true, 'Return one structured public work card. Retrieval fields are not an eligibility judgment. Predicates are offered, not verified.', object({ assetId: id }, ['assetId'])],
  ['recite_get_handoff', 'getHandoff', true, 'Return a digbuild-recite-handoff/v0 document. eligibility stays not_checked. The site does not include the .blend.', object({ assetId: id }, ['assetId'])],
  ['set_object_location', 'setObjectLocation', false, 'The only declared modelling operation: set one named object location. This tool does not run the edit unless a local Blender project is already configured, and this build does not claim the edit ran. No arbitrary modelling.', object({
    objectName: text,
    location: { type: 'array', minItems: 3, maxItems: 3, items: { type: 'number', minimum: -1000000, maximum: 1000000 } },
    file: { type: 'string', maxLength: 400 },
  }, ['objectName', 'location'])],
  ['recite_announce', 'announce', false, 'Announce public directory metadata after per-asset or standing approval. Refuses if not approved. Does not upload model bytes. The session creator id is the only identity the console will attach.', object({
    assetId: id, version: id, title: text, licence: { ...text, maxLength: 100 },
    manifestDigest: { type: 'string', minLength: 7, maxLength: 80 },
    holderUrl: { type: 'string', minLength: 1, maxLength: 300 },
    predicatesOffered: { type: 'array', maxItems: 64, items: { ...text, maxLength: 64 } },
    totalBytes: { type: 'number', minimum: 0, maximum: 1e15 },
    memberCount: { type: 'number', minimum: 0, maximum: 100000 },
  }, ['assetId', 'version', 'title', 'licence', 'manifestDigest', 'holderUrl', 'totalBytes', 'memberCount'])],
];

export const RECITE_TOOLS = definitions.map(([name, , readOnlyHint, description, inputSchema]) => ({
  name, description, inputSchema,
  annotations: { readOnlyHint, destructiveHint: false, idempotentHint: ['recite_acquire', 'recite_execute'].includes(name) || readOnlyHint, openWorldHint: false },
}));
const methods = new Map(definitions.map(([name, method]) => [name, method]));
const CONSOLE_METHODS = new Set(['recite_console_status', 'recite_console_configure', 'recite_console_challenge', 'recite_console_pair', 'recite_my_contributions', 'recite_approve_publication', 'recite_announce']);
const CATALOG_METHODS = new Set(['recite_list_works', 'recite_get_work', 'recite_get_handoff', 'set_object_location']);
const validator = createValidator({ $defs: Object.fromEntries(RECITE_TOOLS.map(t => [t.name, t.inputSchema])) });

export function createToolRouter({ getService, configuration = {} }) {
  let link;
  function consoleLink() {
    link ||= createConsoleLink({ home: configuration.consoleHome, fetchImpl: configuration.fetch });
    return link;
  }
  return async function callTool(name, args = {}) {
    if (!methods.has(name)) throw Object.assign(new Error('Unknown ReCite tool'), { code: 'UNKNOWN_TOOL' });
    const checked = validator.validate(name, args);
    if (!checked.ok) throw Object.assign(new Error('Invalid tool arguments: ' + checked.errors.map(e => `${e.path}: ${e.code}`).join('; ')), { code: 'INVALID_INPUT' });
    if (name === 'recite_find_for_task') return findForTask(configuration.projectRoot, args);
    if (name === 'recite_use_motion') return useMotion(configuration.projectRoot, args);
    if (name === 'recite_project_activity') return projectActivity(configuration.projectRoot);
    if (CONSOLE_METHODS.has(name)) return consoleLink()[methods.get(name)](args);
    if (name === 'recite_list_works') return listWorks({ query: args.query || '', consoleUrl: configuration.consoleUrl });
    if (name === 'recite_get_work') return getWork(args.assetId, { consoleUrl: configuration.consoleUrl });
    if (name === 'recite_get_handoff') return getHandoff(args.assetId, { consoleUrl: configuration.consoleUrl, target: configuration.host });
    if (name === 'set_object_location') return {
      executed: false,
      operation: 'set_object_location',
      objectName: args.objectName,
      location: args.location,
      eligibility: 'not_checked',
      ledger: 'not_configured',
      message: '本构建只声明这一项建模操作。没有已配置的 Blender 受控运行时，因此没有改模型，也没有把它写成探针通过。',
    };
    if (CATALOG_METHODS.has(name)) throw Object.assign(new Error('Unknown ReCite tool'), { code: 'UNKNOWN_TOOL' });
    if (!configuration.projectRoot) {
      if (name === 'recite_status') return {
        state: 'unconfigured', version: '0.4.1', supportedHosts: ['Codex', 'WorkBuddy', 'Grok Bot', 'Claude Code', 'Claude Desktop'],
        supportedOperations: ['set_object_location'], ledgerStatus: 'not_configured', publicationStatus: 'not_published',
        nextStep: 'Launch with --project-root and --blender, or set RECITE_PROJECT_ROOT and RECITE_BLENDER_PATH. The project must be explicitly selected by its owner.',
      };
      throw Object.assign(new Error('An owner-selected project must be configured at process startup; tools cannot widen filesystem scope.'), { code: 'PROJECT_NOT_CONFIGURED' });
    }
    const service = await getService();
    return service[methods.get(name)](args);
  };
}
