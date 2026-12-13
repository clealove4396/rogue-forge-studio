import {
  CardItem,
  ClassDef,
  EffectTemplate,
  migrateRelicsToBackpack,
  ProjectData,
  RarityDef,
  renderCardDescription,
  renderSegmentsText,
} from '../types/card';

export interface MergeStats {
  addedCards: number;
  updatedCards: number;
  skippedDuplicateCards: number;
}

function normalizeTextKey(s: string | undefined): string {
  return (s ?? '').trim().toLowerCase();
}

function getCardSignature(
  card: CardItem,
  templates: EffectTemplate[]
): string {
  const variantSig =
    card.variants && card.variants.length > 0
      ? card.variants
          .map((v) => {
            const text =
              v.segments && v.segments.length > 0
                ? renderSegmentsText(v.segments, templates)
                : v.text;
            return `${normalizeTextKey(v.label)}:${normalizeTextKey(text)}`;
          })
          .join('|')
      : normalizeTextKey(renderCardDescription(card, templates));

  const costVal = !Number.isFinite(card.cost) || card.cost < 0 ? -1 : card.cost;
  return [
    normalizeTextKey(card.name),
    card.classId,
    card.rarityId,
    normalizeTextKey(card.job),
    String(costVal),
    variantSig,
  ].join('::');
}

function mergeByIdAndName<T extends { id: string }>(
  baseList: T[],
  incomingList: T[] | undefined,
  getKey: (item: T) => string
): { merged: T[]; idRemap: Map<string, string> } {
  const result = [...baseList];
  const byId = new Map<string, number>();
  const byName = new Map<string, string>();
  const idRemap = new Map<string, string>();

  baseList.forEach((item, idx) => {
    byId.set(item.id, idx);
    const k = getKey(item);
    if (k && !byName.has(k)) byName.set(k, item.id);
  });

  for (const inc of incomingList ?? []) {
    if (!inc || !inc.id) continue;
    const key = getKey(inc);
    if (byId.has(inc.id)) {
      idRemap.set(inc.id, inc.id);
      continue;
    }
    if (key && byName.has(key)) {
      idRemap.set(inc.id, byName.get(key)!);
      continue;
    }
    idRemap.set(inc.id, inc.id);
    if (key) byName.set(key, inc.id);
    byId.set(inc.id, result.length);
    result.push(inc);
  }

  return { merged: result, idRemap };
}

function mergeEntityArray<T extends { id: string; updatedAt?: number }>(
  baseList: T[],
  incomingList: T[] | undefined,
  tombstones?: Record<string, number>,
  prefix?: string
): T[] {
  const result = [...baseList];
  const indexById = new Map<string, number>();
  baseList.forEach((item, idx) => {
    if (item && item.id) indexById.set(item.id, idx);
  });

  for (const inc of incomingList ?? []) {
    if (!inc || !inc.id) continue;
    const existingIdx = indexById.get(inc.id);
    if (existingIdx !== undefined) {
      const cur = result[existingIdx];
      if ((inc.updatedAt ?? 0) > (cur.updatedAt ?? 0)) {
        result[existingIdx] = inc;
      }
    } else {
      indexById.set(inc.id, result.length);
      result.push(inc);
    }
  }

  if (tombstones && prefix) {
    return result.filter((item) => {
      const delAt = tombstones[`${prefix}${item.id}`] ?? 0;
      return !(delAt > (item.updatedAt ?? 0));
    });
  }
  return result;
}

/**
 * CRDT LWW-Tombstone + Additive Deduplicated Project Merge:
 * - When `respectTombstones` is true (cloud sync):
 *   Never drops items due to missing array entries (stale/empty tabs never delete!),
 *   while honoring explicit manual-delete tombstones (`delAt > updatedAt`).
 * - When `respectTombstones` is false (JSON import):
 *   Pure additive union with duplicate detection; ignores remote tombstones and
 *   resurrects any re-imported card IDs.
 */
