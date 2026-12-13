import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Backpack,
  Cloud,
  Compass,
  Download,
  Gem,
  Layers,
  Settings,
  Skull,
  Sparkles,
  Upload,
} from 'lucide-react';
import {
  type CostFilterKey,
  type SecondarySortBy,
  type SortBy,
  useCardStore,
} from './store/useCardStore';
import {
  type CardItem,
  type EffectTemplate,
  renderCardDescription,
  renderSegmentsText,
  StudioModule,
} from './types/card';
import { useI18n } from './utils/i18n';
import {
  GlassButton,
  GlassPanel,
  IOS_SHEET,
  IOS_SPRING,
  LiquidGlassSvgDefs,
} from './components/LiquidGlass';
import { CardFilterBar, type TermEntry } from './components/CardFilterBar';
import { CardGalleryGrid } from './components/CardGalleryGrid';
import { CardEditorPanel } from './components/CardEditorPanel';
import { EventsWorkspace } from './components/EventsWorkspace';
import { BackpackWorkspace } from './components/BackpackWorkspace';
import { EnemiesWorkspace } from './components/EnemiesWorkspace';
import { RelicsWorkspace } from './components/RelicsWorkspace';
import { ConfigModal, type ConfigTab } from './components/ConfigModal';
import { ExportModal } from './components/ExportModal';
import {
  type ActiveRoomSession,
  CloudRoomModal,
} from './components/CloudRoomModal';
import { WelcomeGuideModal } from './components/WelcomeGuideModal';
import {
  createCloudRoom,
  fetchCloudRoom,
  fetchCloudRoomMeta,
  leaveCloudRoomPresence,
  pushCloudRoom,
} from './utils/cloudSync';

const GUIDE_SEEN_KEY = 'rogueforge_guide_seen_v1';
const ROOM_SESSION_KEY = 'rogueforge_room_session_v1';

function readStoredSession(): ActiveRoomSession | null {
  try {
    const raw = localStorage.getItem(ROOM_SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed.code === 'string') return parsed;
  } catch {
    // ignore
  }
  return null;
}

function readGuideSeen(): boolean {
  try {
    return localStorage.getItem(GUIDE_SEEN_KEY) === '1';
  } catch {
    return false;
  }
}

const MODULES: Array<{
  id: StudioModule;
  zh: string;
  en: string;
  icon: React.FC<{ className?: string }>;
}> = [
  { id: 'cards', zh: '卡牌', en: 'Cards', icon: Layers },
  { id: 'events', zh: '事件', en: 'Events', icon: Compass },
  { id: 'backpack', zh: '背包', en: 'Bag', icon: Backpack },
  { id: 'enemies', zh: '敌人', en: 'Enemies', icon: Skull },
  { id: 'relics', zh: '遗物', en: 'Relics', icon: Gem },
];

