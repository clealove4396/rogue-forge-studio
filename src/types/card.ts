export interface RGBColor {
  r: number;
  g: number;
  b: number;
}

export interface RarityDef {
  id: string;
  name: string;
  rgb: RGBColor;
}

export interface ClassDef {
  id: string;
  name: string;
  color: string;
  emoji: string;
}

export interface KeywordDef {
  id: string;
  name: string;
  description: string;
  color: string;
}

export type EffectCategory = 'offense' | 'defense' | 'support' | 'special';

export interface EffectTemplate {
  id: string;
  label: string;
  template: string;
  hasValue: boolean;
  defaultValue: number;
  color: string;
  category: EffectCategory;
  linkedField?: 'attack' | 'block' | 'heal';
  autoTag?: string;
}

export type SegmentSeparator = '，' | '。' | '；' | ' ' | '';

export interface EffectSegment {
  id: string;
  kind: 'effect' | 'text' | 'condition';
  templateId?: string;
  value?: number;
  text?: string;
  conditionPrefix?: '如果' | '若' | '当';
  conditionText?: string;
  thenKeyword?: '，则' | '时，' | '：';
  separator: SegmentSeparator;
}

export interface CustomFieldDef {
  id: string;
  name: string;
  type: 'number' | 'text';
  defaultValue: string | number;
  color: string;
}

export interface CardVariant {
  label: string;
  text: string;
  textColor?: string;
  art?: string;
  segments?: EffectSegment[];
}

export interface CardItem {
  id: string;
  name: string;
  nameColor?: string;
  cost: number;
  attack: number | null;
  block: number | null;
  heal: number | null;
  classId: string;
  rarityId: string;
  job?: string;
  tags: string[];
  segments: EffectSegment[];
  variants?: CardVariant[];
  activeVariantIndex?: number;
  customFields: Record<string, string | number>;
  artDataUrl?: string;
  notes?: string;
  createdAt: number;
  updatedAt: number;
}

export type CardElementId =
  | 'cost'
  | 'name'
  | 'art'
  | 'rarity'
  | 'classBadge'
  | 'attack'
  | 'block'
  | 'heal'
  | 'description'
  | 'tags';

export interface CardElementLayout {
  id: CardElementId;
  label: string;
  x: number;
  y: number;
  width?: number;
  height?: number;
  fontSize?: number;
  visible: boolean;
}

export type CardLayoutMap = Record<CardElementId, CardElementLayout>;

/* =========================================================
   Module 2: Event Manager & Generator (Single / Chained)
   ========================================================= */
export type EventCategory = 'single' | 'chain';
export type EventOutcomeType =
  | 'reward'
  | 'battle'
  | 'leave'
  | 'next_stage'
  | 'branch_end';

export interface EventChoice {
  id: string;
  label: string;
  condition?: string;
  cost?: string;
  reward?: string;
  outcomeType: EventOutcomeType;
  nextStageId?: string;
  battleEnemyId?: string;
  flagSet?: string;
}

export interface EventStage {
  id: string;
  title: string;
  triggerCondition?: string;
  description: string;
  choices: EventChoice[];
  /** Optional node-graph canvas position */
  x?: number;
  y?: number;
}

export interface GameEvent {
  id: string;
  title: string;
  category: EventCategory;
  act: string;
  background: string;
  tags: string[];
  stages: EventStage[];
  artDataUrl?: string;
  createdAt: number;
  updatedAt: number;
}

/* =========================================================
   Module 3: Resident-Evil Style Grid Backpack Items
   ========================================================= */
export type BackpackItemCategory =
  | 'consumable'
  | 'weapon'
  | 'equipment'
  | 'material'
  | 'key'
  | 'relic';

export interface LinkedCardRef {
  cardId: string;
  count: number;
}

export interface BackpackItem {
  id: string;
  name: string;
  category: BackpackItemCategory;
  rarityId: string;
  /** 2D matrix of 0/1 representing custom grid occupancy shape */
  shape: number[][];
  color: string;
  effectText: string;
  description: string;
  stackable: boolean;
  maxStack: number;
  price: number;
  /** Optional trigger timing (especially for relics / passive gear) */
  trigger?: string;
  /** Optional relic tier / acquisition source */
  relicTier?: RelicTier;
  /** Cards granted/provided by this item (e.g. Strike x1, Defend x1) */
  linkedCards?: LinkedCardRef[];
  tags: string[];
  artDataUrl?: string;
  createdAt: number;
  updatedAt: number;
}

/* =========================================================
   Module 4: Enemy Bestiary
   ========================================================= */
