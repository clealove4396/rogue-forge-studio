import React from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  LayoutGrid,
  List,
  Plus,
  RotateCcw,
  Search,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import {
  type CostFilterKey,
  type GridCols,
  type SecondarySortBy,
  type SortBy,
  useCardStore,
} from '../store/useCardStore';
import { rgbToCss } from '../types/card';
import { useI18n } from '../utils/i18n';
import { GlassButton, GlassPanel, IOS_SPRING } from './LiquidGlass';

export interface TermEntry {
  name: string;
  desc?: string;
}

interface CardFilterBarProps {
  allTerms: TermEntry[];
  totalCount: number;
  filteredCount: number;
  onAddCard: () => void;
}

const COL_OPTIONS: Array<{ value: GridCols; zh: string; en: string }> = [
  { value: 'auto', zh: '自动', en: 'Auto' },
  { value: 3, zh: '3列', en: '3C' },
  { value: 4, zh: '4列', en: '4C' },
  { value: 5, zh: '5列', en: '5C' },
  { value: 6, zh: '6列', en: '6C' },
];

const COST_CHIPS: Array<{ key: CostFilterKey; zh: string; en: string }> = [
  { key: '0', zh: '0', en: '0' },
  { key: '1', zh: '1', en: '1' },
  { key: '2', zh: '2', en: '2' },
  { key: '3', zh: '3', en: '3' },
  { key: '4', zh: '4', en: '4' },
  { key: '5+', zh: '5+', en: '5+' },
  { key: 'none', zh: '无费用', en: 'None' },
];

