import { create } from 'zustand';
import {
  createInitialProject,
  DEFAULT_CLASSES,
  DEFAULT_JOBS,
  DEFAULT_LAYOUT,
} from '../data/defaults';
import { loadProjectFromDB, saveProjectToDB } from '../db/storage';
import {
  BackpackItem,
  BackpackItemCategory,
  CardElementId,
  CardElementLayout,
  CardItem,
  CardVariant,
  ClassDef,
  CustomFieldDef,
  EffectSegment,
  EffectTemplate,
  EnemyIntent,
  EnemyItem,
  EventChoice,
  EventStage,
  GameEvent,
  KeywordDef,
  migrateRelicsToBackpack,
  ProjectData,
  RarityDef,
  renderSegmentsText,
  StudioModule,
} from '../types/card';
import { getClientId } from '../utils/cloudSync';
import {
  convertLegacyToProject,
  isLegacyProjectJson,
} from '../utils/legacyCompat';
import { mergeProjectsNonDestructive } from '../utils/projectMerge';
import {
  applySyncOps,
  coalescePendingOps,
  diffProjectToOps,
  type SyncOp,
} from '../utils/syncOps';

export type SaveStatus = 'loading' | 'saving' | 'saved' | 'error';
export type SortBy =
  | 'default'
  | 'updated'
  | 'cost-asc'
  | 'cost-desc'
  | 'attack-desc'
  | 'rarity-asc'
  | 'rarity-desc'
  | 'name';
export type SecondarySortBy = 'none' | SortBy;
export type CostFilterKey = '0' | '1' | '2' | '3' | '4' | '5+' | 'none';
export type FilterPanelMode = 'compact' | 'panel';
export type ThemeId =
  | 'vscode'
  | 'purewhite'
  | 'rose'
  | 'aurora'
  | 'violet'
  | 'amber'
  | 'frost';
export type ViewMode = 'grid' | 'list';
export type GridCols = 'auto' | 3 | 4 | 5 | 6;
export type Lang = 'zh' | 'en';
export type EditorPlacement = 'right' | 'left' | 'modal';

const THEME_STORAGE_KEY = 'rogueforge_theme_v2';
const LANG_STORAGE_KEY = 'rogueforge_lang_v1';
const EDITOR_PLACEMENT_KEY = 'rogueforge_editor_placement_v1';
const FILTER_MODE_KEY = 'rogueforge_filter_mode_v1';

function loadInitialFilterMode(): FilterPanelMode {
  try {
    const v = window.localStorage.getItem(FILTER_MODE_KEY);
    if (v === 'compact' || v === 'panel') return v;
  } catch {
    // ignore
  }
  return 'panel';
}

function loadInitialLang(): Lang {
  try {
    const v = window.localStorage.getItem(LANG_STORAGE_KEY);
    if (v === 'zh' || v === 'en') return v;
  } catch {
    // ignore
  }
  return 'zh';
}

function loadInitialEditorPlacement(): EditorPlacement {
  try {
    const v = window.localStorage.getItem(EDITOR_PLACEMENT_KEY);
    if (v === 'right' || v === 'left' || v === 'modal') return v;
  } catch {
    // ignore
  }
  return 'right';
}
function loadInitialTheme(): ThemeId {
  try {
    const v = window.localStorage.getItem(THEME_STORAGE_KEY);
    if (
      v === 'vscode' ||
      v === 'purewhite' ||
      v === 'rose' ||
      v === 'aurora' ||
      v === 'violet' ||
      v === 'amber' ||
      v === 'frost'
    ) {
      return v;
    }
  } catch {
    // ignore
  }
  return 'vscode';
}

export type EventGeneratorPreset =
  | 'single-trade'
  | 'chain-2'
  | 'chain-3'
  | 'elite-ambush';

interface CardForgeState {
  project: ProjectData;
  hydrated: boolean;
  saveStatus: SaveStatus;
  lastSavedAt: number | null;
  activeModule: StudioModule;
  selectedCardId: string | null;
  theme: ThemeId;
  lang: Lang;
  editorPlacement: EditorPlacement;
  viewMode: ViewMode;
  gridCols: GridCols;

  // Local disk file handle (optional File System Access API real-time mirror)
  diskFileHandle: FileSystemFileHandle | null;
  diskFileName: string | null;

  // Filters
  searchQuery: string;
  filterClassId: string;
  filterRarityId: string;
  filterJob: string;
  filterCosts: CostFilterKey[];
  filterTags: string[];
  tagFilterMode: 'AND' | 'OR';
  sortBy: SortBy;
  secondarySortBy: SecondarySortBy;
  filterPanelMode: FilterPanelMode;

  // Undo / Redo
  past: ProjectData[];
  future: ProjectData[];

  // Online-office op-log queue
  pendingOps: SyncOp[];
  ackPendingOps: (opIds: string[]) => void;
  clearPendingOps: () => void;
  applyRemoteOps: (ops: SyncOp[]) => void;

  // Lifecycle
  hydrate: () => Promise<void>;
  setActiveModule: (mod: StudioModule) => void;
  setTheme: (theme: ThemeId) => void;
  setLang: (lang: Lang) => void;
  setEditorPlacement: (placement: EditorPlacement) => void;
  setViewMode: (mode: ViewMode) => void;
  setGridCols: (cols: GridCols) => void;
  setProjectName: (name: string) => void;
  bindDiskFile: () => Promise<boolean>;
  unbindDiskFile: () => void;
  importProjectJson: (raw: unknown) => {
    mode: 'native' | 'legacy';
    count: number;
    updatedCount: number;
    skippedDuplicates: number;
  };
  mergeProjectFromRemote: (remote: ProjectData) => void;
  resetDemoProject: () => void;

  // Undo / Redo
  undo: () => void;
  redo: () => void;

  // Filters
  setSearchQuery: (q: string) => void;
  setFilterClassId: (id: string) => void;
  setFilterRarityId: (id: string) => void;
  setFilterJob: (job: string) => void;
  toggleFilterCost: (key: CostFilterKey) => void;
  clearFilterCosts: () => void;
  toggleFilterTag: (tag: string) => void;
  clearFilters: () => void;
  setTagFilterMode: (mode: 'AND' | 'OR') => void;
  setSortBy: (sort: SortBy) => void;
  setSecondarySortBy: (sort: SecondarySortBy) => void;
  setFilterPanelMode: (mode: FilterPanelMode) => void;

  // Cards
  selectCard: (id: string | null) => void;
  addCard: () => string;
  duplicateCard: (id: string) => string | null;
  deleteCard: (id: string) => void;
  updateCard: (id: string, patch: Partial<CardItem>) => void;
  appendEffectSegment: (cardId: string, template: EffectTemplate) => void;
  appendTextSegment: (cardId: string, text?: string) => void;
  appendConditionSegment: (cardId: string, conditionText?: string) => void;
  updateSegment: (
    cardId: string,
    segmentId: string,
    patch: Partial<EffectSegment>
  ) => void;
  removeSegment: (cardId: string, segmentId: string) => void;
  moveSegment: (cardId: string, fromIdx: number, toIdx: number) => void;
  addTagToCard: (cardId: string, tag: string) => void;
  removeTagFromCard: (cardId: string, tag: string) => void;

  // Forms, Jobs & Variants
  addForm: (name: string) => void;
  deleteForm: (name: string) => void;
  addJob: (name: string) => void;
  deleteJob: (name: string) => void;
  setActiveVariant: (cardId: string, index: number) => void;
  addVariantToCard: (cardId: string, label: string) => void;
  removeVariantFromCard: (cardId: string, index: number) => void;
  updateVariantMeta: (
    cardId: string,
    index: number,
    patch: Partial<CardVariant>
  ) => void;

