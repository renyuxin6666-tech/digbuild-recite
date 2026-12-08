// Catalogue for MCP hosts. Cards are the bundled official set.
// If RECITE_CONSOLE_URL is set, the live local demo is preferred so a newly published work is visible.
// Ranking text is not an eligibility judgment. Model bytes are never returned.
import { readFileSync } from 'node:fs';
import { assertReciteWebHandoff } from '../../graph-core/src/recite-web-handoff.mjs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const cardsFile = join(dirname(fileURLToPath(import.meta.url)), '../../recite-console/src/recite-public-work-cards.json');
const bundled = JSON.parse(readFileSync(cardsFile, 'utf8'));

export function bundledCards() {
  return bundled.cards.map((card) => ({ ...card, previewKind: 'bundled-card' }));
}

function summary(card) {
  return {
    assetId: card.assetId,
    displayTitle: card.displayTitle,
    aliases: card.aliases || [],
    licence: card.licence,
    note: card.note,
    announced: card.announced === true,
    adapter: card.eligibility?.adapter || null,
    predicatesOffered: card.eligibility?.predicatesOffered || [],
    supportedOperationsDeclared: card.eligibility?.supportedOperationsDeclared || ['set_object_location'],
    eligibility: 'not_checked',
    rankingOnly: true,
  };
}

function matches(card, query) {
  if (!query) return true;
  const q = query.toLowerCase();
  const hay = [card.displayTitle, card.assetId, card.note, ...(card.aliases || []), ...((card.retrieval && card.retrieval.intendedUses) || []), ...((card.fit && card.fit.intended) || [])].join('\n').toLowerCase();
  return hay.includes(q);
}

async function liveWorks(consoleUrl) {
  if (!consoleUrl) return null;
  try {
    const response = await fetch(`${consoleUrl.replace(/\/$/, '')}/api/discover`, { signal: AbortSignal.timeout(4000) });
    if (!response.ok) return null;
    const body = await response.json();
    return body.works || [];
  } catch {
    return null;
  }
}

export async function listWorks({ query = '', consoleUrl = process.env.RECITE_CONSOLE_URL || '' } = {}) {
  const live = await liveWorks(consoleUrl);
  if (live) {
    const rows = live.filter((work) => matches({ ...work, aliases: work.card?.aliases || [], retrieval: work.card?.retrieval, fit: work.card?.fit }, query));
    return { source: 'local-console', ledger: 'memory-if-demo', modelBytesStored: false, works: rows.map((work) => summary(work.card || work)) };
  }
  return {
    source: 'bundled-cards',
    modelBytesStored: false,
    works: bundledCards().filter((card) => matches(card, query)).map(summary),
  };
}

export async function getWork(assetId, options = {}) {
  const live = await liveWorks(options.consoleUrl ?? process.env.RECITE_CONSOLE_URL ?? '');
  if (live) {
    const work = live.find((item) => item.assetId === assetId);
    if (!work) throw Object.assign(new Error('Work not found'), { code: 'NOT_FOUND' });
    return { source: 'local-console', work, card: work.card || null, modelBytesStored: false };
  }
  const card = bundledCards().find((item) => item.assetId === assetId);
  if (!card) throw Object.assign(new Error('Work not found'), { code: 'NOT_FOUND' });
  return { source: 'bundled-cards', card, modelBytesStored: false };
}

export async function getHandoff(assetId, options = {}) {
  const target = options.target ?? 'codex';
  const consoleUrl = options.consoleUrl ?? process.env.RECITE_CONSOLE_URL ?? '';
  if (consoleUrl) {
    try {
      const response = await fetch(`${consoleUrl.replace(/\/$/, '')}/api/works/${encodeURIComponent(assetId)}/handoff?target=${encodeURIComponent(target)}`, { signal: AbortSignal.timeout(4000) });
      if (!response.ok) throw Object.assign(new Error('站点未提供所选作品的交接。'), { code: 'HANDOFF_UNAVAILABLE' });
      const handoff = assertReciteWebHandoff(await response.json());
      if (handoff.source.workId !== assetId || handoff.target !== target) throw Object.assign(new Error('站点交接与所选作品或宿主不匹配。'), { code: 'HANDOFF_MISMATCH' });
      return handoff;
    } catch (error) {
      if (error.code) throw error;
      throw Object.assign(new Error('无法从站点读取交接。请核对站点地址，离线使用时可使用作品页保存的交接 JSON。'), { code: 'CONSOLE_UNAVAILABLE' });
    }
  }
  const { officialHandoff } = await import('../../recite-console/src/cards.mjs');
  const card = bundledCards().find((item) => item.assetId === assetId);
  if (!card) throw Object.assign(new Error('Work not found'), { code: 'NOT_FOUND' });
  return officialHandoff(card, { target });
}