export const CardFilterBar: React.FC<CardFilterBarProps> = ({
  allTerms,
  totalCount,
  filteredCount,
  onAddCard,
}) => {
  const { t } = useI18n();
  const {
    project,
    searchQuery,
    filterClassId,
    filterRarityId,
    filterJob,
    filterCosts,
    filterTags,
    tagFilterMode,
    sortBy,
    secondarySortBy,
    filterPanelMode,
    viewMode,
    gridCols,
    setSearchQuery,
    setFilterClassId,
    setFilterRarityId,
    setFilterJob,
    toggleFilterCost,
    clearFilterCosts,
    toggleFilterTag,
    clearFilters,
    setTagFilterMode,
    setSortBy,
    setSecondarySortBy,
    setFilterPanelMode,
    setViewMode,
    setGridCols,
  } = useCardStore();

  const activeFilterCount =
    (searchQuery.trim() ? 1 : 0) +
    (filterClassId !== 'all' ? 1 : 0) +
    (filterRarityId !== 'all' ? 1 : 0) +
    (filterJob !== 'all' ? 1 : 0) +
    filterCosts.length +
    filterTags.length;

  const isPanel = filterPanelMode === 'panel';

  const sortOptions: Array<{ value: SortBy; label: string }> = [
    { value: 'default', label: t('默认顺序', 'Default Order') },
    { value: 'updated', label: t('最近编辑', 'Recently Edited') },
    { value: 'cost-asc', label: t('费用 ↑ 低到高', 'Cost ↑') },
    { value: 'cost-desc', label: t('费用 ↓ 高到低', 'Cost ↓') },
    { value: 'rarity-asc', label: t('品级 ↑ 低到高', 'Rarity ↑') },
    { value: 'rarity-desc', label: t('品级 ↓ 高到低', 'Rarity ↓') },
    { value: 'attack-desc', label: t('攻击 ↓ 高到低', 'Attack ↓') },
    { value: 'name', label: t('按名称', 'Name') },
  ];

  return (
    <div className="space-y-2 px-1">
      {/* Top Action & Mode Row */}
      <div className="flex items-center flex-wrap gap-2">
        <div className="relative w-44 sm:w-52">
          <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 opacity-45" />
          <input
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={t('搜索名称 / 效果 / 名词...', 'Search cards...')}
            className="liquid-input w-full pl-8 pr-7 py-1 text-xs rounded-full"
          />
          {searchQuery && (
            <button
              type="button"
              aria-label={t('清空搜索', 'Clear search')}
              onClick={() => setSearchQuery('')}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 opacity-55 hover:opacity-100 cursor-pointer"
            >
              <X className="w-3 h-3" />
            </button>
          )}
        </div>

        <GlassButton
          size="xs"
          variant={isPanel ? 'primary' : 'default'}
          onClick={() => setFilterPanelMode(isPanel ? 'compact' : 'panel')}
          title={t('切换精简栏 / 全展开矩阵过滤', 'Switch Compact / Matrix Filter')}
        >
          <SlidersHorizontal className="w-3 h-3" />
          {isPanel ? t('精简过滤', 'Compact') : t('展开矩阵过滤', 'Matrix Filter')}
          {activeFilterCount > 0 && (
            <span
              className={`px-1.5 py-0.2 rounded-full text-[10px] font-semibold ${
                isPanel
                  ? 'bg-white/25 text-white'
                  : 'bg-black/15 border border-[var(--cf-border)]'
              }`}
            >
              {activeFilterCount}
            </span>
          )}
        </GlassButton>

        {/* Compact Mode Inline Controls */}
        {!isPanel && (
          <>
            <select
              aria-label={t('按类型筛选', 'Filter by type')}
              value={filterClassId}
              onChange={(e) => setFilterClassId(e.target.value)}
              className="liquid-input text-xs px-2.5 py-1 rounded-full cursor-pointer"
            >
              <option value="all">{t('全部类型', 'All Types')}</option>
              {project.classes.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>

            <select
              aria-label={t('按品级筛选', 'Filter by rarity')}
              value={filterRarityId}
              onChange={(e) => setFilterRarityId(e.target.value)}
              className="liquid-input text-xs px-2.5 py-1 rounded-full cursor-pointer"
            >
              <option value="all">{t('全部品级', 'All Rarities')}</option>
              {project.rarities.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name}
                </option>
              ))}
            </select>

            <select
              aria-label={t('按职业筛选', 'Filter by job')}
              value={filterJob}
              onChange={(e) => setFilterJob(e.target.value)}
              className="liquid-input text-xs px-2.5 py-1 rounded-full cursor-pointer"
            >
              <option value="all">{t('全部职业', 'All Jobs')}</option>
              {(project.jobs ?? []).map((j) => (
                <option key={j} value={j}>
                  {j}
                </option>
              ))}
              <option value="__none__">{t('未填职业', 'No Job')}</option>
            </select>

            <select
              aria-label={t('按费用筛选', 'Filter by cost')}
              value={filterCosts.length === 1 ? filterCosts[0] : filterCosts.length > 1 ? '__multi__' : 'all'}
              onChange={(e) => {
                const v = e.target.value;
                if (v === 'all') {
                  clearFilterCosts();
                } else if (v !== '__multi__') {
                  clearFilterCosts();
                  toggleFilterCost(v as CostFilterKey);
                }
              }}
              className="liquid-input text-xs px-2.5 py-1 rounded-full cursor-pointer"
            >
              <option value="all">{t('全部费用', 'All Costs')}</option>
              {filterCosts.length > 1 && (
                <option value="__multi__">
                  {t(`已选 ${filterCosts.length} 项费用`, `${filterCosts.length} costs`)}
                </option>
              )}
              {COST_CHIPS.map((o) => (
                <option key={o.key} value={o.key}>
                  {o.key === 'none'
                    ? t('无费用', 'No Cost')
                    : t(`费用 ${o.zh}`, `Cost ${o.en}`)}
                </option>
              ))}
            </select>

            <select
              aria-label={t('排序方式', 'Sort cards')}
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as SortBy)}
              className="liquid-input text-xs px-2.5 py-1 rounded-full cursor-pointer"
            >
              {sortOptions.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>

            {allTerms.length > 0 && (
              <div className="flex items-center gap-1 flex-wrap">
                {allTerms.slice(0, 8).map((term) => {
                  const active = filterTags.includes(term.name);
                  return (
                    <button
                      key={term.name}
                      type="button"
                      onClick={() => toggleFilterTag(term.name)}
                      title={term.desc || term.name}
                      className={`px-2.5 py-0.5 text-[11px] rounded-full cursor-pointer transition-colors border ${
                        active
                          ? 'liquid-active-chip font-semibold border-transparent'
                          : 'bg-black/15 border-[var(--cf-border)] border-dashed opacity-75 hover:opacity-100'
                      }`}
                    >
                      {term.name}
                    </button>
                  );
                })}
                {allTerms.length > 8 && (
                  <button
                    type="button"
                    onClick={() => setFilterPanelMode('panel')}
                    className="px-2 py-0.5 text-[11px] rounded-full border border-[var(--cf-accent-1)]/45 text-[var(--cf-accent-1)] hover:bg-[var(--cf-accent-1)]/15 cursor-pointer"
                  >
                    +{allTerms.length - 8} {t('展开全部', 'All')}
                  </button>
                )}
              </div>
            )}
          </>
        )}

        {activeFilterCount > 0 && (
          <button
            type="button"
            onClick={clearFilters}
            className="inline-flex items-center gap-1 text-[11px] text-rose-500 font-medium hover:underline px-1.5 cursor-pointer"
          >
            <RotateCcw className="w-3 h-3" />
            {t('重置', 'Reset')}
          </button>
        )}

        <span className="text-[11px] opacity-55 hidden sm:inline">
          {filteredCount === totalCount
            ? t(`共 ${totalCount} 张`, `${totalCount} cards`)
            : t(`筛选 ${filteredCount} / ${totalCount} 张`, `${filteredCount} / ${totalCount}`)}
        </span>

        {/* Right Controls */}
        <div className="ml-auto flex items-center gap-2">
          {viewMode === 'grid' && (
            <div className="hidden md:inline-flex items-center p-0.5 rounded-full bg-black/15 border border-[var(--cf-border)] text-[11px]">
              {COL_OPTIONS.map((opt) => {
                const active = gridCols === opt.value;
                return (
                  <button
                    key={String(opt.value)}
                    type="button"
                    onClick={() => setGridCols(opt.value)}
                    className={`px-2 py-0.5 rounded-full cursor-pointer transition-colors ${
                      active
                        ? 'liquid-active-chip font-medium'
                        : 'opacity-65 hover:opacity-100'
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
              type="button"
              onClick={() => setViewMode('grid')}
              title={t('卡面网格视图', 'Card Grid View')}
              className={`p-1.5 rounded-full cursor-pointer transition-colors ${
                viewMode === 'grid'
                  ? 'liquid-active-chip'
                  : 'opacity-60 hover:opacity-100'
              }`}
            >
              <LayoutGrid className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setViewMode('list')}
              title={t('紧凑列表视图', 'Compact List View')}
              className={`p-1.5 rounded-full cursor-pointer transition-colors ${
                viewMode === 'list'
                  ? 'liquid-active-chip'
                  : 'opacity-60 hover:opacity-100'
              }`}
            >
              <List className="w-3.5 h-3.5" />
            </button>
          </div>

          <GlassButton size="xs" variant="primary" onClick={onAddCard}>
            <Plus className="w-3.5 h-3.5" />
            {t('新建卡牌', 'New Card')}
          </GlassButton>
        </div>
      </div>

      {/* Multi-Row Matrix Filter Panel */}
      <AnimatePresence initial={false}>
        {isPanel && (
          <motion.div
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={IOS_SPRING}
          >
            <GlassPanel
              sheen={false}
              className="rounded-2xl px-3.5 py-2.5 space-y-2 text-xs"
            >
              {/* Row 1: Type / Class */}
              <div className="flex items-start gap-2.5">
                <span className="w-14 shrink-0 pt-0.5 text-[11px] opacity-60 font-medium">
                  {t('类型', 'Type')}
                </span>
                <div className="flex items-center flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => setFilterClassId('all')}
                    className={`px-2.5 py-0.5 rounded-full text-[11px] cursor-pointer transition-colors border ${
                      filterClassId === 'all'
                        ? 'liquid-active-chip font-semibold border-transparent'
                        : 'bg-black/15 border-[var(--cf-border)] opacity-75 hover:opacity-100'
                    }`}
                  >
                    {t('全部', 'All')}
                  </button>
                  {project.classes.map((c) => {
                    const active = filterClassId === c.id;
                    return (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => setFilterClassId(active ? 'all' : c.id)}
                        className={`px-2.5 py-0.5 rounded-full text-[11px] cursor-pointer transition-colors border inline-flex items-center gap-1.5 ${
                          active
                            ? 'liquid-active-chip font-semibold border-transparent'
                            : 'bg-black/15 border-[var(--cf-border)] opacity-75 hover:opacity-100'
                        }`}
                      >
                        <span
                          className="w-1.5 h-1.5 rounded-full"
                          style={{ backgroundColor: c.color }}
                        />
                        {c.name}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Row 2: Rarity */}
              <div className="flex items-start gap-2.5">
                <span className="w-14 shrink-0 pt-0.5 text-[11px] opacity-60 font-medium">
                  {t('品级', 'Rarity')}
                </span>
                <div className="flex items-center flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => setFilterRarityId('all')}
                    className={`px-2.5 py-0.5 rounded-full text-[11px] cursor-pointer transition-colors border ${
                      filterRarityId === 'all'
                        ? 'liquid-active-chip font-semibold border-transparent'
                        : 'bg-black/15 border-[var(--cf-border)] opacity-75 hover:opacity-100'
                    }`}
                  >
                    {t('全部', 'All')}
                  </button>
                  {project.rarities.map((r) => {
                    const active = filterRarityId === r.id;
                    return (
                      <button
                        key={r.id}
                        type="button"
                        onClick={() => setFilterRarityId(active ? 'all' : r.id)}
                        className={`px-2.5 py-0.5 rounded-full text-[11px] cursor-pointer transition-colors border inline-flex items-center gap-1.5 ${
                          active
                            ? 'liquid-active-chip font-semibold border-transparent'
                            : 'bg-black/15 border-[var(--cf-border)] opacity-75 hover:opacity-100'
                        }`}
                      >
                        <span
                          className="w-2 h-2 rounded-full"
                          style={{ backgroundColor: rgbToCss(r.rgb) }}
                        />
                        {r.name}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Row 3: Job */}
              <div className="flex items-start gap-2.5">
                <span className="w-14 shrink-0 pt-0.5 text-[11px] opacity-60 font-medium">
                  {t('职业', 'Job')}
                </span>
                <div className="flex items-center flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => setFilterJob('all')}
                    className={`px-2.5 py-0.5 rounded-full text-[11px] cursor-pointer transition-colors border ${
                      filterJob === 'all'
                        ? 'liquid-active-chip font-semibold border-transparent'
                        : 'bg-black/15 border-[var(--cf-border)] opacity-75 hover:opacity-100'
                    }`}
                  >
                    {t('全部', 'All')}
                  </button>
                  {(project.jobs ?? []).map((j) => {
                    const active = filterJob === j;
                    return (
                      <button
                        key={j}
                        type="button"
                        onClick={() => setFilterJob(active ? 'all' : j)}
                        className={`px-2.5 py-0.5 rounded-full text-[11px] cursor-pointer transition-colors border ${
                          active
                            ? 'liquid-active-chip font-semibold border-transparent'
                            : 'bg-black/15 border-[var(--cf-border)] opacity-75 hover:opacity-100'
                        }`}
                      >
                        {j}
                      </button>
                    );
                  })}
                  <button
                    type="button"
                    onClick={() =>
                      setFilterJob(filterJob === '__none__' ? 'all' : '__none__')
                    }
                    className={`px-2.5 py-0.5 rounded-full text-[11px] cursor-pointer transition-colors border ${
                      filterJob === '__none__'
                        ? 'liquid-active-chip font-semibold border-transparent'
                        : 'bg-black/15 border-[var(--cf-border)] border-dashed opacity-65 hover:opacity-100'
                    }`}
                  >
                    {t('无职业', 'None')}
                  </button>
                </div>
              </div>

              {/* Row 3: Cost Multi-Select + Primary/Secondary Sort */}
              <div className="flex items-center flex-wrap gap-x-6 gap-y-2">
                <div className="flex items-center gap-2.5 flex-wrap">
                  <span className="w-14 shrink-0 text-[11px] opacity-60 font-medium">
                    {t('费用', 'Cost')}
                  </span>
                  <div className="flex items-center flex-wrap gap-1.5">
                    <button
                      type="button"
                      onClick={clearFilterCosts}
                      className={`px-2.5 py-0.5 rounded-full text-[11px] cursor-pointer transition-colors border ${
                        filterCosts.length === 0
                          ? 'liquid-active-chip font-semibold border-transparent'
                          : 'bg-black/15 border-[var(--cf-border)] opacity-75 hover:opacity-100'
                      }`}
                    >
                      {t('全部', 'All')}
                    </button>
                    {COST_CHIPS.map((opt) => {
                      const active = filterCosts.includes(opt.key);
                      return (
                        <button
                          key={opt.key}
                          type="button"
                          onClick={() => toggleFilterCost(opt.key)}
                          className={`px-2.5 py-0.5 rounded-full text-[11px] cursor-pointer transition-colors border ${
                            active
                              ? 'liquid-active-chip font-semibold border-transparent'
                              : 'bg-black/15 border-[var(--cf-border)] opacity-75 hover:opacity-100'
                          }`}
                        >
                          {t(opt.zh, opt.en)}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-[11px] opacity-60 font-medium">
                    {t('排序', 'Sort')}
                  </span>
                  <select
                    aria-label={t('主排序方式', 'Primary sort')}
                    value={sortBy}
                    onChange={(e) => setSortBy(e.target.value as SortBy)}
                    className="liquid-input text-[11px] px-2.5 py-0.5 rounded-full cursor-pointer"
                  >
                    {sortOptions.map((o) => (
                      <option key={o.value} value={o.value}>
                        {o.label}
                      </option>
                    ))}
                  </select>
                  <span className="text-[11px] opacity-60">
                    {t('其次', 'Then')}
                  </span>
                  <select
                    aria-label={t('次要排序方式', 'Secondary sort')}
                    value={secondarySortBy}
                    onChange={(e) =>
                      setSecondarySortBy(e.target.value as SecondarySortBy)
                    }
                    className="liquid-input text-[11px] px-2.5 py-0.5 rounded-full cursor-pointer"
                  >
                    <option value="none">{t('不追加', 'None')}</option>
                    {sortOptions
                      .filter((o) => o.value !== sortBy && o.value !== 'default')
                      .map((o) => (
                        <option key={o.value} value={o.value}>
                          {o.label}
                        </option>
                      ))}
                  </select>
                </div>
              </div>

              {/* Row 4: ALL Keywords & Tags (Zero Truncation!) */}
              {allTerms.length > 0 && (
                <div className="flex items-start gap-2.5 pt-1 border-t border-[var(--cf-border)]">
                  <div className="w-14 shrink-0 pt-0.5 space-y-1">
                    <div className="text-[11px] opacity-60 font-medium">
                      {t('专有名词', 'Terms')}
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        setTagFilterMode(tagFilterMode === 'AND' ? 'OR' : 'AND')
                      }
                      title={t(
                        'AND：必须同时包含所选全部名词；OR：包含任一即可',
                        'Toggle AND / OR matching'
                      )}
                      className="text-[10px] px-1.5 py-0.2 rounded-md border border-[var(--cf-border)] bg-black/15 opacity-75 hover:opacity-100 cursor-pointer font-mono"
                    >
                      {tagFilterMode}
                    </button>
                  </div>
                  <div className="flex items-center flex-wrap gap-1.5 max-h-28 overflow-y-auto pr-1">
                    {allTerms.map((term) => {
                      const active = filterTags.includes(term.name);
                      return (
                        <button
                          key={term.name}
                          type="button"
                          onClick={() => toggleFilterTag(term.name)}
                          title={term.desc || term.name}
                          className={`px-2.5 py-0.5 rounded-full text-[11px] cursor-pointer transition-colors border ${
                            active
                              ? 'liquid-active-chip font-semibold border-transparent'
                              : 'bg-black/15 border-[var(--cf-border)] border-dashed opacity-75 hover:opacity-100'
                          }`}
                        >
                          {term.name}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </GlassPanel>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