  // Config CRUD
  addClass: (c: Omit<ClassDef, 'id'>) => void;
  updateClass: (id: string, patch: Partial<ClassDef>) => void;
  deleteClass: (id: string) => void;

  addRarity: (r: Omit<RarityDef, 'id'>) => void;
  updateRarity: (id: string, patch: Partial<RarityDef>) => void;
  deleteRarity: (id: string) => void;

  addKeyword: (k: Omit<KeywordDef, 'id'>) => void;
  updateKeyword: (id: string, patch: Partial<KeywordDef>) => void;
  deleteKeyword: (id: string) => void;

  addEffectTemplate: (t: Omit<EffectTemplate, 'id'>) => void;
  updateEffectTemplate: (id: string, patch: Partial<EffectTemplate>) => void;
  deleteEffectTemplate: (id: string) => void;

  addCustomFieldDef: (f: Omit<CustomFieldDef, 'id'>) => void;
  deleteCustomFieldDef: (id: string) => void;

  // Layout
  updateLayoutElement: (
    id: CardElementId,
    patch: Partial<CardElementLayout>
  ) => void;
  resetLayout: () => void;

  // Module 2: Events
  addEvent: () => string;
  generateEventFromPreset: (preset: EventGeneratorPreset) => string;
  duplicateEvent: (id: string) => string | null;
  updateEvent: (id: string, patch: Partial<GameEvent>) => void;
  deleteEvent: (id: string) => void;
  addEventStage: (eventId: string, pos?: { x: number; y: number }) => string;
  addLinkedEventStage: (
    eventId: string,
    fromStageId: string,
    choiceId: string,
    pos: { x: number; y: number }
  ) => string;
  updateEventStage: (
    eventId: string,
    stageId: string,
    patch: Partial<EventStage>
  ) => void;
  autoLayoutEventStages: (eventId: string) => void;
  deleteEventStage: (eventId: string, stageId: string) => void;
  addEventChoice: (eventId: string, stageId: string) => void;
  updateEventChoice: (
    eventId: string,
    stageId: string,
    choiceId: string,
    patch: Partial<EventChoice>
  ) => void;
  deleteEventChoice: (eventId: string, stageId: string, choiceId: string) => void;

  // Module 3: Backpack Items (incl. Relics)
  addBackpackItem: (presetCategory?: BackpackItemCategory) => string;
  duplicateBackpackItem: (id: string) => string | null;
  updateBackpackItem: (id: string, patch: Partial<BackpackItem>) => void;
  deleteBackpackItem: (id: string) => void;

  // Module 4: Enemies
  addEnemy: () => string;
  duplicateEnemy: (id: string) => string | null;
  updateEnemy: (id: string, patch: Partial<EnemyItem>) => void;
  deleteEnemy: (id: string) => void;
  addEnemyIntent: (enemyId: string) => void;
  updateEnemyIntent: (
    enemyId: string,
    intentId: string,
    patch: Partial<EnemyIntent>
  ) => void;
  deleteEnemyIntent: (enemyId: string, intentId: string) => void;
}