export type EnemyTier = 'normal' | 'elite' | 'boss';
export type IntentType =
  | 'attack'
  | 'defend'
  | 'buff'
  | 'debuff'
  | 'summon'
  | 'special';

export interface EnemyIntent {
  id: string;
  name: string;
  type: IntentType;
  value?: number;
  hits?: number;
  description: string;
  patternNote?: string;
}

export interface EnemyItem {
  id: string;
  name: string;
  tier: EnemyTier;
  act: string;
  hpMin: number;
  hpMax: number;
  passives: string;
  intents: EnemyIntent[];
  drops: string;
  tags: string[];
  artDataUrl?: string;
  createdAt: number;
  updatedAt: number;
}

/* =========================================================
   Module 5: Relics
   ========================================================= */
export type RelicTier =
  | 'starter'
  | 'common'
  | 'uncommon'
  | 'rare'
  | 'boss'
  | 'event'
  | 'shop';

export interface RelicItem {
  id: string;
  name: string;
  tier: RelicTier;
  rgb: RGBColor;
  trigger: string;
  effect: string;
  flavor: string;
  tags: string[];
  artDataUrl?: string;
  createdAt: number;
  updatedAt: number;
}

/* =========================================================
   Unified Project Data
   ========================================================= */
export type StudioModule = 'cards' | 'events' | 'backpack' | 'enemies';

export interface ProjectData {
  version: number;
  projectName: string;
  forms: string[];
  jobs: string[];
  cards: CardItem[];
  events: GameEvent[];
  backpackItems: BackpackItem[];
  enemies: EnemyItem[];
  relics: RelicItem[];
  classes: ClassDef[];
  rarities: RarityDef[];
  keywords: KeywordDef[];
  effectTemplates: EffectTemplate[];
  customFieldDefs: CustomFieldDef[];
  layout: CardLayoutMap;
  tombstones?: Record<string, number>;
  updatedAt: number;
}

export function clampByte(n: number): number {
  if (Number.isNaN(n)) return 0;
  return Math.max(0, Math.min(255, Math.round(n)));
}

export function rgbToCss(rgb: RGBColor): string {
  return `rgb(${clampByte(rgb.r)}, ${clampByte(rgb.g)}, ${clampByte(rgb.b)})`;
}

export function rgbaToCss(rgb: RGBColor, alpha: number): string {
  return `rgba(${clampByte(rgb.r)}, ${clampByte(rgb.g)}, ${clampByte(rgb.b)}, ${alpha})`;
}

export function rgbToHex(rgb: RGBColor): string {
  const toHex = (v: number) => clampByte(v).toString(16).padStart(2, '0');
  return `#${toHex(rgb.r)}${toHex(rgb.g)}${toHex(rgb.b)}`.toUpperCase();
}

export function hexToRgb(hex: string): RGBColor {
  const clean = hex.replace('#', '').trim();
  if (clean.length === 3) {
    return {
      r: parseInt(clean[0] + clean[0], 16) || 0,
      g: parseInt(clean[1] + clean[1], 16) || 0,
      b: parseInt(clean[2] + clean[2], 16) || 0,
    };
  }
  return {
    r: parseInt(clean.slice(0, 2), 16) || 0,
    g: parseInt(clean.slice(2, 4), 16) || 0,
    b: parseInt(clean.slice(4, 6), 16) || 0,
  };
}

export function renderSegmentsText(
  segments: EffectSegment[],
  templates: EffectTemplate[]
): string {
  const tplMap = new Map(templates.map((t) => [t.id, t]));
  return segments
    .map((seg, idx) => {
      let body = '';
      if (seg.kind === 'condition') {
        const prefix = seg.conditionPrefix ?? '如果';
        const cond = (seg.conditionText ?? '').trim();
        const thenKw = seg.thenKeyword ?? '，则';
        if (!cond) return '';
        return `${prefix}${cond}${thenKw}`;
      } else if (seg.kind === 'text') {
        body = seg.text ?? '';
      } else {
        const tpl = seg.templateId ? tplMap.get(seg.templateId) : undefined;
        if (!tpl) return '';
        if (tpl.hasValue) {
          const val = seg.value ?? tpl.defaultValue;
          body = tpl.template.replace(/\{n\}/g, String(val));
        } else {
          body = tpl.template;
        }
      }
      if (!body) return '';
      const isLast = idx === cardLengthFallback(segments) - 1;
      const sep = seg.separator ?? (isLast ? '。' : '，');
      return `${body}${sep}`;
    })
    .filter(Boolean)
    .join('');
}

function cardLengthFallback(segments: EffectSegment[]): number {
  return segments.length;
}