export function mergeProjectsNonDestructive(
  base: ProjectData,
  incoming: ProjectData,
  options?: { dedupeByContent?: boolean; respectTombstones?: boolean }
): { merged: ProjectData; stats: MergeStats } {
  const dedupeByContent = options?.dedupeByContent ?? false;
  const respectTombstones = options?.respectTombstones ?? true;

  const mergedTombstones: Record<string, number> = {
    ...(base.tombstones ?? {}),
  };
  if (respectTombstones && incoming.tombstones) {
    for (const [k, ts] of Object.entries(incoming.tombstones)) {
      if (typeof ts === 'number' && ts > (mergedTombstones[k] ?? 0)) {
        mergedTombstones[k] = ts;
      }
    }
  }

  const { merged: classes, idRemap: classIdMap } = mergeByIdAndName<ClassDef>(
    base.classes ?? [],
    incoming.classes,
    (c) => normalizeTextKey(c.name)
  );

  const { merged: rarities, idRemap: rarityIdMap } = mergeByIdAndName<RarityDef>(
    base.rarities ?? [],
    incoming.rarities,
    (r) => normalizeTextKey(r.name)
  );

  const { merged: keywords } = mergeByIdAndName(
    base.keywords ?? [],
    incoming.keywords,
    (k) => normalizeTextKey(k.name)
  );

  const { merged: effectTemplates } = mergeByIdAndName(
    base.effectTemplates ?? [],
    incoming.effectTemplates,
    (t) => normalizeTextKey(t.label)
  );

  const { merged: customFieldDefs } = mergeByIdAndName(
    base.customFieldDefs ?? [],
    incoming.customFieldDefs,
    (f) => normalizeTextKey(f.name)
  );

  const formsSet = new Set<string>(base.forms ?? []);
  for (const f of incoming.forms ?? []) {
    const clean = String(f || '').trim();
    if (clean) formsSet.add(clean);
  }

  const jobsSet = new Set<string>(base.jobs ?? []);
  for (const j of incoming.jobs ?? []) {
    const clean = String(j || '').trim();
    if (clean) jobsSet.add(clean);
  }

  const mergedCards: CardItem[] = [...(base.cards ?? [])];
  const cardIdxById = new Map<string, number>();
  const cardSignatures = new Set<string>();

  mergedCards.forEach((c, idx) => {
    cardIdxById.set(c.id, idx);
    cardSignatures.add(getCardSignature(c, effectTemplates));
    const j = (c.job ?? '').trim();
    if (j) jobsSet.add(j);
  });

  let addedCards = 0;
  let updatedCards = 0;
  let skippedDuplicateCards = 0;

  for (const rawCard of incoming.cards ?? []) {
    if (!rawCard || !rawCard.id) continue;
    const remapped: CardItem = {
      ...rawCard,
      classId: classIdMap.get(rawCard.classId) ?? rawCard.classId,
      rarityId: rarityIdMap.get(rawCard.rarityId) ?? rawCard.rarityId,
      job: rawCard.job?.trim() || undefined,
    };
    if (remapped.job) jobsSet.add(remapped.job);

    const sig = getCardSignature(remapped, effectTemplates);
    const existingIdx = cardIdxById.get(remapped.id);

    if (existingIdx !== undefined) {
      const existing = mergedCards[existingIdx];
      const existingSig = getCardSignature(existing, effectTemplates);
      if (dedupeByContent && existingSig === sig) {
        skippedDuplicateCards++;
        continue;
      }
      if ((remapped.updatedAt ?? 0) > (existing.updatedAt ?? 0)) {
        mergedCards[existingIdx] = remapped;
        cardSignatures.add(sig);
        updatedCards++;
      } else if (dedupeByContent) {
        skippedDuplicateCards++;
      }
      if (!respectTombstones) {
        delete mergedTombstones[`card:${remapped.id}`];
      }
      continue;
    }

    if (dedupeByContent && cardSignatures.has(sig)) {
      skippedDuplicateCards++;
      continue;
    }

    if (respectTombstones) {
      const delAt = mergedTombstones[`card:${remapped.id}`] ?? 0;
      if (delAt > (remapped.updatedAt ?? 0)) {
        continue;
      }
    } else {
      delete mergedTombstones[`card:${remapped.id}`];
    }

    cardIdxById.set(remapped.id, mergedCards.length);
    cardSignatures.add(sig);
    mergedCards.push(remapped);
    addedCards++;
  }

  // Apply card tombstones across mergedCards (if local card wasn't modified after remote delete)
  const finalCards = respectTombstones
    ? mergedCards.filter((c) => {
        const delAt = mergedTombstones[`card:${c.id}`] ?? 0;
        return !(delAt > (c.updatedAt ?? 0));
      })
    : mergedCards;

  // Apply job tombstones (unless re-importing JSON which clears deleted job tombstone if job appears)
  if (!respectTombstones) {
    for (const j of jobsSet) {
      delete mergedTombstones[`job:${j}`];
    }
  }
  const finalJobs = Array.from(jobsSet).filter(
    (j) => !(respectTombstones && (mergedTombstones[`job:${j}`] ?? 0) > 0)
  );

  // Clean deleted job string off cards if job was deleted
  const deletedJobSet = new Set(
    respectTombstones
      ? Object.entries(mergedTombstones)
          .filter(([k, v]) => k.startsWith('job:') && v > 0)
          .map(([k]) => k.slice(4))
      : []
  );
  const sanitizedCards =
    deletedJobSet.size > 0
      ? finalCards.map((c) =>
          c.job && deletedJobSet.has(c.job.trim())
            ? { ...c, job: undefined }
            : c
        )
      : finalCards;

  const baseNameClean = (base.projectName ?? '').trim();
  const incNameClean = (incoming.projectName ?? '').trim();
  const projectName =
    baseNameClean && baseNameClean !== '未命名项目'
      ? base.projectName
      : incNameClean || base.projectName || '未命名项目';

  const activeTombstones = respectTombstones ? mergedTombstones : undefined;

  const merged: ProjectData = {
    version: 2,
    projectName,
    forms: Array.from(formsSet),
    jobs: finalJobs,
    classes,
    rarities,
    keywords,
    effectTemplates,
    customFieldDefs,
    layout: base.layout ?? incoming.layout,
    cards: sanitizedCards,
    events: mergeEntityArray(
      base.events ?? [],
      incoming.events,
      activeTombstones,
      'event:'
    ),
    backpackItems: mergeEntityArray(
      base.backpackItems ?? [],
      incoming.backpackItems,
      activeTombstones,
      'backpack:'
    ),
    enemies: mergeEntityArray(
      base.enemies ?? [],
      incoming.enemies,
      activeTombstones,
      'enemy:'
    ),
    relics: mergeEntityArray(
      base.relics ?? [],
      incoming.relics,
      activeTombstones,
      'relic:'
    ),
    tombstones: mergedTombstones,
    updatedAt: Math.max(base.updatedAt || 0, incoming.updatedAt || 0, Date.now()),
  };

  return {
    merged: migrateRelicsToBackpack(merged),
    stats: { addedCards, updatedCards, skippedDuplicateCards },
  };
}
