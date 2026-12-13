import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Backpack,
  Compass,
  Download,
  Gem,
  Layers,
  LayoutGrid,
  List,
  Plus,
  Search,
  Skull,
  SlidersHorizontal,
  Sparkles,
  Upload,
  X,
} from 'lucide-react';
import {
  type GridCols,
  type SortBy,
  type ThemeId,
  useCardStore,
} from './store/useCardStore';
import { renderCardDescription, StudioModule } from './types/card';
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

const THEMES: Array<{ id: ThemeId; name: string; swatch: string }> = [
  { id: 'vscode', name: 'VS Code 深色', swatch: '#007acc' },
  { id: 'purewhite', name: '极简纯白', swatch: '#ffffff' },
  { id: 'rose', name: '樱粉暗夜', swatch: '#f472b6' },
  { id: 'aurora', name: '星海极光', swatch: '#38bdf8' },
  { id: 'violet', name: '暮紫霓虹', swatch: '#c084fc' },
  { id: 'amber', name: '琥珀曜金', swatch: '#fbbf24' },
  { id: 'frost', name: '流光冰白', swatch: '#e2e8f0' },
];

const COL_OPTIONS: Array<{ value: GridCols; label: string }> = [
  { value: 'auto', label: '自动' },
  { value: 3, label: '3列' },
  { value: 4, label: '4列' },
  { value: 5, label: '5列' },
  { value: 6, label: '6列' },
];

const MODULES: Array<{
  id: StudioModule;
  label: string;
  icon: React.FC<{ className?: string }>;
}> = [
  { id: 'cards', label: '卡牌', icon: Layers },
  { id: 'events', label: '事件', icon: Compass },
  { id: 'backpack', label: '背包', icon: Backpack },
  { id: 'enemies', label: '敌人', icon: Skull },
  { id: 'relics', label: '遗物', icon: Gem },
];

export default function App() {
  const {
    project,
    hydrated,
    saveStatus,
    lastSavedAt,
    activeModule,
    selectedCardId,
    theme,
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
    setTheme,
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
  const [configTab, setConfigTab] = useState<ConfigTab>('rarities');
  const [exportOpen, setExportOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const importInputRef = useRef<HTMLInputElement | null>(null);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => {
      setToast((cur) => (cur === msg ? null : cur));
    }, 3000);
  };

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
                {saveStatus === 'saving' || !hydrated ? '保存中' : `已保存 ${savedTime}`}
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
                  <span className="relative z-10">{m.label}</span>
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

          {/* Right: Themes + Import/Config/Export */}
          <div className="flex items-center gap-1.5 flex-wrap">
            <div
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-black/15 border border-[var(--cf-border)]"
              title="切换界面主题"
            >
              {THEMES.map((t) => {
                const active = theme === t.id;
                return (
                  <button
                    key={t.id}
                    onClick={() => setTheme(t.id)}
                    title={t.name}
                    className={`w-3.5 h-3.5 rounded-full cursor-pointer transition-transform ${
                      active
                        ? 'scale-125 ring-2 ring-white/80'
                        : 'opacity-65 hover:opacity-100 hover:scale-110'
                    }`}
                    style={{ backgroundColor: t.swatch }}
                  />
                );
              })}
            </div>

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
              title="导入 JSON 文件（支持拖拽至页面）"
            >
              <Upload className="w-3.5 h-3.5" />
              导入
            </GlassButton>

            <GlassButton
              size="xs"
              onClick={() => {
                setConfigTab('rarities');
                setConfigOpen(true);
              }}
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              规则库
            </GlassButton>

            <GlassButton
              size="xs"
              variant="primary"
              onClick={() => setExportOpen(true)}
            >
              <Download className="w-3.5 h-3.5" />
              导出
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
                        {opt.label}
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
                新建卡牌
              </GlassButton>
            </div>
          </div>
        )}
      </header>

      {/* Main Workspace Router */}
      <main className="flex-1 min-h-0 relative z-10 overflow-hidden">
        {activeModule === 'cards' && (
          <div className="h-full flex overflow-hidden">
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
              {editorOpen && selectedCard && (
                <motion.aside
                  initial={{ opacity: 0, x: 44 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: 44 }}
                  transition={IOS_SHEET}
                  className="w-full sm:w-[400px] lg:w-[420px] shrink-0 h-full pr-4 pb-4 pt-2"
                >
                  <CardEditorPanel
                    card={selectedCard}
                    onClose={() => setEditorOpen(false)}
                    onOpenConfig={(t) => {
                      if (t) setConfigTab(t);
                      setConfigOpen(true);
                    }}
                  />
                </motion.aside>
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
      />
      <ExportModal
        open={exportOpen}
        filteredCards={filteredCards}
        onClose={() => setExportOpen(false)}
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
