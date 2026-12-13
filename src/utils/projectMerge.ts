import {
  CardItem,
  ClassDef,
  EffectTemplate,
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
  incomingList: T[] | undefined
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
      // Monotonic timestamp guard: never overwrite with older data
      if ((inc.updatedAt ?? 0) > (cur.updatedAt ?? 0)) {
        result[existingIdx] = inc;
      }
    } else {
      indexById.set(inc.id, result.length);
      result.push(inc);
    }
  }
  return result;
}

/**
 * Strictly non-destructive, additive/monotonic project merge.
 * Never deletes any card, event, backpack item, enemy, relic, keyword, form, job, type, or rarity.
 * Only manual user delete actions remove items.
 */
export function mergeProjectsNonDestructive(
  base: ProjectData,
  incoming: ProjectData,
  options?: { dedupeByContent?: boolean }
): { merged: ProjectData; stats: MergeStats } {
  const dedupeByContent = options?.dedupeByContent ?? false;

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

  // Merge cards non-destructively with optional duplicate check (for imports)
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
      continue;
    }

    if (dedupeByContent && cardSignatures.has(sig)) {
      skippedDuplicateCards++;
      continue;
    }

    cardIdxById.set(remapped.id, mergedCards.length);
    cardSignatures.add(sig);
    mergedCards.push(remapped);
    addedCards++;
  }

  const baseNameClean = (base.projectName ?? '').trim();
  const incNameClean = (incoming.projectName ?? '').trim();
  const projectName =
    baseNameClean && baseNameClean !== '未命名项目'
      ? base.projectName
      : incNameClean || base.projectName || '未命名项目';

  const merged: ProjectData = {
    version: 2,
    projectName,
    forms: Array.from(formsSet),
    jobs: Array.from(jobsSet),
    classes,
    rarities,
    keywords,
    effectTemplates,
    customFieldDefs,
    layout: base.layout ?? incoming.layout,
    cards: mergedCards,
    events: mergeEntityArray(base.events ?? [], incoming.events),
    backpackItems: mergeEntityArray(base.backpackItems ?? [], incoming.backpackItems),
    enemies: mergeEntityArray(base.enemies ?? [], incoming.enemies),
    relics: mergeEntityArray(base.relics ?? [], incoming.relics),
    updatedAt: Math.max(base.updatedAt || 0, incoming.updatedAt || 0, Date.now()),
  };

  return {
    merged,
    stats: { addedCards, updatedCards, skippedDuplicateCards },
  };
}
