import {
  CardItem,
  CardVariant,
  ClassDef,
  EffectSegment,
  KeywordDef,
  ProjectData,
  RarityDef,
  renderSegmentsText,
} from '../types/card';
import {
  createInitialProject,
  DEFAULT_EFFECT_TEMPLATES,
  DEFAULT_LAYOUT,
} from '../data/defaults';

/** External colleague JSON format */
export interface LegacyCardVariant {
  label: string;
  text: string;
  textColor?: string;
  art?: string;
}

export interface LegacyCard {
  id: string;
  name: string;
  nameColor?: string;
  type?: string;
  grade?: string;
  job?: string;
  cost?: string | number;
  cur?: number;
  art?: string;
  variants?: LegacyCardVariant[];
}

export interface LegacyProjectJson {
  keywords?: Array<{ name: string; desc?: string; description?: string }>;
  forms?: string[];
  jobs?: string[];
  cards: LegacyCard[];
}

const GRADE_RGB_PRESETS: Record<string, { r: number; g: number; b: number }> = {
  白: { r: 226, g: 232, b: 240 },
  普通: { r: 148, g: 163, b: 184 },
  绿: { r: 52, g: 211, b: 153 },
  蓝: { r: 56, g: 189, b: 248 },
  稀有: { r: 56, g: 189, b: 248 },
  紫: { r: 192, g: 132, b: 252 },
  史诗: { r: 192, g: 132, b: 252 },
  金: { r: 251, g: 191, b: 36 },
  传说: { r: 251, g: 191, b: 36 },
  红: { r: 251, g: 113, b: 133 },
  神话: { r: 251, g: 113, b: 133 },
};

const TYPE_META_PRESETS: Record<string, { color: string; emoji: string }> = {
  攻击: { color: '#ef4444', emoji: '⚔️' },
  技能: { color: '#3b82f6', emoji: '✨' },
  能力: { color: '#a855f7', emoji: '🔮' },
  行为: { color: '#10b981', emoji: '⚡' },
  状态: { color: '#f59e0b', emoji: '🌀' },
  诅咒: { color: '#64748b', emoji: '💀' },
};

const KEYWORD_PALETTE = [
  '#ef4444',
  '#f59e0b',
  '#10b981',
  '#0ea5e9',
  '#8b5cf6',
  '#ec4899',
  '#14b8a6',
  '#f97316',
];

export function isLegacyProjectJson(raw: unknown): raw is LegacyProjectJson {
  if (!raw || typeof raw !== 'object') return false;
  const obj = raw as Record<string, unknown>;
  if (typeof obj.version === 'number' && Array.isArray(obj.rarities)) {
    return false;
  }
  if (!Array.isArray(obj.cards)) return false;
  if (Array.isArray(obj.forms)) return true;
  const first = obj.cards[0] as Record<string, unknown> | undefined;
  return Boolean(first && (Array.isArray(first.variants) || typeof first.grade === 'string'));
}

function extractFirstNumber(text: string, regex: RegExp): number | null {
  const m = text.match(regex);
  if (!m) return null;
  const n = Number(m[1]);
  return Number.isFinite(n) ? n : null;
}