export function getActiveVariant(card: CardItem): CardVariant | null {
  if (!card.variants || card.variants.length === 0) return null;
  const idx = Math.max(
    0,
    Math.min(card.activeVariantIndex ?? 0, card.variants.length - 1)
  );
  return card.variants[idx] ?? null;
}

export function getCardDisplayArt(card: CardItem): string | undefined {
  const activeVar = getActiveVariant(card);
  if (activeVar?.art) return activeVar.art;
  return card.artDataUrl || undefined;
}

export function renderCardDescription(
  card: CardItem,
  templates: EffectTemplate[]
): string {
  const activeVar = getActiveVariant(card);
  if (activeVar) {
    if (activeVar.segments && activeVar.segments.length > 0) {
      return renderSegmentsText(activeVar.segments, templates);
    }
    return activeVar.text ?? '';
  }
  return renderSegmentsText(card.segments, templates);
}

/** Trim empty outer rows/cols from a 2D shape matrix */
export function trimShapeMatrix(matrix: number[][]): number[][] {
  let minR = Infinity;
  let maxR = -1;
  let minC = Infinity;
  let maxC = -1;
  for (let r = 0; r < matrix.length; r++) {
    for (let c = 0; c < (matrix[r]?.length ?? 0); c++) {
      if (matrix[r][c]) {
        minR = Math.min(minR, r);
        maxR = Math.max(maxR, r);
        minC = Math.min(minC, c);
        maxC = Math.max(maxC, c);
      }
    }
  }
  if (maxR < minR || maxC < minC) return [[1]];
  const res: number[][] = [];
  for (let r = minR; r <= maxR; r++) {
    const row: number[] = [];
    for (let c = minC; c <= maxC; c++) {
      row.push(matrix[r]?.[c] ? 1 : 0);
    }
    res.push(row);
  }
  return res;
}

export function rotateShapeMatrix(matrix: number[][]): number[][] {
  const rows = matrix.length;
  const cols = matrix[0]?.length ?? 1;
  const rotated: number[][] = Array.from({ length: cols }, () =>
    Array(rows).fill(0)
  );
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      rotated[c][rows - 1 - r] = matrix[r][c] ? 1 : 0;
    }
  }
  return trimShapeMatrix(rotated);
}

export function countShapeCells(matrix: number[][]): number {
  let total = 0;
  for (const row of matrix) {
    for (const cell of row) {
      if (cell) total++;
    }
  }
  return total;
}

export function shapeToAscii(matrix: number[][]): string {
  return matrix.map((r) => r.map((v) => (v ? '■' : '□')).join('')).join(' / ');
}

/**
 * Migrate any legacy `project.relics` items into unified `project.backpackItems`
 * (with `category: 'relic'`, 1×1 grid shape, RGB color & trigger metadata).
 * Safe & idempotent when `project.relics` is already empty.
 */
export function migrateRelicsToBackpack(project: ProjectData): ProjectData {
  if (!Array.isArray(project.relics) || project.relics.length === 0) {
    return project;
  }
  const existingIds = new Set((project.backpackItems ?? []).map((i) => i.id));
  const defaultRarityId = project.rarities?.[0]?.id ?? 'common';
  const migrated: BackpackItem[] = [];
  const tombstones = project.tombstones ?? {};

  for (const r of project.relics) {
    if (!r || !r.id) continue;
    const delRelicAt = tombstones[`relic:${r.id}`] ?? 0;
    const delBpAt = tombstones[`backpack:${r.id}`] ?? 0;
    if (Math.max(delRelicAt, delBpAt) > (r.updatedAt ?? 0)) {
      continue;
    }
    if (existingIds.has(r.id)) continue;
    existingIds.add(r.id);
    const tierRarityMatch = project.rarities?.find((rar) => rar.id === r.tier)?.id;
    migrated.push({
      id: r.id,
      name: r.name,
      category: 'relic',
      rarityId: tierRarityMatch ?? defaultRarityId,
      shape: [[1]],
      color: r.rgb ? rgbToHex(r.rgb) : '#f59e0b',
      effectText: r.effect ?? '',
      description: r.flavor ?? '',
      stackable: false,
      maxStack: 1,
      price: 0,
      trigger: r.trigger ?? '常驻被动',
      relicTier: r.tier ?? 'common',
      tags: Array.isArray(r.tags) ? r.tags : [],
      artDataUrl: r.artDataUrl,
      createdAt: r.createdAt ?? Date.now(),
      updatedAt: r.updatedAt ?? Date.now(),
    });
  }

  return {
    ...project,
    backpackItems: [...(project.backpackItems ?? []), ...migrated],
    relics: [],
  };
}
