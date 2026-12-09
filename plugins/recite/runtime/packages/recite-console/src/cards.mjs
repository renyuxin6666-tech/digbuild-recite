// Official public work cards. Titles, notes, aliases, hashes, and byte counts
// come only from recite-public-work-cards.json. This module does not store model bytes.
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { canonicalize } from '../../graph-core/src/serialize.mjs';
import { assertReciteWebHandoff } from '../../graph-core/src/recite-web-handoff.mjs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const file = join(dirname(fileURLToPath(import.meta.url)), 'recite-public-work-cards.json');
const document = JSON.parse(readFileSync(file, 'utf8'));

export const WORK_CARDS = document.cards;
export const CARD_SET = {
  schema: document.schema,
  licenceChosenByAuthor: document.licenceChosenByAuthor,
  assetClassOfThisSet: document.assetClassOfThisSet,
  corePrinciple: document.corePrinciple,
};

export function cardById(assetId) {
  return WORK_CARDS.find((card) => card.assetId === assetId) || null;
}

export function publicCard(card) {
  if (!card) return null;
  const selected = card.selectedAsset ? {
    name: card.selectedAsset.name,
    role: card.selectedAsset.role,
    pathInDelivery: card.selectedAsset.pathInDelivery,
    sha256: card.selectedAsset.sha256,
    bytes: card.selectedAsset.bytes,
    license: card.selectedAsset.license,
  } : null;
  return {
    schema: card.schema,
    assetClass: card.assetClass,
    assetId: card.assetId,
    version: card.version,
    displayTitle: card.displayTitle,
    aliases: [...(card.aliases || [])],
    licence: card.licence,
    attribution: card.attribution || [],
    announced: card.announced === true,
    note: card.note,
    retrieval: card.retrieval || null,
    eligibility: card.eligibility || null,
    fit: card.fit || null,
    coverage: card.coverage || null,
    sources: card.sources || [],
    selectedAsset: selected,
    holders: card.holders || null,
    previewKind: card.previewKind || null,
  };
}

export function publishedCard({ assetId, title, licence, note, creatorId }) {
  return {
    schema: 'recite-public-work-card/v0-draft',
    assetClass: 'building-engineering-model',
    assetId,
    version: 'v1',
    displayTitle: title,
    aliases: [],
    licence,
    attribution: [{ authorName: creatorId, licenseId: licence }],
    announced: true,
    note,
    eligibility: {
      role: 'offered-for-trusted-probes-not-already-verified',
      predicatesOffered: ['preview'],
      adapter: null,
      supportedOperationsDeclared: ['set_object_location'],
      supportedOperationsNote: '这次公告没有模型文件，没有探针结果。',
    },
    fit: { intended: ['公开说明'], notFor: ['把预览当成模型文件'] },
    selectedAsset: null,
    holders: 'preview-page-only-model-bytes-not-hosted',
    previewKind: 'generated-or-uploaded-preview',
  };
}

export const HANDOFF_TARGETS = Object.freeze(['claude-code', 'claude-desktop', 'codex', 'workbuddy', 'grok-bot']);
export const HANDOFF_TASK = '检查所选源文件，讨论一次有边界的对象位置修改（set_object_location）。这是惰性文本，不是可执行脚本；不代表探针已通过。';

/** Digest of the public card context this handoff was generated from. Not a website signature. */
export function cardContextDigest(card) {
  return createHash('sha256').update(canonicalize({
    schema: 'recite-public-work-card-context/v0', assetId: card.assetId, version: card.version, displayTitle: card.displayTitle,
    aliases: card.aliases || [], licence: card.licence, note: card.note, attribution: card.attribution || [],
    selectedAsset: card.selectedAsset ? { name: card.selectedAsset.name, sha256: card.selectedAsset.sha256, bytes: card.selectedAsset.bytes, pathInDelivery: card.selectedAsset.pathInDelivery || null } : null,
  })).digest('hex');
}

/**
 * Exactly digbuild-recite-handoff/v0 (graph-core/schemas/recite-web-handoff.schema.json), nothing extra.
 * Returns null when the work has no model file to bind (e.g. a preview-only announcement).
 */
export function officialHandoff(card, { target = 'codex' } = {}) {
  if (!card?.selectedAsset) return null;
  if (!HANDOFF_TARGETS.includes(target)) throw Object.assign(new Error('未知的交接客户端'), { status: 400, code: 'INVALID_TARGET' });
  const licence = card.selectedAsset.license || card.licence || '';
  const asset = { name: card.selectedAsset.name, role: card.selectedAsset.role || 'source', sha256: card.selectedAsset.sha256, bytes: card.selectedAsset.bytes, license: licence };
  const identity = `builtin:${card.assetId}@${card.version}`;
  const handoff = {
    schema: 'digbuild-recite-handoff/v0',
    target,
    task: HANDOFF_TASK,
    source: {
      workId: card.assetId,
      identity,
      kind: 'builtin',
      sourceDigest: cardContextDigest(card),
      submissionId: null,
      draftId: null,
      title: card.displayTitle,
      licenseId: card.licence || '',
      attribution: (card.attribution || []).map((a) => ({ authorName: a.authorName || '', title: card.displayTitle, sourceIdentity: identity, licenseId: a.licenseId || card.licence || '' })),
    },
    selectedAsset: asset,
    assets: [{ ...asset }],
    status: { eligibility: 'not_checked', acquisition: 'not_started', adoption: 'not_recorded', ledger: 'not_configured', publication: 'unchanged' },
  };
  return assertReciteWebHandoff(handoff);
}