export function convertLegacyToProject(
  legacy: LegacyProjectJson,
  baseProject?: ProjectData
): ProjectData {
  const base = baseProject ? structuredClone(baseProject) : createInitialProject();
  const now = Date.now();

  const forms =
    Array.isArray(legacy.forms) && legacy.forms.length > 0
      ? legacy.forms
      : ['标准', '强化'];

  // 1. Keywords
  const keywords: KeywordDef[] = (legacy.keywords ?? []).map((kw, i) => ({
    id: `kw-imp-${i}-${Date.now().toString(36)}`,
    name: kw.name,
    description: kw.desc ?? kw.description ?? '',
    color: KEYWORD_PALETTE[i % KEYWORD_PALETTE.length],
  }));

  // 2. Collect unique grades -> rarities
  const rarityByName = new Map<string, RarityDef>();
  const ensureRarity = (gradeName: string): string => {
    const clean = (gradeName || '白').trim();
    const existing = rarityByName.get(clean);
    if (existing) return existing.id;
    const id = `rar-${clean}-${rarityByName.size}`;
    const rgb = GRADE_RGB_PRESETS[clean] ?? { r: 148, g: 163, b: 184 };
    rarityByName.set(clean, { id, name: clean, rgb });
    return id;
  };
  // Pre-seed common grades so the palette is immediately rich
  ['白', '蓝', '紫', '金'].forEach(ensureRarity);

  // 3. Collect unique types -> classes
  const classByName = new Map<string, ClassDef>();
  const ensureClass = (typeName: string): string => {
    const clean = (typeName || '技能').trim();
    const existing = classByName.get(clean);
    if (existing) return existing.id;
    const preset = TYPE_META_PRESETS[clean] ?? {
      color: KEYWORD_PALETTE[classByName.size % KEYWORD_PALETTE.length],
      emoji: '✦',
    };
    const id = `cls-${clean}-${classByName.size}`;
    classByName.set(clean, { id, name: clean, ...preset });
    return id;
  };
  ['攻击', '技能', '能力', '行为', '状态', '诅咒'].forEach(ensureClass);

  const jobSet = new Set<string>(
    Array.isArray(legacy.jobs)
      ? legacy.jobs.map((j) => String(j || '').trim()).filter(Boolean)
      : []
  );

  // 4. Convert cards
  const keywordNames = keywords.map((k) => k.name).filter((n) => n.length >= 2);
  const cards: CardItem[] = legacy.cards.map((lc, idx) => {
    const classId = ensureClass(lc.type || '技能');
    const rarityId = ensureRarity(lc.grade || '白');
    const cleanJob = (lc.job ?? '').trim();
    if (cleanJob) jobSet.add(cleanJob);
    const variants: CardVariant[] = (lc.variants ?? []).map((v, vIdx) => {
      const text = v.text ?? '';
      const segs: EffectSegment[] = text
        ? [{ id: `seg-${lc.id}-${vIdx}`, kind: 'text', text, separator: '' }]
        : [];
      return {
        label: v.label || forms[vIdx] || '标准',
        text,
        textColor: v.textColor,
        art: v.art || '',
        segments: segs,
      };
    });

    const curIdx = Math.max(
      0,
      Math.min(typeof lc.cur === 'number' ? lc.cur : 0, Math.max(0, variants.length - 1))
    );
    const primaryText = variants[curIdx]?.text ?? variants[0]?.text ?? '';
    const allVariantText = variants.map((v) => v.text).join('\n');

    // Auto-extract numeric primary fields
    const attack = extractFirstNumber(primaryText, /造成(?:\d+次)?(\d+)点?(?:穿透)?伤害/);
    const block = extractFirstNumber(primaryText, /获得(\d+)点?格挡/);
    const heal = extractFirstNumber(primaryText, /回复(\d+)点?(?:血量|生命)/);

    // Auto-tag from type + matched keywords
    const tagSet = new Set<string>();
    if (lc.type) tagSet.add(lc.type);
    if (variants.length > 1) tagSet.add('多形态');
    for (const kw of keywordNames) {
      if (allVariantText.includes(kw)) {
        tagSet.add(kw);
      }
    }

    const rawCostStr = lc.cost === undefined || lc.cost === null ? '' : String(lc.cost).trim();
    const isNoCost =
      rawCostStr === '' ||
      rawCostStr === '—' ||
      rawCostStr === '-' ||
      rawCostStr.toLowerCase() === 'none' ||
      rawCostStr === '无';
    const parsedCost = isNoCost ? -1 : Number(rawCostStr);
    const activeSegs = variants[curIdx]?.segments ?? [];

    return {
      id: lc.id || `card-imp-${idx}-${now.toString(36)}`,
      name: lc.name || '未命名卡牌',
      nameColor: lc.nameColor,
      cost: !isNoCost && Number.isFinite(parsedCost) ? parsedCost : -1,
      attack,
      block,
      heal,
      classId,
      rarityId,
      job: cleanJob || undefined,
      tags: Array.from(tagSet),
      segments: structuredClone(activeSegs),
      variants: variants.length > 0 ? variants : undefined,
      activeVariantIndex: curIdx,
      customFields: {},
      artDataUrl: lc.art || undefined,
      createdAt: now - (legacy.cards.length - idx) * 100,
      updatedAt: now - (legacy.cards.length - idx) * 100,
    };
  });

  return {
    version: 2,
    projectName: base.projectName || '导入的卡牌项目',
    forms,
    jobs: Array.from(jobSet).length > 0 ? Array.from(jobSet) : base.jobs ?? ['通用'],
    cards,
    events: base.events ?? [],
    backpackItems: base.backpackItems ?? [],
    enemies: base.enemies ?? [],
    relics: base.relics ?? [],
    classes: Array.from(classByName.values()),
    rarities: Array.from(rarityByName.values()),
    keywords: keywords.length > 0 ? keywords : base.keywords,
    effectTemplates: base.effectTemplates?.length
      ? base.effectTemplates
      : DEFAULT_EFFECT_TEMPLATES,
    customFieldDefs: base.customFieldDefs ?? [],
    layout: base.layout ?? structuredClone(DEFAULT_LAYOUT),
    updatedAt: now,
  };
}

/** Export ProjectData back into the exact colleague JSON schema */
export function convertProjectToLegacy(
  project: ProjectData,
  cardsOverride?: CardItem[]
): LegacyProjectJson {
  const classMap = new Map(project.classes.map((c) => [c.id, c]));
  const rarityMap = new Map(project.rarities.map((r) => [r.id, r]));
  const targetCards = cardsOverride ?? project.cards;

  return {
    keywords: project.keywords.map((k) => ({
      name: k.name,
      desc: k.description,
    })),
    forms: project.forms?.length ? project.forms : ['标准', '强化'],
    jobs: project.jobs?.length ? project.jobs : ['通用'],
    cards: targetCards.map((card) => {
      const cls = classMap.get(card.classId);
      const rar = rarityMap.get(card.rarityId);
      const variants: LegacyCardVariant[] =
        card.variants && card.variants.length > 0
          ? card.variants.map((v) => ({
              label: v.label,
              text:
                v.segments && v.segments.length > 0
                  ? renderSegmentsText(v.segments, project.effectTemplates)
                  : v.text,
              textColor: v.textColor ?? '#33281a',
              art: v.art ?? '',
            }))
          : [
              {
                label: project.forms?.[0] ?? '标准',
                text: renderSegmentsText(card.segments, project.effectTemplates),
                textColor: '#33281a',
                art: '',
              },
            ];

      return {
        id: card.id,
        name: card.name,
        nameColor: card.nameColor ?? '#f4e8cd',
        type: cls?.name ?? '技能',
        grade: rar?.name ?? '白',
        job: card.job ?? '',
        cost: !Number.isFinite(card.cost) || card.cost < 0 ? '—' : String(card.cost),
        cur: card.activeVariantIndex ?? 0,
        art: card.artDataUrl ?? '',
        variants,
      };
    }),
  };
}