export default function App() {
  const { t } = useI18n();
  const {
    project,
    hydrated,
    saveStatus,
    lastSavedAt,
    activeModule,
    selectedCardId,
    theme,
    editorPlacement,
    viewMode,
    gridCols,
    searchQuery,
    filterClassId,
    filterRarityId,
    filterJob,
    filterCosts,
    filterTags,
    tagFilterMode,
    sortBy,
    secondarySortBy,
    hydrate,
    setActiveModule,
    setProjectName,
    importProjectJson,
    mergeProjectFromRemote,
    selectCard,
    addCard,
    undo,
    redo,
  } = useCardStore();

  const [editorOpen, setEditorOpen] = useState(false);
  const [configOpen, setConfigOpen] = useState(false);
  const [configTab, setConfigTab] = useState<ConfigTab>('general');
  const [exportOpen, setExportOpen] = useState(false);
  const [cloudOpen, setCloudOpen] = useState(false);
  const [guideOpen, setGuideOpen] = useState<boolean>(() => !readGuideSeen());
  const [roomSession, setRoomSession] = useState<ActiveRoomSession | null>(() =>
    readStoredSession()
  );
  const [cloudSyncing, setCloudSyncing] = useState(false);
  const [cloudError, setCloudError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const importInputRef = useRef<HTMLInputElement | null>(null);
  const skipNextPushRef = useRef(false);
  const lastSyncedUpdatedAtRef = useRef<number>(0);
  const urlRoomCheckedRef = useRef(false);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => {
      setToast((cur) => (cur === msg ? null : cur));
    }, 3000);
  }, []);

  const persistSession = useCallback((next: ActiveRoomSession | null) => {
    setRoomSession(next);
    try {
      if (next) localStorage.setItem(ROOM_SESSION_KEY, JSON.stringify(next));
      else localStorage.removeItem(ROOM_SESSION_KEY);
    } catch {
      // ignore
    }
  }, []);

  const handleCreateRoom = useCallback(
    async (customCode: string, passcode: string) => {
      setCloudSyncing(true);
      setCloudError(null);
      try {
        const meta = await createCloudRoom({
          project: useCardStore.getState().project,
          code: customCode || undefined,
          passcode: passcode || undefined,
        });
        lastSyncedUpdatedAtRef.current = useCardStore.getState().project.updatedAt;
        persistSession({
          code: meta.code,
          passcode,
          version: meta.version,
          updatedAt: meta.updatedAt,
          autoSync: true,
          onlineCount: meta.onlineCount ?? 1,
        });
        showToast(
          useCardStore.getState().lang === 'en'
            ? `Cloud room ${meta.code} created`
            : `云端房间 ${meta.code} 已创建`
        );
      } catch (err) {
        setCloudError(
          err instanceof Error
            ? err.message
            : useCardStore.getState().lang === 'en'
              ? 'Failed to create room'
              : '创建房间失败'
        );
      } finally {
        setCloudSyncing(false);
      }
    },
    [persistSession, showToast]
  );

  const handleJoinRoom = useCallback(
    async (code: string, passcode: string) => {
      const normalized = code.trim().toUpperCase();
      if (!normalized) return;
      setCloudSyncing(true);
      setCloudError(null);
      try {
        const full = await fetchCloudRoom(normalized, passcode || undefined);
        skipNextPushRef.current = true;
        mergeProjectFromRemote(full.project);
        lastSyncedUpdatedAtRef.current = useCardStore.getState().project.updatedAt;
        persistSession({
          code: full.code,
          passcode,
          version: full.version,
          updatedAt: full.updatedAt,
          autoSync: true,
          onlineCount: full.onlineCount ?? 1,
        });
        setGuideOpen(false);
        showToast(
          useCardStore.getState().lang === 'en'
            ? `Joined room ${full.code} (v${full.version})`
            : `已加入房间 ${full.code}（v${full.version}）`
        );
      } catch (err) {
        setCloudError(
          err instanceof Error
            ? err.message
            : useCardStore.getState().lang === 'en'
              ? 'Failed to join room'
              : '加入房间失败'
        );
      } finally {
        setCloudSyncing(false);
      }
    },
    [mergeProjectFromRemote, persistSession, showToast]
  );

  const handlePullNow = useCallback(async () => {
    if (!roomSession) return;
    setCloudSyncing(true);
    setCloudError(null);
    try {
      const full = await fetchCloudRoom(
        roomSession.code,
        roomSession.passcode || undefined
      );
      skipNextPushRef.current = true;
      mergeProjectFromRemote(full.project);
      lastSyncedUpdatedAtRef.current = useCardStore.getState().project.updatedAt;
      persistSession({
        ...roomSession,
        version: full.version,
        updatedAt: full.updatedAt,
        onlineCount: full.onlineCount ?? roomSession.onlineCount ?? 1,
      });
      showToast(
        useCardStore.getState().lang === 'en'
          ? `Pulled & merged cloud snapshot (v${full.version})`
          : `已无损合并云端最新版本 (v${full.version})`
      );
    } catch (err) {
      setCloudError(
        err instanceof Error
          ? err.message
          : useCardStore.getState().lang === 'en'
            ? 'Pull failed'
            : '拉取失败'
      );
    } finally {
      setCloudSyncing(false);
    }
  }, [mergeProjectFromRemote, persistSession, roomSession, showToast]);

  const handlePushNow = useCallback(
    async (force = false) => {
      if (!roomSession) return;
      setCloudSyncing(true);
      setCloudError(null);
      try {
        const currentProject = useCardStore.getState().project;
        const meta = await pushCloudRoom({
          code: roomSession.code,
          passcode: roomSession.passcode || undefined,
          project: currentProject,
          baseVersion: roomSession.version,
          force,
        });
        if (!force && meta.mergedProject) {
          skipNextPushRef.current = true;
          mergeProjectFromRemote(meta.mergedProject);
        }
        lastSyncedUpdatedAtRef.current = useCardStore.getState().project.updatedAt;
        persistSession({
          ...roomSession,
          version: meta.version,
          updatedAt: meta.updatedAt,
          onlineCount: meta.onlineCount ?? roomSession.onlineCount ?? 1,
        });
        showToast(
          useCardStore.getState().lang === 'en'
            ? `Synced to cloud (v${meta.version})`
            : `已无损同步到云端 (v${meta.version})`
        );
      } catch (err) {
        setCloudError(
          err instanceof Error
            ? err.message
            : useCardStore.getState().lang === 'en'
              ? 'Push failed'
              : '推送失败'
        );
      } finally {
        setCloudSyncing(false);
      }
    },
    [mergeProjectFromRemote, persistSession, roomSession, showToast]
  );

  // Auto-join ?room=CODE when opened via invite link
  useEffect(() => {
    if (!hydrated || urlRoomCheckedRef.current) return;
    urlRoomCheckedRef.current = true;
    const params = new URLSearchParams(window.location.search);
    const roomParam = params.get('room');
    if (roomParam && roomParam.trim()) {
      void handleJoinRoom(roomParam.trim(), '');
    }
  }, [hydrated, handleJoinRoom]);

  // Debounced auto-push when local project changes
  useEffect(() => {
    if (!hydrated || !roomSession || !roomSession.autoSync) return;
    if (project.updatedAt === lastSyncedUpdatedAtRef.current) return;
    if (skipNextPushRef.current) {
      skipNextPushRef.current = false;
      lastSyncedUpdatedAtRef.current = project.updatedAt;
      return;
    }

    const timer = setTimeout(async () => {
      try {
        setCloudSyncing(true);
        const latestProject = useCardStore.getState().project;
        const meta = await pushCloudRoom({
          code: roomSession.code,
          passcode: roomSession.passcode || undefined,
          project: latestProject,
          baseVersion: roomSession.version,
        });
        if (meta.mergedProject) {
          skipNextPushRef.current = true;
          mergeProjectFromRemote(meta.mergedProject);
        }
        lastSyncedUpdatedAtRef.current = useCardStore.getState().project.updatedAt;
        setCloudError(null);
        persistSession({
          ...roomSession,
          version: meta.version,
          updatedAt: meta.updatedAt,
          onlineCount: meta.onlineCount ?? roomSession.onlineCount ?? 1,
        });
      } catch (err) {
        setCloudError(
          err instanceof Error
            ? err.message
            : useCardStore.getState().lang === 'en'
              ? 'Auto-sync error'
              : '自动同步异常'
        );
      } finally {
        setCloudSyncing(false);
      }
    }, 1500);

    return () => clearTimeout(timer);
  }, [hydrated, project.updatedAt, roomSession, persistSession, mergeProjectFromRemote]);

  // Cleanly remove presence when closing tab
  useEffect(() => {
    if (!roomSession) return;
    const onBeforeUnload = () => {
      leaveCloudRoomPresence(roomSession.code);
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [roomSession]);

  // Background poll for remote updates & online presence every 6 seconds
  useEffect(() => {
    if (!hydrated || !roomSession) return;
    const interval = setInterval(async () => {
      try {
        const meta = await fetchCloudRoomMeta(
          roomSession.code,
          roomSession.passcode || undefined
        );
        if (roomSession.autoSync && meta.version > roomSession.version) {
          const full = await fetchCloudRoom(
            roomSession.code,
            roomSession.passcode || undefined
          );
          skipNextPushRef.current = true;
          mergeProjectFromRemote(full.project);
          lastSyncedUpdatedAtRef.current = useCardStore.getState().project.updatedAt;
          persistSession({
            ...roomSession,
            version: full.version,
            updatedAt: full.updatedAt,
            onlineCount: full.onlineCount ?? meta.onlineCount ?? 1,
          });
          setCloudError(null);
          showToast(
            useCardStore.getState().lang === 'en'
              ? `Synced collaborator update (v${full.version})`
              : `已合并协作者更新 (v${full.version})`
          );
        } else if (
          typeof meta.onlineCount === 'number' &&
          meta.onlineCount !== roomSession.onlineCount
        ) {
          persistSession({
            ...roomSession,
            onlineCount: meta.onlineCount,
          });
        }
      } catch {
        // silent background poll retry
      }
    }, 6000);
    return () => clearInterval(interval);
  }, [hydrated, roomSession, mergeProjectFromRemote, persistSession, showToast]);

  useEffect(() => {
    hydrate();
  }, [hydrate]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isTyping =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable);
      if (e.key === 'Escape') {
        setEditorOpen(false);
        return;
      }
      if (isTyping) return;

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) redo();
        else undo();
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        redo();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [undo, redo]);

  const allTerms = useMemo<TermEntry[]>(() => {
    const map = new Map<string, string | undefined>();
    for (const kw of project.keywords) {
      const name = kw.name.trim();
      if (name) map.set(name, kw.description || undefined);
    }
    for (const c of project.cards) {
      for (const tg of c.tags) {
        const clean = tg.trim();
        if (clean && !map.has(clean)) map.set(clean, undefined);
      }
    }
    return Array.from(map.entries())
      .map(([name, desc]) => ({ name, desc }))
      .sort((a, b) => a.name.localeCompare(b.name, 'zh-CN'));
  }, [project.keywords, project.cards]);

  const rarityOrder = useMemo(
    () => new Map(project.rarities.map((r, i) => [r.id, i])),
    [project.rarities]
  );

  const cardOrderMap = useMemo(
    () => new Map(project.cards.map((c, i) => [c.id, i])),
    [project.cards]
  );

  const filteredCards = useMemo(() => {
    const getCardCostKey = (card: CardItem): CostFilterKey => {
      if (!Number.isFinite(card.cost) || card.cost < 0) {
        return 'none';
      }
      const floored = Math.floor(card.cost);
      return floored >= 5 ? '5+' : (String(floored) as CostFilterKey);
    };

    const getCardAllText = (
      card: CardItem,
      templates: EffectTemplate[]
    ): string => {
      const activeDesc = renderCardDescription(card, templates);
      const variantTexts = (card.variants ?? []).map((v) => {
        const segText =
          v.segments && v.segments.length > 0
            ? renderSegmentsText(v.segments, templates)
            : '';
        return `${v.label ?? ''} ${v.text ?? ''} ${segText}`;
      });
      return `${activeDesc} ${variantTexts.join(' ')}`.toLowerCase();
    };

    const compareByKey = (
      a: CardItem,
      b: CardItem,
      key: SortBy | SecondarySortBy
    ): number => {
      if (key === 'none') return 0;
      if (key === 'default') {
        return (cardOrderMap.get(a.id) ?? 0) - (cardOrderMap.get(b.id) ?? 0);
      }
      if (key === 'updated') return b.updatedAt - a.updatedAt;
      if (key === 'cost-asc' || key === 'cost-desc') {
        const va = Number.isFinite(a.cost) && a.cost >= 0 ? a.cost : null;
        const vb = Number.isFinite(b.cost) && b.cost >= 0 ? b.cost : null;
        if (va === null && vb === null) return 0;
        if (va === null) return 1;
        if (vb === null) return -1;
        return key === 'cost-asc' ? va - vb : vb - va;
      }
      if (key === 'attack-desc') {
        const va =
          a.attack !== null && a.attack !== undefined && Number.isFinite(a.attack)
            ? a.attack
            : null;
        const vb =
          b.attack !== null && b.attack !== undefined && Number.isFinite(b.attack)
            ? b.attack
            : null;
        if (va === null && vb === null) return 0;
        if (va === null) return 1;
        if (vb === null) return -1;
        return vb - va;
      }
      if (key === 'rarity-asc' || key === 'rarity-desc') {
        const ra = rarityOrder.get(a.rarityId) ?? 0;
        const rb = rarityOrder.get(b.rarityId) ?? 0;
        return key === 'rarity-asc' ? ra - rb : rb - ra;
      }
      if (key === 'name') {
        return a.name.localeCompare(b.name, 'zh-CN');
      }
      return 0;
    };

    const q = searchQuery.trim().toLowerCase();
    const list = project.cards.filter((card) => {
      if (filterClassId !== 'all' && card.classId !== filterClassId) return false;
      if (filterRarityId !== 'all' && card.rarityId !== filterRarityId) return false;
      if (filterJob !== 'all') {
        const cardJob = (card.job ?? '').trim();
        if (filterJob === '__none__') {
          if (cardJob !== '') return false;
        } else if (cardJob !== filterJob) {
          return false;
        }
      }
      if (filterCosts.length > 0 && !filterCosts.includes(getCardCostKey(card))) {
        return false;
      }

      const allText =
        q || filterTags.length > 0
          ? getCardAllText(card, project.effectTemplates)
          : '';

      if (filterTags.length > 0) {
        const matchesTerm = (term: string) => {
          const normTerm = term.trim().toLowerCase();
          return (
            card.tags.some((tg) => tg.trim().toLowerCase() === normTerm) ||
            allText.includes(normTerm)
          );
        };
        const ok =
          tagFilterMode === 'AND'
            ? filterTags.every(matchesTerm)
            : filterTags.some(matchesTerm);
        if (!ok) return false;
      }

      if (q) {
        const inName = card.name.toLowerCase().includes(q);
        const inJob = (card.job ?? '').toLowerCase().includes(q);
        const inTags = card.tags.some((tg) => tg.toLowerCase().includes(q));
        if (!inName && !inJob && !allText.includes(q) && !inTags) return false;
      }
      return true;
    });

    if (sortBy === 'default' && secondarySortBy === 'none') {
      return list;
    }

    return [...list].sort((a, b) => {
      if (sortBy !== 'default') {
        const primary = compareByKey(a, b, sortBy);
        if (primary !== 0) return primary;
      }
      if (secondarySortBy !== 'none') {
        const secondary = compareByKey(a, b, secondarySortBy);
        if (secondary !== 0) return secondary;
      }
      return (cardOrderMap.get(a.id) ?? 0) - (cardOrderMap.get(b.id) ?? 0);
    });
  }, [
    project.cards,
    project.effectTemplates,
    searchQuery,
    filterClassId,
    filterRarityId,
    filterJob,
    filterCosts,
    filterTags,
    tagFilterMode,
    sortBy,
    secondarySortBy,
    rarityOrder,
    cardOrderMap,
  ]);

  const selectedCard = useMemo(
    () => project.cards.find((c) => c.id === selectedCardId) ?? null,
    [project.cards, selectedCardId]
  );

  const handleImportFile = async (file: File) => {
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const res = importProjectJson(parsed);
      setEditorOpen(false);
      showToast(
        t(
          `无损导入完成：新增 ${res.count} 张，更新 ${res.updatedCount} 张，跳过重复 ${res.skippedDuplicates} 张`,
          `Merged import: +${res.count} new, ${res.updatedCount} updated, ${res.skippedDuplicates} duplicates skipped`
        )
      );
    } catch {
      showToast(t('JSON 解析失败，请检查文件格式', 'Invalid JSON file'));
    }
  };

  const savedTime = lastSavedAt
    ? new Date(lastSavedAt).toLocaleTimeString('zh-CN', {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      })
    : '';

  const moduleCounts: Record<StudioModule, number> = {
    cards: project.cards.length,
    events: project.events.length,
    backpack: project.backpackItems.length,
    enemies: project.enemies.length,
    relics: project.relics.length,
  };

  return (
    <div
      data-theme={theme}
      className="h-full w-full relative overflow-hidden flex flex-col"
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault();
        const file = e.dataTransfer.files?.[0];
        if (file && file.name.toLowerCase().endsWith('.json')) {
          handleImportFile(file);
        }
      }}
    >
      <LiquidGlassSvgDefs />

      {/* Ambient Theme Orbs */}
      <div
        className="ambient-orb fixed -top-28 -left-24 w-96 h-96 rounded-full blur-3xl"
        style={{ background: 'var(--cf-orb-1)' }}
      />
      <div
        className="ambient-orb fixed -bottom-28 -right-24 w-[420px] h-[420px] rounded-full blur-3xl"
        style={{ background: 'var(--cf-orb-2)', animationDelay: '-8s' }}
      />

      {/* Top Floating Bar */}
      <header className="px-4 pt-3.5 pb-1.5 z-20 shrink-0 space-y-2.5">
        <GlassPanel
          sheen
          className="rounded-full px-4 py-2 flex items-center justify-between gap-2.5 flex-wrap"
        >
          {/* Left: Brand & Save Dot */}
          <div className="flex items-center gap-2.5 min-w-0">
            <div
              className="w-7 h-7 rounded-full text-white flex items-center justify-center shrink-0"
              style={{
                background:
                  'linear-gradient(135deg, var(--cf-accent-1), var(--cf-accent-2))',
                boxShadow: '0 0 16px rgba(var(--cf-accent-rgb), 0.5)',
              }}
            >
              <Sparkles className="w-3.5 h-3.5" />
            </div>
            <input
              value={project.projectName}
              onChange={(e) => setProjectName(e.target.value)}
              className="bg-transparent font-semibold text-sm outline-none border-b border-transparent focus:border-[var(--cf-accent-1)] w-28 sm:w-36 truncate"
              title={t('修改项目名称', 'Edit project name')}
            />
            <span
              className="hidden xl:inline-flex items-center gap-1.5 text-[11px] opacity-60"
              title={
                savedTime
                  ? t(`上次自动保存：${savedTime}`, `Last auto-saved: ${savedTime}`)
                  : t('实时自动保存', 'Real-time auto-save')
              }
            >
              <span
                className={`w-1.5 h-1.5 rounded-full ${
                  saveStatus === 'saving' || !hydrated
                    ? 'bg-amber-400 animate-pulse'
                    : 'bg-emerald-400'
                }`}
              />
              <span>
                {saveStatus === 'saving' || !hydrated
                  ? t('保存中', 'Saving')
                  : t(`已保存 ${savedTime}`, `Saved ${savedTime}`)}
              </span>
            </span>
          </div>

          {/* Center: 5-Module iOS Segmented Switcher */}
          <nav className="inline-flex items-center p-1 rounded-full bg-black/15 border border-[var(--cf-border)] gap-0.5">
            {MODULES.map((m) => {
              const Icon = m.icon;
              const active = activeModule === m.id;
              return (
                <button
                  key={m.id}
                  onClick={() => {
                    setActiveModule(m.id);
                    setEditorOpen(false);
                  }}
                  className={`relative px-2.5 sm:px-3 py-1 text-xs rounded-full inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                    active ? 'text-white font-semibold' : 'opacity-65 hover:opacity-100'
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="studio-module-pill"
                      transition={IOS_SPRING}
                      className="absolute inset-0 rounded-full liquid-btn-primary"
                    />
                  )}
                  <Icon className="w-3.5 h-3.5 relative z-10" />
                  <span className="relative z-10">{t(m.zh, m.en)}</span>
                  <span
                    className={`relative z-10 text-[10px] hidden md:inline ${
                      active ? 'opacity-85' : 'opacity-50'
                    }`}
                  >
                    {moduleCounts[m.id]}
                  </span>
                </button>
              );
            })}
          </nav>

          {/* Right: Import / Cloud Room / Settings / Export */}
          <div className="flex items-center gap-1.5 flex-wrap">
            <input
              ref={importInputRef}
              type="file"
              accept=".json,application/json"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) handleImportFile(file);
                e.target.value = '';
              }}
            />
            <GlassButton
              size="xs"
              onClick={() => importInputRef.current?.click()}
              title={t('导入 JSON 文件（支持拖拽至页面）', 'Import JSON (or drag & drop)')}
            >
              <Upload className="w-3.5 h-3.5" />
              {t('导入', 'Import')}
            </GlassButton>

            <GlassButton
              size="xs"
              variant={roomSession ? 'primary' : 'default'}
              onClick={() => setCloudOpen(true)}
              title={t('云端协作房间（通过房间码共享与同步）', 'Cloud Room Sync')}
            >
              {roomSession ? (
                <span
                  className={`w-1.5 h-1.5 rounded-full ${
                    cloudError
                      ? 'bg-rose-300'
                      : cloudSyncing
                        ? 'bg-amber-300 animate-pulse'
                        : 'bg-emerald-300 animate-pulse'
                  }`}
                />
              ) : (
                <Cloud className="w-3.5 h-3.5" />
              )}
              {roomSession
                ? t(
                    `${roomSession.code} · ${roomSession.onlineCount ?? 1}人`,
                    `${roomSession.code} · ${roomSession.onlineCount ?? 1}`
                  )
                : t('云端房间', 'Cloud Room')}
            </GlassButton>

            <GlassButton
              size="xs"
              onClick={() => {
                setConfigTab('general');
                setConfigOpen(true);
              }}
            >
              <Settings className="w-3.5 h-3.5" />
              {t('设置', 'Settings')}
            </GlassButton>

            <GlassButton
              size="xs"
              variant="primary"
              onClick={() => setExportOpen(true)}
            >
              <Download className="w-3.5 h-3.5" />
              {t('导出', 'Export')}
            </GlassButton>

            {/* Top-right Project Brand Name */}
            <span
              className="hidden sm:inline-flex items-center gap-1.5 pl-2 ml-0.5 border-l border-[var(--cf-border)] text-xs font-bold tracking-tight opacity-85 select-none"
              title="RogueForge Studio"
            >
              RogueForge Studio
            </span>
          </div>
        </GlassPanel>

        {/* Card Module Sub-bar (only when on Cards module) */}
        {activeModule === 'cards' && (
          <CardFilterBar
            allTerms={allTerms}
            totalCount={project.cards.length}
            filteredCount={filteredCards.length}
            onAddCard={() => {
              addCard();
              setEditorOpen(true);
            }}
          />
        )}
      </header>

      {/* Main Workspace Router */}
      <main className="flex-1 min-h-0 relative z-10 overflow-hidden">
        {activeModule === 'cards' && (
          <div
            className={`h-full flex overflow-hidden ${
              editorPlacement === 'left' ? 'flex-row-reverse' : ''
            }`}
          >
            <div className="flex-1 min-w-0 h-full">
              <CardGalleryGrid
                cards={filteredCards}
                totalCount={project.cards.length}
                selectedCardId={editorOpen ? selectedCardId : null}
                viewMode={viewMode}
                gridCols={gridCols}
                onSelectCard={(id) => {
                  selectCard(id);
                  setEditorOpen(true);
                }}
                onAddCard={() => {
                  addCard();
                  setEditorOpen(true);
                }}
                onResetFilters={() => useCardStore.getState().clearFilters()}
              />
            </div>

            <AnimatePresence>
              {editorOpen && selectedCard && editorPlacement !== 'modal' && (
                <motion.aside
                  initial={{
                    opacity: 0,
                    x: editorPlacement === 'left' ? -44 : 44,
                  }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{
                    opacity: 0,
                    x: editorPlacement === 'left' ? -44 : 44,
                  }}
                  transition={IOS_SHEET}
                  className={`w-full sm:w-[400px] lg:w-[420px] shrink-0 h-full pb-4 pt-2 ${
                    editorPlacement === 'left' ? 'pl-4' : 'pr-4'
                  }`}
                >
                  <CardEditorPanel
                    card={selectedCard}
                    onClose={() => setEditorOpen(false)}
                    onOpenConfig={(tabId) => {
                      if (tabId) setConfigTab(tabId);
                      setConfigOpen(true);
                    }}
                  />
                </motion.aside>
              )}
            </AnimatePresence>

            <AnimatePresence>
              {editorOpen && selectedCard && editorPlacement === 'modal' && (
                <motion.div
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  onClick={() => setEditorOpen(false)}
                  className="fixed inset-0 z-40 flex items-center justify-center p-4 bg-black/45 backdrop-blur-sm"
                >
                  <motion.div
                    initial={{ opacity: 0, scale: 0.94, y: 18 }}
                    animate={{ opacity: 1, scale: 1, y: 0 }}
                    exit={{ opacity: 0, scale: 0.95, y: 12 }}
                    transition={IOS_SHEET}
                    onClick={(e) => e.stopPropagation()}
                    className="w-full max-w-lg h-[86vh]"
                  >
                    <CardEditorPanel
                      card={selectedCard}
                      onClose={() => setEditorOpen(false)}
                      onOpenConfig={(tabId) => {
                        if (tabId) setConfigTab(tabId);
                        setConfigOpen(true);
                      }}
                    />
                  </motion.div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        )}

        {activeModule === 'events' && <EventsWorkspace />}
        {activeModule === 'backpack' && <BackpackWorkspace />}
        {activeModule === 'enemies' && <EnemiesWorkspace />}
        {activeModule === 'relics' && <RelicsWorkspace />}
      </main>

      <ConfigModal
        open={configOpen}
        initialTab={configTab}
        onClose={() => setConfigOpen(false)}
        onOpenWelcome={() => setGuideOpen(true)}
      />
      <ExportModal
        open={exportOpen}
        filteredCards={filteredCards}
        onClose={() => setExportOpen(false)}
      />
      <CloudRoomModal
        open={cloudOpen}
        session={roomSession}
        syncing={cloudSyncing}
        syncError={cloudError}
        onClose={() => setCloudOpen(false)}
        onCreateRoom={handleCreateRoom}
        onJoinRoom={handleJoinRoom}
        onPullNow={handlePullNow}
        onPushNow={handlePushNow}
        onToggleAutoSync={() => {
          if (!roomSession) return;
          persistSession({ ...roomSession, autoSync: !roomSession.autoSync });
        }}
        onLeaveRoom={() => {
          if (roomSession) leaveCloudRoomPresence(roomSession.code);
          persistSession(null);
          setCloudError(null);
          showToast(t('已断开云端房间连接', 'Disconnected from cloud room'));
        }}
      />
      <WelcomeGuideModal
        open={guideOpen}
        onEnterWorkspace={(dontShowAgain) => {
          if (dontShowAgain) {
            try {
              localStorage.setItem(GUIDE_SEEN_KEY, '1');
            } catch {
              // ignore
            }
          }
          setGuideOpen(false);
        }}
        onOpenImport={() => {
          setGuideOpen(false);
          importInputRef.current?.click();
        }}
        onOpenCloudRoom={() => {
          setGuideOpen(false);
          setCloudOpen(true);
        }}
      />

      <AnimatePresence>
        {toast && (
          <motion.div
            initial={{ opacity: 0, y: 20, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.95 }}
            transition={IOS_SPRING}
            className="fixed bottom-5 left-1/2 -translate-x-1/2 z-50 liquid-pill px-4 py-2 rounded-full text-xs font-medium shadow-2xl"
          >
            {toast}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
