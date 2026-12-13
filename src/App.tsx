import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Backpack,
  Cloud,
  Compass,
  Download,
  Gem,
  Layers,
  LayoutGrid,
  List,
  Plus,
  Search,
  Settings,
  Skull,
  Sparkles,
  Upload,
  X,
} from 'lucide-react';
import {
  type GridCols,
  type SortBy,
  useCardStore,
} from './store/useCardStore';
import { renderCardDescription, StudioModule } from './types/card';
import { useI18n } from './utils/i18n';
import {
  GlassButton,
  GlassPanel,
  IOS_SHEET,
  IOS_SPRING,
  LiquidGlassSvgDefs,
} from './components/LiquidGlass';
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

const COL_OPTIONS: Array<{ value: GridCols; zh: string; en: string }> = [
  { value: 'auto', zh: '自动', en: 'Auto' },
  { value: 3, zh: '3列', en: '3C' },
  { value: 4, zh: '4列', en: '4C' },
  { value: 5, zh: '5列', en: '5C' },
  { value: 6, zh: '6列', en: '6C' },
];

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
    filterTags,
    tagFilterMode,
    sortBy,
    hydrate,
    setActiveModule,
    setViewMode,
    setGridCols,
    setProjectName,
    importProjectJson,
    selectCard,
    addCard,
    setSearchQuery,
    setFilterClassId,
    setFilterRarityId,
    toggleFilterTag,
    clearFilters,
    setSortBy,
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
        showToast(`云端房间 ${meta.code} 已创建`);
      } catch (err) {
        setCloudError(err instanceof Error ? err.message : '创建房间失败');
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
        importProjectJson(full.project);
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
        showToast(`已加入房间 ${full.code}（v${full.version}）`);
      } catch (err) {
        setCloudError(err instanceof Error ? err.message : '加入房间失败');
      } finally {
        setCloudSyncing(false);
      }
    },
    [importProjectJson, persistSession, showToast]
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
      importProjectJson(full.project);
      lastSyncedUpdatedAtRef.current = useCardStore.getState().project.updatedAt;
      persistSession({
        ...roomSession,
        version: full.version,
        updatedAt: full.updatedAt,
        onlineCount: full.onlineCount ?? roomSession.onlineCount ?? 1,
      });
      showToast(`已拉取云端最新版本 (v${full.version})`);
    } catch (err) {
      setCloudError(err instanceof Error ? err.message : '拉取失败');
    } finally {
      setCloudSyncing(false);
    }
  }, [importProjectJson, persistSession, roomSession, showToast]);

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
        lastSyncedUpdatedAtRef.current = currentProject.updatedAt;
        persistSession({
          ...roomSession,
          version: meta.version,
          updatedAt: meta.updatedAt,
          onlineCount: meta.onlineCount ?? roomSession.onlineCount ?? 1,
        });
        showToast(`已推送到云端 (v${meta.version})`);
      } catch (err) {
        setCloudError(err instanceof Error ? err.message : '推送失败');
      } finally {
        setCloudSyncing(false);
      }
    },
    [persistSession, roomSession, showToast]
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
        lastSyncedUpdatedAtRef.current = latestProject.updatedAt;
        setCloudError(null);
        persistSession({
          ...roomSession,
          version: meta.version,
          updatedAt: meta.updatedAt,
          onlineCount: meta.onlineCount ?? roomSession.onlineCount ?? 1,
        });
      } catch (err) {
        setCloudError(err instanceof Error ? err.message : '自动同步冲突');
      } finally {
        setCloudSyncing(false);
      }
    }, 1500);

    return () => clearTimeout(timer);
  }, [hydrated, project.updatedAt, roomSession, persistSession]);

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
          importProjectJson(full.project);
          lastSyncedUpdatedAtRef.current = useCardStore.getState().project.updatedAt;
          persistSession({
            ...roomSession,
            version: full.version,
            updatedAt: full.updatedAt,
            onlineCount: full.onlineCount ?? meta.onlineCount ?? 1,
          });
          setCloudError(null);
          showToast(`已同步协作者更新 (v${full.version})`);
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
  }, [hydrated, roomSession, importProjectJson, persistSession, showToast]);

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

  const allTags = useMemo(() => {
    const set = new Set<string>();
    for (const c of project.cards) {
      for (const t of c.tags) set.add(t);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'zh-CN'));
  }, [project.cards]);

  const rarityOrder = useMemo(
    () => new Map(project.rarities.map((r, i) => [r.id, i])),
    [project.rarities]
  );

  const filteredCards = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = project.cards.filter((card) => {
      if (filterClassId !== 'all' && card.classId !== filterClassId) return false;
      if (filterRarityId !== 'all' && card.rarityId !== filterRarityId) return false;
      if (filterTags.length > 0) {
        const matchTags =
          tagFilterMode === 'AND'
            ? filterTags.every((t) => card.tags.includes(t))
            : filterTags.some((t) => card.tags.includes(t));
        if (!matchTags) return false;
      }
      if (q) {
        const desc = renderCardDescription(card, project.effectTemplates).toLowerCase();
        const inName = card.name.toLowerCase().includes(q);
        const inTags = card.tags.some((t) => t.toLowerCase().includes(q));
        if (!inName && !desc.includes(q) && !inTags) return false;
      }
      return true;
    });

    return [...list].sort((a, b) => {
      if (sortBy === 'cost-asc') return a.cost - b.cost;
      if (sortBy === 'cost-desc') return b.cost - a.cost;
      if (sortBy === 'attack-desc') return (b.attack ?? -1) - (a.attack ?? -1);
      if (sortBy === 'rarity') {
        return (rarityOrder.get(b.rarityId) ?? 0) - (rarityOrder.get(a.rarityId) ?? 0);
      }
      if (sortBy === 'name') return a.name.localeCompare(b.name, 'zh-CN');
      return b.updatedAt - a.updatedAt;
    });
  }, [
    project.cards,
    project.effectTemplates,
    searchQuery,
    filterClassId,
    filterRarityId,
    filterTags,
    tagFilterMode,
    sortBy,
    rarityOrder,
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
      showToast(`已导入 ${res.count} 张卡牌及项目数据`);
    } catch {
      showToast('JSON 解析失败，请检查文件格式');
    }
  };

  const hasFilters =
    searchQuery.trim() !== '' ||
    filterClassId !== 'all' ||
    filterRarityId !== 'all' ||
    filterTags.length > 0;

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
              title="修改项目名称"
            />
            <span
              className="hidden xl:inline-flex items-center gap-1.5 text-[11px] opacity-60"
              title={savedTime ? `上次自动保存：${savedTime}` : '实时自动保存'}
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
          <div className="flex items-center flex-wrap gap-2 px-1">
            <div className="relative w-40 sm:w-48">
              <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 opacity-45" />
              <input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="搜索卡牌..."
                className="liquid-input w-full pl-8 pr-7 py-1 text-xs rounded-full"
              />
              {searchQuery && (
                <button
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 opacity-55 hover:opacity-100 cursor-pointer"
                >
                  <X className="w-3 h-3" />
                </button>
              )}
            </div>

            <select
              value={filterClassId}
              onChange={(e) => setFilterClassId(e.target.value)}
              className="liquid-input text-xs px-2.5 py-1 rounded-full cursor-pointer"
            >
              <option value="all">全部职业</option>
              {project.classes.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>

            <select
              value={filterRarityId}
              onChange={(e) => setFilterRarityId(e.target.value)}
              className="liquid-input text-xs px-2.5 py-1 rounded-full cursor-pointer"
            >
              <option value="all">全部品质</option>
              {project.rarities.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name}
                </option>
              ))}
            </select>

            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as SortBy)}
              className="liquid-input text-xs px-2.5 py-1 rounded-full cursor-pointer"
            >
              <option value="updated">最近编辑</option>
              <option value="cost-asc">费用升序</option>
              <option value="cost-desc">费用降序</option>
              <option value="attack-desc">攻击降序</option>
              <option value="rarity">按品质</option>
              <option value="name">按名称</option>
            </select>

            {allTags.length > 0 && (
              <div className="flex items-center gap-1 flex-wrap">
                {allTags.slice(0, 8).map((tag) => {
                  const active = filterTags.includes(tag);
                  return (
                    <button
                      key={tag}
                      onClick={() => toggleFilterTag(tag)}
                      className={`px-2.5 py-0.5 text-[11px] rounded-full cursor-pointer transition-colors ${
                        active
                          ? 'liquid-active-chip shadow-sm'
                          : 'bg-white/[0.06] opacity-70 hover:opacity-100'
                      }`}
                    >
                      #{tag}
                    </button>
                  );
                })}
                {hasFilters && (
                  <button
                    onClick={clearFilters}
                    className="text-[11px] text-rose-400 hover:underline px-1.5 cursor-pointer"
                  >
                    重置
                  </button>
                )}
              </div>
            )}

            <div className="ml-auto flex items-center gap-2">
              {viewMode === 'grid' && (
                <div className="hidden md:inline-flex items-center p-0.5 rounded-full bg-black/15 border border-[var(--cf-border)] text-[11px]">
                  {COL_OPTIONS.map((opt) => {
                    const active = gridCols === opt.value;
                    return (
                      <button
                        key={String(opt.value)}
                        onClick={() => setGridCols(opt.value)}
                        className={`px-2 py-0.5 rounded-full cursor-pointer transition-colors ${
                          active ? 'liquid-active-chip font-medium' : 'opacity-65 hover:opacity-100'
                        }`}
                      >
                        {t(opt.zh, opt.en)}
                      </button>
                    );
                  })}
                </div>
              )}

              <div className="inline-flex items-center p-0.5 rounded-full bg-black/15 border border-[var(--cf-border)]">
                <button
                  onClick={() => setViewMode('grid')}
                  title="卡面网格视图"
                  className={`p-1.5 rounded-full cursor-pointer transition-colors ${
                    viewMode === 'grid'
                      ? 'liquid-active-chip'
                      : 'opacity-60 hover:opacity-100'
                  }`}
                >
                  <LayoutGrid className="w-3.5 h-3.5" />
                </button>
                <button
                  onClick={() => setViewMode('list')}
                  title="紧凑列表视图"
                  className={`p-1.5 rounded-full cursor-pointer transition-colors ${
                    viewMode === 'list'
                      ? 'liquid-active-chip'
                      : 'opacity-60 hover:opacity-100'
                  }`}
                >
                  <List className="w-3.5 h-3.5" />
                </button>
              </div>

              <GlassButton
                size="xs"
                variant="primary"
                onClick={() => {
                  addCard();
                  setEditorOpen(true);
                }}
              >
                <Plus className="w-3.5 h-3.5" />
                {t('新建卡牌', 'New Card')}
              </GlassButton>
            </div>
          </div>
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