const uid = (prefix: string) =>
  `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;

let saveTimer: ReturnType<typeof setTimeout> | null = null;

function schedulePersist(
  get: () => CardForgeState,
  set: (partial: Partial<CardForgeState>) => void
) {
  set({ saveStatus: 'saving' });
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = setTimeout(async () => {
    const { project, diskFileHandle } = get();
    try {
      const savedAt = await saveProjectToDB(project);
      if (diskFileHandle) {
        try {
          const writable = await diskFileHandle.createWritable();
          await writable.write(JSON.stringify(project, null, 2));
          await writable.close();
        } catch (diskErr) {
          console.warn('[CardForge] Disk mirror write failed:', diskErr);
        }
      }
      set({ saveStatus: 'saved', lastSavedAt: savedAt });
    } catch (err) {
      console.error('[CardForge] Persist error:', err);
      set({ saveStatus: 'error' });
    }
  }, 150);
}

/** Sync active variant's segments/text whenever segments are edited */
function syncCardSegments(
  card: CardItem,
  nextSegments: EffectSegment[],
  templates: EffectTemplate[]
): CardItem {
  if (!card.variants || card.variants.length === 0) {
    return { ...card, segments: nextSegments, updatedAt: Date.now() };
  }
  const idx = Math.max(
    0,
    Math.min(card.activeVariantIndex ?? 0, card.variants.length - 1)
  );
  const rendered = renderSegmentsText(nextSegments, templates);
  const nextVariants = card.variants.map((v, i) =>
    i === idx ? { ...v, segments: nextSegments, text: rendered } : v
  );
  return {
    ...card,
    segments: nextSegments,
    variants: nextVariants,
    updatedAt: Date.now(),
  };
}

const initial = createInitialProject();

export const useCardStore = create<CardForgeState>((set, get) => {
  const mutateProject = (
    updater: (prev: ProjectData) => ProjectData,
    recordHistory = true
  ) => {
    const state = get();
    const prev = state.project;
    const rawNext = { ...updater(prev), updatedAt: Date.now() };
    const next = migrateRelicsToBackpack(rawNext);
    const ops = diffProjectToOps(prev, next, getClientId());
    const past = recordHistory ? [...state.past.slice(-39), prev] : state.past;
    set({
      project: next,
      past,
      future: recordHistory ? [] : state.future,
      pendingOps:
        ops.length > 0 ? coalescePendingOps(state.pendingOps, ops) : state.pendingOps,
    });
    schedulePersist(get, set);
  };

  return {
    project: initial,
    hydrated: false,
    saveStatus: 'loading',
    lastSavedAt: null,
    activeModule: 'cards',
    selectedCardId: initial.cards[0]?.id ?? null,
    theme: loadInitialTheme(),
    lang: loadInitialLang(),
    editorPlacement: loadInitialEditorPlacement(),
    viewMode: 'grid',
    gridCols: 'auto',
    diskFileHandle: null,
    diskFileName: null,

    searchQuery: '',
    filterClassId: 'all',
    filterRarityId: 'all',
    filterJob: 'all',
    filterCosts: [],
    filterTags: [],
    tagFilterMode: 'AND',
    sortBy: 'default',
    secondarySortBy: 'none',
    filterPanelMode: loadInitialFilterMode(),

    past: [],
    future: [],
    pendingOps: [],

    ackPendingOps: (opIds) => {
      if (!opIds || opIds.length === 0) return;
      const ackSet = new Set(opIds);
      set((s) => ({
        pendingOps: s.pendingOps.filter((op) => !ackSet.has(op.opId)),
      }));
    },

    clearPendingOps: () => set({ pendingOps: [] }),

    applyRemoteOps: (ops) => {
      if (!ops || ops.length === 0) return;
      const state = get();
      const protectedKeys = new Set(
        state.pendingOps.map((op) => `${op.entityType}:${op.entityId}`)
      );
      const next = applySyncOps(state.project, ops, protectedKeys);
      if (next === state.project) return;
      set((s) => ({
        project: next,
        selectedCardId: s.selectedCardId ?? next.cards[0]?.id ?? null,
      }));
      schedulePersist(get, set);
    },

    hydrate: async () => {
      const saved = await loadProjectFromDB();
      if (saved && saved.cards) {
        const mergedLayout = { ...structuredClone(DEFAULT_LAYOUT), ...saved.layout };
        const tombstones = { ...(saved.tombstones ?? {}) };
        const baseClasses = Array.isArray(saved.classes) && saved.classes.length
          ? [...saved.classes]
          : [...DEFAULT_CLASSES];
        const hasStandardTypes = baseClasses.some(
          (c) => c.name === '攻击' || c.name === '技能'
        );
        if (hasStandardTypes) {
          for (const def of DEFAULT_CLASSES) {
            if (!baseClasses.some((c) => c.name === def.name)) {
              baseClasses.push(def);
            }
          }
        }
        const jobSet = new Set<string>(
          Array.isArray(saved.jobs) && saved.jobs.length
            ? saved.jobs
            : [...DEFAULT_JOBS]
        );
        for (const c of saved.cards) {
          const j = (c.job ?? '').trim();
          if (j) jobSet.add(j);
        }
        const mergedJobs = Array.from(jobSet).filter(
          (j) => !(tombstones[`job:${j}`] > 0)
        );
        const mergedProject: ProjectData = migrateRelicsToBackpack({
          ...createInitialProject(),
          ...saved,
          version: 2,
          forms: saved.forms?.length ? saved.forms : ['标准', '强化'],
          jobs: mergedJobs,
          classes: baseClasses,
          tombstones,
          layout: mergedLayout,
          customFieldDefs: saved.customFieldDefs ?? [],
          events: Array.isArray(saved.events) ? saved.events : [],
          backpackItems: Array.isArray(saved.backpackItems) ? saved.backpackItems : [],
          enemies: Array.isArray(saved.enemies) ? saved.enemies : [],
          relics: Array.isArray(saved.relics) ? saved.relics : [],
        });
        set({
          project: mergedProject,
          hydrated: true,
          saveStatus: 'saved',
          lastSavedAt: mergedProject.updatedAt,
          selectedCardId: mergedProject.cards[0]?.id ?? null,
        });
      } else {
        const fresh = createInitialProject();
        let savedAt = Date.now();
        try {
          savedAt = await saveProjectToDB(fresh);
        } catch (err) {
          console.warn('[RogueForge] Initial persist failed:', err);
        }
        set({
          project: fresh,
          hydrated: true,
          saveStatus: 'saved',
          lastSavedAt: savedAt,
          selectedCardId: fresh.cards[0]?.id ?? null,
        });
      }
    },

    setActiveModule: (activeModule) => set({ activeModule }),

    setTheme: (theme) => {
      try {
        window.localStorage.setItem(THEME_STORAGE_KEY, theme);
      } catch {
        // ignore
      }
      set({ theme });
    },

    setLang: (lang) => {
      try {
        window.localStorage.setItem(LANG_STORAGE_KEY, lang);
      } catch {
        // ignore
      }
      set({ lang });
    },

    setEditorPlacement: (editorPlacement) => {
      try {
        window.localStorage.setItem(EDITOR_PLACEMENT_KEY, editorPlacement);
      } catch {
        // ignore
      }
      set({ editorPlacement });
    },

    setViewMode: (viewMode) => set({ viewMode }),
    setGridCols: (gridCols) => set({ gridCols }),

    setProjectName: (projectName) =>
      mutateProject((p) => ({ ...p, projectName })),

    bindDiskFile: async () => {
      const picker = (window as unknown as {
        showSaveFilePicker?: (opts: unknown) => Promise<FileSystemFileHandle>;
      }).showSaveFilePicker;
      if (!picker) return false;
      try {
        const handle = await picker({
          suggestedName: `${get().project.projectName || 'card-forge'}.json`,
          types: [
            {
              description: 'CardForge JSON Project',
              accept: { 'application/json': ['.json'] },
            },
          ],
        });
        const writable = await handle.createWritable();
        await writable.write(JSON.stringify(get().project, null, 2));
        await writable.close();
        set({
          diskFileHandle: handle,
          diskFileName: handle.name,
          saveStatus: 'saved',
          lastSavedAt: Date.now(),
        });
        return true;
      } catch {
        return false;
      }
    },

    unbindDiskFile: () => set({ diskFileHandle: null, diskFileName: null }),

    importProjectJson: (raw) => {
      const current = get().project;
      if (isLegacyProjectJson(raw)) {
        const converted = convertLegacyToProject(raw, current);
        const { merged, stats } = mergeProjectsNonDestructive(current, converted, {
          dedupeByContent: true,
          respectTombstones: false,
        });
        mutateProject(() => merged);
        set({
          selectedCardId: get().selectedCardId ?? merged.cards[0]?.id ?? null,
          searchQuery: '',
          filterClassId: 'all',
          filterRarityId: 'all',
          filterJob: 'all',
          filterCosts: [],
          filterTags: [],
        });
        return {
          mode: 'legacy',
          count: stats.addedCards,
          updatedCount: stats.updatedCards,
          skippedDuplicates: stats.skippedDuplicateCards,
        };
      }

      const data = raw as Partial<ProjectData>;
      const base = createInitialProject();
      const mergedLayout = { ...structuredClone(DEFAULT_LAYOUT), ...(data.layout ?? {}) };
      const normalized: ProjectData = {
        ...base,
        ...data,
        version: 2,
        forms: Array.isArray(data.forms) && data.forms.length ? data.forms : ['标准', '强化'],
        jobs: Array.isArray(data.jobs) && data.jobs.length ? data.jobs : [...DEFAULT_JOBS],
        layout: mergedLayout,
        classes: Array.isArray(data.classes) && data.classes.length ? data.classes : base.classes,
        rarities: Array.isArray(data.rarities) && data.rarities.length ? data.rarities : base.rarities,
        keywords: Array.isArray(data.keywords) ? data.keywords : base.keywords,
        effectTemplates: Array.isArray(data.effectTemplates) && data.effectTemplates.length ? data.effectTemplates : base.effectTemplates,
        customFieldDefs: Array.isArray(data.customFieldDefs) ? data.customFieldDefs : [],
        cards: Array.isArray(data.cards) ? data.cards : [],
        events: Array.isArray(data.events) ? data.events : [],
        backpackItems: Array.isArray(data.backpackItems) ? data.backpackItems : [],
        enemies: Array.isArray(data.enemies) ? data.enemies : [],
        relics: Array.isArray(data.relics) ? data.relics : [],
      };
      const { merged, stats } = mergeProjectsNonDestructive(current, normalized, {
        dedupeByContent: true,
        respectTombstones: false,
      });
      mutateProject(() => merged);
      set({
        selectedCardId: get().selectedCardId ?? merged.cards[0]?.id ?? null,
        searchQuery: '',
        filterClassId: 'all',
        filterRarityId: 'all',
        filterJob: 'all',
        filterCosts: [],
        filterTags: [],
      });
      return {
        mode: 'native',
        count: stats.addedCards,
        updatedCount: stats.updatedCards,
        skippedDuplicates: stats.skippedDuplicateCards,
      };
    },

    mergeProjectFromRemote: (remote) => {
      const current = get().project;
      const base = createInitialProject();
      const normalizedRemote: ProjectData = {
        ...base,
        ...remote,
        version: 2,
        forms: Array.isArray(remote.forms) && remote.forms.length ? remote.forms : base.forms,
        jobs: Array.isArray(remote.jobs) && remote.jobs.length ? remote.jobs : base.jobs,
        classes: Array.isArray(remote.classes) && remote.classes.length ? remote.classes : base.classes,
        rarities: Array.isArray(remote.rarities) && remote.rarities.length ? remote.rarities : base.rarities,
        keywords: Array.isArray(remote.keywords) ? remote.keywords : base.keywords,
        effectTemplates: Array.isArray(remote.effectTemplates) && remote.effectTemplates.length ? remote.effectTemplates : base.effectTemplates,
        customFieldDefs: Array.isArray(remote.customFieldDefs) ? remote.customFieldDefs : [],
        cards: Array.isArray(remote.cards) ? remote.cards : [],
        events: Array.isArray(remote.events) ? remote.events : [],
        backpackItems: Array.isArray(remote.backpackItems) ? remote.backpackItems : [],
        enemies: Array.isArray(remote.enemies) ? remote.enemies : [],
        relics: Array.isArray(remote.relics) ? remote.relics : [],
      };
      const { merged } = mergeProjectsNonDestructive(current, normalizedRemote, {
        dedupeByContent: false,
        respectTombstones: true,
      });
      set((s) => ({
        project: merged,
        selectedCardId: s.selectedCardId ?? merged.cards[0]?.id ?? null,
      }));
      schedulePersist(get, set);
    },

    resetDemoProject: () => {
      const fresh = createInitialProject();
      mutateProject(() => fresh);
      set({ selectedCardId: fresh.cards[0]?.id ?? null });
    },

    undo: () => {
      const { past, project, future, pendingOps } = get();
      if (past.length === 0) return;
      const previous = past[past.length - 1];
      const ops = diffProjectToOps(project, previous, getClientId());
      set({
        project: previous,
        past: past.slice(0, -1),
        future: [project, ...future.slice(0, 39)],
        pendingOps: ops.length > 0 ? coalescePendingOps(pendingOps, ops) : pendingOps,
      });
      schedulePersist(get, set);
    },

    redo: () => {
      const { past, project, future, pendingOps } = get();
      if (future.length === 0) return;
      const next = future[0];
      const ops = diffProjectToOps(project, next, getClientId());
      set({
        project: next,
        past: [...past, project],
        future: future.slice(1),
        pendingOps: ops.length > 0 ? coalescePendingOps(pendingOps, ops) : pendingOps,
      });
      schedulePersist(get, set);
    },

    setSearchQuery: (searchQuery) => set({ searchQuery }),
    setFilterClassId: (filterClassId) => set({ filterClassId }),
    setFilterRarityId: (filterRarityId) => set({ filterRarityId }),
    setFilterJob: (filterJob) => set({ filterJob }),
    toggleFilterCost: (key) =>
      set((s) => ({
        filterCosts: s.filterCosts.includes(key)
          ? s.filterCosts.filter((k) => k !== key)
          : [...s.filterCosts, key],
      })),
    clearFilterCosts: () => set({ filterCosts: [] }),
    toggleFilterTag: (tag) =>
      set((s) => ({
        filterTags: s.filterTags.includes(tag)
          ? s.filterTags.filter((t) => t !== tag)
          : [...s.filterTags, tag],
      })),
    clearFilters: () =>
      set({
        searchQuery: '',
        filterClassId: 'all',
        filterRarityId: 'all',
        filterJob: 'all',
        filterCosts: [],
        filterTags: [],
      }),
    setTagFilterMode: (tagFilterMode) => set({ tagFilterMode }),
    setSortBy: (sortBy) =>
      set((s) => ({
        sortBy,
        secondarySortBy: s.secondarySortBy === sortBy ? 'none' : s.secondarySortBy,
      })),
    setSecondarySortBy: (secondarySortBy) =>
      set((s) => ({
        secondarySortBy:
          secondarySortBy !== 'none' && secondarySortBy === s.sortBy
            ? 'none'
            : secondarySortBy,
      })),
    setFilterPanelMode: (filterPanelMode) => {
      try {
        window.localStorage.setItem(FILTER_MODE_KEY, filterPanelMode);
      } catch {
        // ignore
      }
      set({ filterPanelMode });
    },

    selectCard: (selectedCardId) => set({ selectedCardId }),

    addCard: () => {
      const id = uid('card');
      const now = Date.now();
      const { project } = get();
      const newCard: CardItem = {
        id,
        name: '未命名卡牌',
        cost: 1,
        attack: null,
        block: null,
        heal: null,
        classId: project.classes[0]?.id ?? 'neutral',
        rarityId: project.rarities[0]?.id ?? 'common',
        tags: [],
        segments: [],
        customFields: Object.fromEntries(
          project.customFieldDefs.map((f) => [f.id, f.defaultValue])
        ),
        createdAt: now,
        updatedAt: now,
      };
      mutateProject((p) => ({
        ...p,
        cards: [newCard, ...p.cards],
      }));
      set({ selectedCardId: id });
      return id;
    },

    duplicateCard: (id) => {
      const source = get().project.cards.find((c) => c.id === id);
      if (!source) return null;
      const newId = uid('card');
      const now = Date.now();
      const copy: CardItem = {
        ...structuredClone(source),
        id: newId,
        name: `${source.name} 副本`,
        createdAt: now,
        updatedAt: now,
      };
      mutateProject((p) => ({
        ...p,
        cards: [copy, ...p.cards],
      }));
      set({ selectedCardId: newId });
      return newId;
    },

    deleteCard: (id) => {
      const now = Date.now();
      mutateProject((p) => ({
        ...p,
        cards: p.cards.filter((c) => c.id !== id),
        backpackItems: p.backpackItems.map((item) =>
          item.linkedCards?.some((lc) => lc.cardId === id)
            ? {
                ...item,
                linkedCards: item.linkedCards.filter((lc) => lc.cardId !== id),
                updatedAt: now,
              }
            : item
        ),
        tombstones: { ...(p.tombstones ?? {}), [`card:${id}`]: now },
      }));
      const remaining = get().project.cards;
      if (get().selectedCardId === id) {
        set({ selectedCardId: remaining[0]?.id ?? null });
      }
    },

    updateCard: (id, patch) => {
      mutateProject((p) => ({
        ...p,
        cards: p.cards.map((c) =>
          c.id === id ? { ...c, ...patch, updatedAt: Date.now() } : c
        ),
      }));
    },

    appendEffectSegment: (cardId, template) => {
      mutateProject((p) => ({
        ...p,
        cards: p.cards.map((c) => {
          if (c.id !== cardId) return c;
          let val = template.defaultValue;
          const fieldPatch: Partial<CardItem> = {};
          if (template.hasValue && template.linkedField) {
            const existing = c[template.linkedField];
            if (existing !== null && existing !== undefined && existing > 0) {
              val = existing;
            } else {
              fieldPatch[template.linkedField] = val;
            }
          }
          const prevSegments = c.segments.map((seg, idx) =>
            idx === c.segments.length - 1 && seg.separator === '。'
              ? { ...seg, separator: '，' as const }
              : seg
          );
          const nextSeg: EffectSegment = {
            id: uid('seg'),
            kind: 'effect',
            templateId: template.id,
            value: template.hasValue ? val : undefined,
            separator: '。',
          };
          const nextTags =
            template.autoTag && !c.tags.includes(template.autoTag)
              ? [...c.tags, template.autoTag]
              : c.tags;
          const updatedCard = {
            ...c,
            ...fieldPatch,
            tags: nextTags,
          };
          return syncCardSegments(
            updatedCard,
            [...prevSegments, nextSeg],
            p.effectTemplates
          );
        }),
      }));
    },

    appendTextSegment: (cardId, text = '') => {
      mutateProject((p) => ({
        ...p,
        cards: p.cards.map((c) => {
          if (c.id !== cardId) return c;
          const prevSegments = c.segments.map((seg, idx) =>
            idx === c.segments.length - 1 && seg.separator === '。'
              ? { ...seg, separator: '，' as const }
              : seg
          );
          return syncCardSegments(
            c,
            [...prevSegments, { id: uid('seg'), kind: 'text', text, separator: '。' }],
            p.effectTemplates
          );
        }),
      }));
    },

    appendConditionSegment: (cardId, conditionText = '') => {
      mutateProject((p) => ({
        ...p,
        cards: p.cards.map((c) => {
          if (c.id !== cardId) return c;
          return syncCardSegments(
            c,
            [
              ...c.segments,
              {
                id: uid('seg'),
                kind: 'condition',
                conditionPrefix: '如果',
                conditionText,
                thenKeyword: '，则',
                separator: '',
              },
            ],
            p.effectTemplates
          );
        }),
      }));
    },

    updateSegment: (cardId, segmentId, patch) => {
      mutateProject((p) => ({
        ...p,
        cards: p.cards.map((c) => {
          if (c.id !== cardId) return c;
          const nextSegments = c.segments.map((s) =>
            s.id === segmentId ? { ...s, ...patch } : s
          );
          return syncCardSegments(c, nextSegments, p.effectTemplates);
        }),
      }));
    },

    removeSegment: (cardId, segmentId) => {
      mutateProject((p) => ({
        ...p,
        cards: p.cards.map((c) => {
          if (c.id !== cardId) return c;
          const nextSegments = c.segments.filter((s) => s.id !== segmentId);
          return syncCardSegments(c, nextSegments, p.effectTemplates);
        }),
      }));
    },

    moveSegment: (cardId, fromIdx, toIdx) => {
      mutateProject((p) => ({
        ...p,
        cards: p.cards.map((c) => {
          if (c.id !== cardId) return c;
          const list = [...c.segments];
          if (
            fromIdx < 0 ||
            toIdx < 0 ||
            fromIdx >= list.length ||
            toIdx >= list.length
          ) {
            return c;
          }
          const [moved] = list.splice(fromIdx, 1);
          list.splice(toIdx, 0, moved);
          return syncCardSegments(c, list, p.effectTemplates);
        }),
      }));
    },

    addTagToCard: (cardId, rawTag) => {
      const tag = rawTag.trim();
      if (!tag) return;
      mutateProject((p) => ({
        ...p,
        cards: p.cards.map((c) =>
          c.id === cardId && !c.tags.includes(tag)
            ? { ...c, tags: [...c.tags, tag], updatedAt: Date.now() }
            : c
        ),
      }));
    },

    removeTagFromCard: (cardId, tag) => {
      mutateProject((p) => ({
        ...p,
        cards: p.cards.map((c) =>
          c.id === cardId
            ? {
                ...c,
                tags: c.tags.filter((t) => t !== tag),
                updatedAt: Date.now(),
              }
            : c
        ),
      }));
    },

    addForm: (name) => {
      const clean = name.trim();
      if (!clean) return;
      mutateProject((p) => ({
        ...p,
        forms: p.forms.includes(clean) ? p.forms : [...p.forms, clean],
      }));
    },

    deleteForm: (name) =>
      mutateProject((p) => ({
        ...p,
        forms: p.forms.length <= 1 ? p.forms : p.forms.filter((f) => f !== name),
      })),

    addJob: (name) => {
      const clean = name.trim();
      if (!clean) return;
      mutateProject((p) => {
        const nextTombs = { ...(p.tombstones ?? {}) };
        delete nextTombs[`job:${clean}`];
        return {
          ...p,
          jobs: (p.jobs ?? []).includes(clean) ? p.jobs : [...(p.jobs ?? []), clean],
          tombstones: nextTombs,
        };
      });
    },

    deleteJob: (name) => {
      const now = Date.now();
      mutateProject((p) => ({
        ...p,
        jobs: (p.jobs ?? []).filter((j) => j !== name),
        cards: p.cards.map((c) =>
          c.job && c.job.trim() === name ? { ...c, job: undefined, updatedAt: now } : c
        ),
        tombstones: { ...(p.tombstones ?? {}), [`job:${name}`]: now },
      }));
    },

    setActiveVariant: (cardId, index) => {
      set((state) => {
        const nextCards = state.project.cards.map((c) => {
          if (c.id !== cardId || !c.variants || c.variants.length === 0) return c;
          const safeIdx = Math.max(0, Math.min(index, c.variants.length - 1));
          if (c.activeVariantIndex === safeIdx) return c;
          const target = c.variants[safeIdx];
          const segs: EffectSegment[] =
            target.segments && target.segments.length > 0
              ? target.segments
              : target.text
                ? [{ id: uid('seg'), kind: 'text', text: target.text, separator: '' }]
                : [];
          return {
            ...c,
            activeVariantIndex: safeIdx,
            segments: structuredClone(segs),
          };
        });
        return {
          project: {
            ...state.project,
            cards: nextCards,
          },
        };
      });
      schedulePersist(get, set);
    },

    addVariantToCard: (cardId, label) => {
      mutateProject((p) => ({
        ...p,
        cards: p.cards.map((c) => {
          if (c.id !== cardId) return c;
          const firstFormLabel = p.forms[0] ?? '标准';
          const hasVariants = Boolean(c.variants && c.variants.length > 0);
          if (!hasVariants && label === firstFormLabel) {
            const singleVar: CardVariant = {
              label: firstFormLabel,
              text: renderSegmentsText(c.segments, p.effectTemplates),
              textColor: '#33281a',
              art: c.artDataUrl ?? '',
              segments: structuredClone(c.segments),
            };
            return {
              ...c,
              variants: [singleVar],
              activeVariantIndex: 0,
              updatedAt: Date.now(),
            };
          }

          const existing: CardVariant[] = hasVariants
            ? [...(c.variants ?? [])]
            : [
                {
                  label: firstFormLabel,
                  text: renderSegmentsText(c.segments, p.effectTemplates),
                  textColor: '#33281a',
                  art: c.artDataUrl ?? '',
                  segments: structuredClone(c.segments),
                },
              ];
          const newVar: CardVariant = {
            label,
            text: '',
            textColor: '#33281a',
            art: '',
            segments: [],
          };
          const nextVariants = [...existing, newVar];
          return {
            ...c,
            variants: nextVariants,
            activeVariantIndex: nextVariants.length - 1,
            segments: [],
            updatedAt: Date.now(),
          };
        }),
      }));
    },

    removeVariantFromCard: (cardId, index) => {
      mutateProject((p) => ({
        ...p,
        cards: p.cards.map((c) => {
          if (
            c.id !== cardId ||
            !c.variants ||
            c.variants.length <= 1 ||
            index < 0 ||
            index >= c.variants.length
          ) {
            return c;
          }
          const nextVariants = c.variants.filter((_, i) => i !== index);
          const curIdx = c.activeVariantIndex ?? 0;
          const rawNext = index < curIdx ? curIdx - 1 : curIdx;
          const nextIdx = Math.max(0, Math.min(rawNext, nextVariants.length - 1));
          const target = nextVariants[nextIdx];
          return {
            ...c,
            variants: nextVariants,
            activeVariantIndex: nextIdx,
            segments: target.segments
              ? structuredClone(target.segments)
              : target.text
                ? [{ id: uid('seg'), kind: 'text', text: target.text, separator: '' }]
                : [],
            updatedAt: Date.now(),
          };
        }),
      }));
    },

    updateVariantMeta: (cardId, index, patch) => {
      mutateProject((p) => ({
        ...p,
        cards: p.cards.map((c) => {
          if (c.id !== cardId || !c.variants) return c;
          return {
            ...c,
            variants: c.variants.map((v, i) => (i === index ? { ...v, ...patch } : v)),
            updatedAt: Date.now(),
          };
        }),
      }));
    },

    addClass: (c) =>
      mutateProject((p) => ({
        ...p,
        classes: [...p.classes, { ...c, id: uid('cls') }],
      })),

    updateClass: (id, patch) =>
      mutateProject((p) => ({
        ...p,
        classes: p.classes.map((c) => (c.id === id ? { ...c, ...patch } : c)),
      })),

    deleteClass: (id) =>
      mutateProject((p) => {
        if (p.classes.length <= 1) return p;
        const remaining = p.classes.filter((c) => c.id !== id);
        const fallbackId = remaining[0].id;
        return {
          ...p,
          classes: remaining,
          cards: p.cards.map((card) =>
            card.classId === id ? { ...card, classId: fallbackId } : card
          ),
        };
      }),

    addRarity: (r) =>
      mutateProject((p) => ({
        ...p,
        rarities: [...p.rarities, { ...r, id: uid('rar') }],
      })),

    updateRarity: (id, patch) =>
      mutateProject((p) => ({
        ...p,
        rarities: p.rarities.map((r) => (r.id === id ? { ...r, ...patch } : r)),
      })),

    deleteRarity: (id) =>
      mutateProject((p) => {
        if (p.rarities.length <= 1) return p;
        const remaining = p.rarities.filter((r) => r.id !== id);
        const fallbackId = remaining[0].id;
        return {
          ...p,
          rarities: remaining,
          cards: p.cards.map((card) =>
            card.rarityId === id ? { ...card, rarityId: fallbackId } : card
          ),
          backpackItems: p.backpackItems.map((item) =>
            item.rarityId === id ? { ...item, rarityId: fallbackId } : item
          ),
        };
      }),

    addKeyword: (k) =>
      mutateProject((p) => ({
        ...p,
        keywords: [...p.keywords, { ...k, id: uid('kw') }],
      })),

    updateKeyword: (id, patch) =>
      mutateProject((p) => ({
        ...p,
        keywords: p.keywords.map((k) => (k.id === id ? { ...k, ...patch } : k)),
      })),

    deleteKeyword: (id) =>
      mutateProject((p) => ({
        ...p,
        keywords: p.keywords.filter((k) => k.id !== id),
      })),

    addEffectTemplate: (t) =>
      mutateProject((p) => ({
        ...p,
        effectTemplates: [...p.effectTemplates, { ...t, id: uid('eff') }],
      })),

    updateEffectTemplate: (id, patch) =>
      mutateProject((p) => ({
        ...p,
        effectTemplates: p.effectTemplates.map((t) =>
          t.id === id ? { ...t, ...patch } : t
        ),
      })),

    deleteEffectTemplate: (id) =>
      mutateProject((p) => ({
        ...p,
        effectTemplates: p.effectTemplates.filter((t) => t.id !== id),
      })),

    addCustomFieldDef: (f) =>
      mutateProject((p) => ({
        ...p,
        customFieldDefs: [...p.customFieldDefs, { ...f, id: uid('fld') }],
      })),

    deleteCustomFieldDef: (id) =>
      mutateProject((p) => ({
        ...p,
        customFieldDefs: p.customFieldDefs.filter((f) => f.id !== id),
      })),

    updateLayoutElement: (id, patch) => {
      mutateProject(
        (p) => ({
          ...p,
          layout: {
            ...p.layout,
            [id]: { ...p.layout[id], ...patch },
          },
        }),
        false
      );
    },

    resetLayout: () =>
      mutateProject((p) => ({
        ...p,
        layout: structuredClone(DEFAULT_LAYOUT),
      })),

    /* ================= Module 2: Events ================= */
    addEvent: () => {
      const id = uid('evt');
      const now = Date.now();
      const stageId = uid('stg');
      const next: GameEvent = {
        id,
        title: '新奇遇事件',
        category: 'single',
        act: '第一章',
        background: '',
        tags: ['奇遇'],
        stages: [
          {
            id: stageId,
            title: 'Step 1：遭遇',
            triggerCondition: '',
            description: '',
            choices: [
              {
                id: uid('ch'),
                label: '接受提议',
                cost: '',
                reward: '',
                outcomeType: 'reward',
              },
              {
                id: uid('ch'),
                label: '离开',
                outcomeType: 'leave',
              },
            ],
          },
        ],
        createdAt: now,
        updatedAt: now,
      };
      mutateProject((p) => ({ ...p, events: [next, ...p.events] }));
      return id;
    },

    generateEventFromPreset: (preset) => {
      const id = uid('evt');
      const now = Date.now();
      let generated: GameEvent;

      if (preset === 'single-trade') {
        generated = {
          id,
          title: '神秘商人的等价交换',
          category: 'single',
          act: '第一章',
          background: '旅途中遇到带着诡异面具的商人，提出以代价换取高品级奖励。',
          tags: ['交易', '高风险'],
          stages: [
            {
              id: uid('stg'),
              title: 'Step 1：代价抉择',
              triggerCondition: '奇遇节点',
              description: '商人摊开三件包裹，等待你的选择。',
              choices: [
                {
                  id: uid('ch'),
                  label: '献祭交易',
                  condition: '生命 > 12',
                  cost: '失去 12 生命或指定道具',
                  reward: '获得 1 件稀有遗物',
                  outcomeType: 'reward',
                },
                {
                  id: uid('ch'),
                  label: '强行抢夺',
                  cost: '进入精英战斗',
                  reward: '普通战利品（低于交易品级）',
                  outcomeType: 'battle',
                },
                {
                  id: uid('ch'),
                  label: '和平离开',
                  reward: '无事发生',
                  outcomeType: 'leave',
                },
              ],
            },
          ],
          createdAt: now,
          updatedAt: now,
        };
      } else if (preset === 'chain-2') {
        const stg1 = uid('stg');
        const stg2 = uid('stg');
        generated = {
          id,
          title: '两阶段因果奇遇',
          category: 'chain',
          act: '第一章',
          background: '前期抉择（援助/掠夺）将决定后续重逢的敌对或恩赐结局。',
          tags: ['连锁', '因果'],
          stages: [
            {
              id: stg1,
              title: 'Step 1：初次抉择',
              triggerCondition: '前中期奇遇',
              description: '面对落难或沉睡的神秘存在，你决定如何行动？',
              choices: [
                {
                  id: uid('ch'),
                  label: '掠夺资源',
                  cost: '记录敌对标记',
                  reward: '立刻获得阶段性战利品',
                  outcomeType: 'next_stage',
                  nextStageId: stg2,
                  flagSet: 'route=hostile',
                },
                {
                  id: uid('ch'),
                  label: '克制 / 援助',
                  condition: '投入适度物资',
                  cost: '无即时收益',
                  reward: '保留和平重逢可能',
                  outcomeType: 'next_stage',
                  nextStageId: stg2,
                  flagSet: 'route=peaceful',
                },
                {
                  id: uid('ch'),
                  label: '直接离开',
                  reward: '事件线结束',
                  outcomeType: 'branch_end',
                },
              ],
            },
            {
              id: stg2,
              title: 'Step 2：命运回响',
              triggerCondition: '根据 Step 1 标记进入对应分支',
              description: '在后续区域再次相遇，对方记住了你当初的所作所为。',
              choices: [
                {
                  id: uid('ch'),
                  label: '敌对线：爆发首领战',
                  condition: 'route=hostile',
                  reward: '获胜获得永久战斗状态',
                  outcomeType: 'battle',
                },
                {
                  id: uid('ch'),
                  label: '和平线：获得恩赐',
                  condition: 'route=peaceful',
                  reward: '直接获赠高品级遗物或全局增益',
                  outcomeType: 'reward',
                },
              ],
            },
          ],
          createdAt: now,
          updatedAt: now,
        };
      } else if (preset === 'chain-3') {
        const s1 = uid('stg');
        const s2 = uid('stg');
        const s3 = uid('stg');
        generated = {
          id,
          title: '三阶段终极神迹线',
          category: 'chain',
          act: '全章节',
          background: '多次抵挡世俗诱惑并付出代价，最终收获神话级神器卡牌或遗物。',
          tags: ['多阶段', '终极奖励'],
          stages: [
            {
              id: s1,
              title: 'Step 1：线索与诱惑',
              triggerCondition: '第一章开启',
              description: '发现通往传说秘宝的线索，面前摆着唾手可得的金币。',
              choices: [
                {
                  id: uid('ch'),
                  label: '拿走金币',
                  reward: '获得 120 金币（事件线关闭）',
                  outcomeType: 'branch_end',
                },
                {
                  id: uid('ch'),
                  label: '放弃财宝继续追寻',
                  reward: '推进至 Step 2',
                  outcomeType: 'next_stage',
                  nextStageId: s2,
                  flagSet: 'quest=phase2',
                },
              ],
            },
            {
              id: s2,
              title: 'Step 2：真伪试炼',
              triggerCondition: '持有阶段线索',
              description: '找到一件赝品遗物，摧毁它才能定位真正的秘宝所在。',
              choices: [
                {
                  id: uid('ch'),
                  label: '保留赝品使用',
                  reward: '保留普通级道具，事件结束',
                  outcomeType: 'branch_end',
                },
                {
                  id: uid('ch'),
                  label: '摧毁定位',
                  cost: '承受精神/生命代价',
                  reward: '解锁终章节点',
                  outcomeType: 'next_stage',
                  nextStageId: s3,
                  flagSet: 'quest=final',
                },
              ],
            },
            {
              id: s3,
              title: 'Step 3：终焉收获',
              triggerCondition: 'quest=final',
              description: '击败同行竞争者后，真正的神器就在眼前。',
              choices: [
                {
                  id: uid('ch'),
                  label: '迎战并夺取神器',
                  cost: '首领级战斗 + 巨额代价',
                  reward: '获得神话级专属卡牌 / 遗物',
                  outcomeType: 'battle',
                },
              ],
            },
          ],
          createdAt: now,
          updatedAt: now,
        };
      } else {
        generated = {
          id,
          title: '迷雾精英遭遇',
          category: 'single',
          act: '第二章',
          background: '迷雾中突然浮现的强敌，可选择绕行保命或正面迎战夺取稀有素材。',
          tags: ['战斗', '素材'],
          stages: [
            {
              id: uid('stg'),
              title: 'Step 1：正面遭遇',
              triggerCondition: '探索事件',
              description: '前方出现巡逻的强敌，是否迎战？',
              choices: [
                {
                  id: uid('ch'),
                  label: '绕行避开',
                  reward: '获得短期临时增益 Buff，无战利品',
                  outcomeType: 'leave',
                },
                {
                  id: uid('ch'),
                  label: '正面迎战',
                  cost: '强制进入战斗',
                  reward: '常规战利品 + 专属加工素材',
                  outcomeType: 'battle',
                },
              ],
            },
          ],
          createdAt: now,
          updatedAt: now,
        };
      }

      mutateProject((p) => ({ ...p, events: [generated, ...p.events] }));
      return id;
    },

    duplicateEvent: (id) => {
      const src = get().project.events.find((e) => e.id === id);
      if (!src) return null;
      const newId = uid('evt');
      const now = Date.now();
      const copy: GameEvent = {
        ...structuredClone(src),
        id: newId,
        title: `${src.title} 副本`,
        createdAt: now,
        updatedAt: now,
      };
      mutateProject((p) => ({ ...p, events: [copy, ...p.events] }));
      return newId;
    },

    updateEvent: (id, patch) =>
      mutateProject((p) => ({
        ...p,
        events: p.events.map((e) =>
          e.id === id ? { ...e, ...patch, updatedAt: Date.now() } : e
        ),
      })),

    deleteEvent: (id) =>
      mutateProject((p) => ({
        ...p,
        events: p.events.filter((e) => e.id !== id),
        tombstones: { ...(p.tombstones ?? {}), [`event:${id}`]: Date.now() },
      })),

    addEventStage: (eventId, pos) => {
      const newId = uid('stg');
      mutateProject((p) => ({
        ...p,
        events: p.events.map((e) => {
          if (e.id !== eventId) return e;
          const idx = e.stages.length + 1;
          const newStage: EventStage = {
            id: newId,
            title: `Step ${idx}：新节点`,
            triggerCondition: '',
            description: '',
            x: pos?.x ?? 60 + (idx - 1) * 320,
            y: pos?.y ?? 80 + ((idx - 1) % 2) * 140,
            choices: [
              {
                id: uid('ch'),
                label: '选项一',
                outcomeType: 'reward',
              },
            ],
          };
          return {
            ...e,
            category: e.stages.length >= 1 ? 'chain' : e.category,
            stages: [...e.stages, newStage],
            updatedAt: Date.now(),
          };
        }),
      }));
      return newId;
    },

    addLinkedEventStage: (eventId, fromStageId, choiceId, pos) => {
      const newId = uid('stg');
      mutateProject((p) => ({
        ...p,
        events: p.events.map((e) => {
          if (e.id !== eventId) return e;
          const idx = e.stages.length + 1;
          const newStage: EventStage = {
            id: newId,
            title: `Step ${idx}：分支节点`,
            triggerCondition: '',
            description: '',
            x: pos.x,
            y: pos.y,
            choices: [
              {
                id: uid('ch'),
                label: '继续',
                outcomeType: 'reward',
              },
            ],
          };
          return {
            ...e,
            category: 'chain',
            stages: [
              ...e.stages.map((s) =>
                s.id === fromStageId
                  ? {
                      ...s,
                      choices: s.choices.map((c) =>
                        c.id === choiceId
                          ? {
                              ...c,
                              outcomeType: 'next_stage' as const,
                              nextStageId: newId,
                            }
                          : c
                      ),
                    }
                  : s
              ),
              newStage,
            ],
            updatedAt: Date.now(),
          };
        }),
      }));
      return newId;
    },

    updateEventStage: (eventId, stageId, patch) =>
      mutateProject((p) => ({
        ...p,
        events: p.events.map((e) =>
          e.id === eventId
            ? {
                ...e,
                stages: e.stages.map((s) =>
                  s.id === stageId ? { ...s, ...patch } : s
                ),
                updatedAt: Date.now(),
              }
            : e
        ),
      })),

    autoLayoutEventStages: (eventId) =>
      mutateProject((p) => ({
        ...p,
        events: p.events.map((e) => {
          if (e.id !== eventId) return e;
          // BFS topological depth layout from root stages
          const incoming = new Set<string>();
          for (const s of e.stages) {
            for (const c of s.choices) {
              if (c.nextStageId) incoming.add(c.nextStageId);
            }
          }
          const roots = e.stages.filter((s) => !incoming.has(s.id));
          const queue: Array<{ id: string; depth: number }> = (
            roots.length > 0 ? roots : e.stages.slice(0, 1)
          ).map((r) => ({ id: r.id, depth: 0 }));

          const depthMap = new Map<string, number>();
          const stageMap = new Map(e.stages.map((s) => [s.id, s]));

          while (queue.length > 0) {
            const cur = queue.shift()!;
            if (depthMap.has(cur.id)) continue;
            depthMap.set(cur.id, cur.depth);
            const stg = stageMap.get(cur.id);
            if (stg) {
              for (const c of stg.choices) {
                if (c.nextStageId && !depthMap.has(c.nextStageId)) {
                  queue.push({ id: c.nextStageId, depth: cur.depth + 1 });
                }
              }
            }
          }
          // Any disconnected stages go after the last depth
          let maxDepth = 0;
          depthMap.forEach((d) => {
            if (d > maxDepth) maxDepth = d;
          });
          for (const s of e.stages) {
            if (!depthMap.has(s.id)) {
              depthMap.set(s.id, maxDepth + 1);
            }
          }

          // Group by column and stack vertically with generous spacing
          const colY = new Map<number, number>();
          return {
            ...e,
            stages: e.stages.map((s) => {
              const col = depthMap.get(s.id) ?? 0;
              const y = colY.get(col) ?? 64;
              const estHeight = 140 + Math.max(1, s.choices.length) * 34;
              colY.set(col, y + estHeight + 48);
              return { ...s, x: 48 + col * 336, y };
            }),
            updatedAt: Date.now(),
          };
        }),
      })),

    deleteEventStage: (eventId, stageId) =>
      mutateProject((p) => ({
        ...p,
        events: p.events.map((e) =>
          e.id === eventId && e.stages.length > 1
            ? {
                ...e,
                stages: e.stages
                  .filter((s) => s.id !== stageId)
                  .map((s) => ({
                    ...s,
                    choices: s.choices.map((c) =>
                      c.nextStageId === stageId
                        ? {
                            ...c,
                            nextStageId: undefined,
                            outcomeType:
                              c.outcomeType === 'next_stage'
                                ? ('reward' as const)
                                : c.outcomeType,
                          }
                        : c
                    ),
                  })),
                updatedAt: Date.now(),
              }
            : e
        ),
      })),

    addEventChoice: (eventId, stageId) =>
      mutateProject((p) => ({
        ...p,
        events: p.events.map((e) =>
          e.id === eventId
            ? {
                ...e,
                stages: e.stages.map((s) =>
                  s.id === stageId
                    ? {
                        ...s,
                        choices: [
                          ...s.choices,
                          {
                            id: uid('ch'),
                            label: '新选项',
                            outcomeType: 'reward',
                          },
                        ],
                      }
                    : s
                ),
                updatedAt: Date.now(),
              }
            : e
        ),
      })),

    updateEventChoice: (eventId, stageId, choiceId, patch) =>
      mutateProject((p) => ({
        ...p,
        events: p.events.map((e) =>
          e.id === eventId
            ? {
                ...e,
                stages: e.stages.map((s) =>
                  s.id === stageId
                    ? {
                        ...s,
                        choices: s.choices.map((c) =>
                          c.id === choiceId ? { ...c, ...patch } : c
                        ),
                      }
                    : s
                ),
                updatedAt: Date.now(),
              }
            : e
        ),
      })),

    deleteEventChoice: (eventId, stageId, choiceId) =>
      mutateProject((p) => ({
        ...p,
        events: p.events.map((e) =>
          e.id === eventId
            ? {
                ...e,
                stages: e.stages.map((s) =>
                  s.id === stageId
                    ? {
                        ...s,
                        choices: s.choices.filter((c) => c.id !== choiceId),
                      }
                    : s
                ),
                updatedAt: Date.now(),
              }
            : e
        ),
      })),

    /* ================= Module 3: Backpack Items (incl. Relics) ================= */
    addBackpackItem: (presetCategory) => {
      const id = uid('bp');
      const now = Date.now();
      const isRelic = presetCategory === 'relic';
      const item: BackpackItem = {
        id,
        name: isRelic ? '未命名遗物' : '未命名物品',
        category: presetCategory ?? 'equipment',
        rarityId: get().project.rarities[0]?.id ?? 'common',
        shape: isRelic
          ? [[1]]
          : [
              [1, 1],
              [1, 0],
            ],
        color: isRelic ? '#f59e0b' : '#f472b6',
        effectText: '',
        description: '',
        stackable: false,
        maxStack: 1,
        price: isRelic ? 0 : 50,
        ...(isRelic ? { trigger: '常驻被动', relicTier: 'common' as const } : {}),
        tags: [],
        createdAt: now,
        updatedAt: now,
      };
      mutateProject((p) => ({
        ...p,
        backpackItems: [item, ...p.backpackItems],
      }));
      return id;
    },

    duplicateBackpackItem: (id) => {
      const src = get().project.backpackItems.find((i) => i.id === id);
      if (!src) return null;
      const newId = uid('bp');
      const now = Date.now();
      const copy: BackpackItem = {
        ...structuredClone(src),
        id: newId,
        name: `${src.name} 副本`,
        createdAt: now,
        updatedAt: now,
      };
      mutateProject((p) => ({
        ...p,
        backpackItems: [copy, ...p.backpackItems],
      }));
      return newId;
    },

    updateBackpackItem: (id, patch) =>
      mutateProject((p) => ({
        ...p,
        backpackItems: p.backpackItems.map((i) =>
          i.id === id ? { ...i, ...patch, updatedAt: Date.now() } : i
        ),
      })),

    deleteBackpackItem: (id) =>
      mutateProject((p) => ({
        ...p,
        backpackItems: p.backpackItems.filter((i) => i.id !== id),
        tombstones: { ...(p.tombstones ?? {}), [`backpack:${id}`]: Date.now() },
      })),

    /* ================= Module 4: Enemies ================= */
    addEnemy: () => {
      const id = uid('enemy');
      const now = Date.now();
      const enemy: EnemyItem = {
        id,
        name: '未命名敌人',
        tier: 'normal',
        act: '第一章',
        hpMin: 40,
        hpMax: 48,
        passives: '',
        intents: [
          {
            id: uid('int'),
            name: '普通攻击',
            type: 'attack',
            value: 8,
            hits: 1,
            description: '造成 8 点伤害。',
          },
        ],
        drops: '',
        tags: [],
        createdAt: now,
        updatedAt: now,
      };
      mutateProject((p) => ({ ...p, enemies: [enemy, ...p.enemies] }));
      return id;
    },

    duplicateEnemy: (id) => {
      const src = get().project.enemies.find((e) => e.id === id);
      if (!src) return null;
      const newId = uid('enemy');
      const now = Date.now();
      const copy: EnemyItem = {
        ...structuredClone(src),
        id: newId,
        name: `${src.name} 副本`,
        createdAt: now,
        updatedAt: now,
      };
      mutateProject((p) => ({ ...p, enemies: [copy, ...p.enemies] }));
      return newId;
    },

    updateEnemy: (id, patch) =>
      mutateProject((p) => ({
        ...p,
        enemies: p.enemies.map((e) =>
          e.id === id ? { ...e, ...patch, updatedAt: Date.now() } : e
        ),
      })),

    deleteEnemy: (id) =>
      mutateProject((p) => ({
        ...p,
        enemies: p.enemies.filter((e) => e.id !== id),
        events: p.events.map((evt) => ({
          ...evt,
          stages: evt.stages.map((s) => ({
            ...s,
            choices: s.choices.map((c) =>
              c.battleEnemyId === id ? { ...c, battleEnemyId: undefined } : c
            ),
          })),
        })),
        tombstones: { ...(p.tombstones ?? {}), [`enemy:${id}`]: Date.now() },
      })),

    addEnemyIntent: (enemyId) =>
      mutateProject((p) => ({
        ...p,
        enemies: p.enemies.map((e) =>
          e.id === enemyId
            ? {
                ...e,
                intents: [
                  ...e.intents,
                  {
                    id: uid('int'),
                    name: '新意图',
                    type: 'attack',
                    value: 10,
                    hits: 1,
                    description: '',
                  },
                ],
                updatedAt: Date.now(),
              }
            : e
        ),
      })),

    updateEnemyIntent: (enemyId, intentId, patch) =>
      mutateProject((p) => ({
        ...p,
        enemies: p.enemies.map((e) =>
          e.id === enemyId
            ? {
                ...e,
                intents: e.intents.map((i) =>
                  i.id === intentId ? { ...i, ...patch } : i
                ),
                updatedAt: Date.now(),
              }
            : e
        ),
      })),

    deleteEnemyIntent: (enemyId, intentId) =>
      mutateProject((p) => ({
        ...p,
        enemies: p.enemies.map((e) =>
          e.id === enemyId
            ? {
                ...e,
                intents: e.intents.filter((i) => i.id !== intentId),
                updatedAt: Date.now(),
              }
            : e
        ),
      })),
  };
});
