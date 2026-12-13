import React, { useMemo } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Plus, RotateCcw } from 'lucide-react';
import { type GridCols, type ViewMode, useCardStore } from '../store/useCardStore';
import {
  CardItem,
  getCardDisplayArt,
  renderCardDescription,
  rgbaToCss,
  rgbToCss,
} from '../types/card';
import { useI18n } from '../utils/i18n';
import { GlassButton, IOS_SPRING } from './LiquidGlass';
import { SvgCardCanvas } from './SvgCardCanvas';

interface CardGalleryGridProps {
  cards: CardItem[];
  totalCount: number;
  selectedCardId: string | null;
  viewMode: ViewMode;
  gridCols: GridCols;
  onSelectCard: (id: string) => void;
  onAddCard: () => void;
  onResetFilters: () => void;
}

const GRID_CLASS_MAP: Record<GridCols, string> = {
  auto: 'grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5 2xl:grid-cols-6',
  3: 'grid-cols-2 sm:grid-cols-3',
  4: 'grid-cols-2 sm:grid-cols-3 md:grid-cols-4',
  5: 'grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5',
  6: 'grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6',
};

export const CardGalleryGrid: React.FC<CardGalleryGridProps> = ({
  cards,
  totalCount,
  selectedCardId,
  viewMode,
  gridCols,
  onSelectCard,
  onAddCard,
  onResetFilters,
}) => {
  const { t } = useI18n();
  const { project, setActiveVariant } = useCardStore();

  const classMap = useMemo(
    () => new Map(project.classes.map((c) => [c.id, c])),
    [project.classes]
  );
  const rarityMap = useMemo(
    () => new Map(project.rarities.map((r) => [r.id, r])),
    [project.rarities]
  );

  if (cards.length === 0 && totalCount > 0) {
    return (
      <div className="h-full flex flex-col items-center justify-center p-8 text-center space-y-3">
        <div className="text-sm font-medium opacity-75">
          {t('没有符合当前筛选条件的卡牌', 'No cards match the active filters')}
        </div>
        <GlassButton size="xs" variant="primary" onClick={onResetFilters}>
          <RotateCcw className="w-3.5 h-3.5" />
          {t('重置筛选条件', 'Reset Filters')}
        </GlassButton>
      </div>
    );
  }

  if (viewMode === 'list') {
    return (
      <div className="h-full overflow-y-auto px-4 pb-8 pt-2">
        <div className="max-w-5xl mx-auto space-y-2">
          <AnimatePresence mode="popLayout">
            {cards.map((card) => {
              const cls = classMap.get(card.classId);
              const rar = rarityMap.get(card.rarityId);
              const rarRgb = rar?.rgb ?? { r: 148, g: 163, b: 184 };
              const art = getCardDisplayArt(card);
              const desc = renderCardDescription(card, project.effectTemplates);
              const isSelected = card.id === selectedCardId;
              const variants = card.variants ?? [];
              const activeVarIdx = Math.max(
                0,
                Math.min(card.activeVariantIndex ?? 0, Math.max(0, variants.length - 1))
              );
              const costLabel =
                Number.isFinite(card.cost) && card.cost >= 0 ? String(card.cost) : '—';

              return (
                <motion.div
                  key={card.id}
                  layout
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.96 }}
                  transition={IOS_SPRING}
                  className={`w-full liquid-glass rounded-2xl px-3.5 py-2.5 flex items-center gap-3 transition-all ${
                    isSelected ? 'ring-2 ring-[var(--cf-accent-1)]' : 'hover:brightness-105'
                  }`}
                >
                  {/* Primary clickable card info button (separate from variant buttons for clean a11y) */}
                  <button
                    type="button"
                    onClick={() => onSelectCard(card.id)}
                    className="flex-1 min-w-0 text-left flex items-center gap-3.5 cursor-pointer outline-none"
                  >
                    <div
                      className="w-12 h-9 rounded-xl shrink-0 overflow-hidden flex items-center justify-center border"
                      style={{
                        borderColor: rgbaToCss(rarRgb, 0.55),
                        backgroundColor: rgbaToCss(rarRgb, 0.14),
                      }}
                    >
                      {art ? (
                        <img
                          src={art}
                          alt={card.name}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <span
                          className="w-3 h-3 rounded-full"
                          style={{ backgroundColor: rgbToCss(rarRgb) }}
                        />
                      )}
                    </div>

                    <div className="w-36 sm:w-44 shrink-0 min-w-0">
                      <div className="text-xs font-semibold truncate">
                        {card.name || t('未命名卡牌', 'Untitled Card')}
                      </div>
                      <div className="mt-0.5 flex items-center gap-1.5 text-[11px] opacity-80">
                        <span>{cls?.name ?? '-'}</span>
                        {card.job && card.job.trim() && (
                          <span className="px-1.5 py-0.2 rounded-full text-[10px] bg-black/15 border border-[var(--cf-border)]">
                            {card.job.trim()}
                          </span>
                        )}
                        <span
                          className="inline-flex items-center gap-1 px-1.5 py-0.2 rounded-full text-[10px] font-medium bg-slate-900 text-white"
                        >
                          <span
                            className="w-2 h-2 rounded-full"
                            style={{ backgroundColor: rgbToCss(rarRgb) }}
                          />
                          {rar?.name ?? '-'}
                        </span>
                      </div>
                    </div>

                    <div className="hidden sm:flex items-center gap-1.5 shrink-0 text-[11px] font-semibold">
                      <span className="px-2 py-0.5 rounded-full bg-black/15 border border-[var(--cf-border)]">
                        {t('费', 'Cost')} {costLabel}
                      </span>
                      {card.attack !== null && (
                        <span className="px-2 py-0.5 rounded-full bg-rose-500/20 text-rose-300">
                          {t('攻', 'ATK')} {card.attack}
                        </span>
                      )}
                      {card.block !== null && (
                        <span className="px-2 py-0.5 rounded-full bg-sky-500/20 text-sky-300">
                          {t('盾', 'BLK')} {card.block}
                        </span>
                      )}
                      {card.heal !== null && (
                        <span className="px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300">
                          {t('疗', 'HEAL')} {card.heal}
                        </span>
                      )}
                    </div>

                    <div className="flex-1 min-w-0 text-xs opacity-70 truncate">
                      {desc || t('暂无效果描述', 'No description')}
                    </div>
                  </button>

                  {/* Inline Form / Variant Switch Pills */}
                  {variants.length > 1 && (
                    <div className="flex items-center gap-1 shrink-0">
                      {variants.map((v, vIdx) => {
                        const vActive = vIdx === activeVarIdx;
                        return (
                          <button
                            key={`${card.id}-lv-${vIdx}`}
                            type="button"
                            onClick={() => setActiveVariant(card.id, vIdx)}
                            className={`px-2 py-0.5 text-[10.5px] rounded-full cursor-pointer transition-colors border ${
                              vActive
                                ? 'liquid-active-chip font-semibold border-transparent'
                                : 'bg-black/15 border-[var(--cf-border)] opacity-75 hover:opacity-100'
                            }`}
                          >
                            {v.label || t(`形态${vIdx + 1}`, `Form ${vIdx + 1}`)}
                          </button>
                        );
                      })}
                    </div>
                  )}

                  {card.tags.length > 0 && (
                    <div className="hidden xl:flex items-center gap-1 shrink-0">
                      {card.tags.slice(0, 3).map((tag) => (
                        <span
                          key={tag}
                          className="text-[10px] px-2 py-0.5 rounded-full bg-black/15 border border-[var(--cf-border)] opacity-75"
                        >
                          #{tag}
                        </span>
                      ))}
                    </div>
                  )}
                </motion.div>
              );
            })}
          </AnimatePresence>

          <button
            type="button"
            onClick={onAddCard}
            className="w-full py-3 rounded-2xl border border-dashed border-[var(--cf-border)] hover:bg-black/10 flex items-center justify-center gap-1.5 text-xs opacity-65 hover:opacity-100 cursor-pointer transition-colors"
          >
            <Plus className="w-4 h-4" />
            {t('新建卡牌', 'New Card')}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="h-full overflow-y-auto px-4 pb-8 pt-2">
      <div className={`grid ${GRID_CLASS_MAP[gridCols]} gap-4 sm:gap-5`}>
        <AnimatePresence mode="popLayout">
          {cards.map((card) => {
            const isSelected = card.id === selectedCardId;
            const variants = card.variants ?? [];
            const activeVarIdx = Math.max(
              0,
              Math.min(card.activeVariantIndex ?? 0, Math.max(0, variants.length - 1))
            );
            return (
              <motion.div
                key={card.id}
                layout
                initial={{ opacity: 0, scale: 0.92, y: 12 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.88 }}
                transition={IOS_SPRING}
                className="flex flex-col items-center"
              >
                <motion.div
                  role="button"
                  tabIndex={0}
                  aria-label={card.name || t('未命名卡牌', 'Untitled Card')}
                  whileHover={{ y: -5, scale: 1.02 }}
                  whileTap={{ scale: 0.98 }}
                  transition={IOS_SPRING}
                  onClick={() => onSelectCard(card.id)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      onSelectCard(card.id);
                    }
                  }}
                  className={`w-full group relative rounded-[24px] p-1 cursor-pointer transition-shadow outline-none focus-visible:ring-2 focus-visible:ring-[var(--cf-accent-1)] ${
                    isSelected
                      ? 'ring-2 ring-[var(--cf-accent-1)] shadow-[0_18px_40px_-10px_rgba(var(--cf-accent-rgb),0.48)]'
                      : 'hover:shadow-[0_18px_36px_-12px_rgba(var(--cf-accent-rgb),0.26)]'
                  }`}
                >
                  <SvgCardCanvas
                    card={card}
                    layout={project.layout}
                    classes={project.classes}
                    rarities={project.rarities}
                    effectTemplates={project.effectTemplates}
                    editableLayout={false}
                    className="w-full h-auto block drop-shadow-[0_14px_24px_rgba(0,0,0,0.42)]"
                  />
                </motion.div>

                {/* Instant Form / Variant Pill Strip right below card */}
                {variants.length > 1 && (
                  <div className="flex items-center justify-center flex-wrap gap-1 mt-1.5 w-full px-1">
                    {variants.map((v, vIdx) => {
                      const vActive = vIdx === activeVarIdx;
                      const label = v.label || t(`形态${vIdx + 1}`, `Form ${vIdx + 1}`);
                      return (
                        <button
                          key={`${card.id}-v-${vIdx}`}
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setActiveVariant(card.id, vIdx);
                          }}
                          title={label}
                          className={`max-w-[96px] truncate px-2.5 py-0.5 text-[11px] rounded-full cursor-pointer transition-all border ${
                            vActive
                              ? 'liquid-active-chip font-semibold border-transparent shadow-sm'
                              : 'bg-black/15 border-[var(--cf-border)] opacity-75 hover:opacity-100'
                          }`}
                        >
                          {label}
                        </button>
                      );
                    })}
                  </div>
                )}
              </motion.div>
            );
          })}
        </AnimatePresence>

        {/* New Card Slot */}
        <motion.button
          layout
          type="button"
          whileHover={{ y: -4, scale: 1.02 }}
          whileTap={{ scale: 0.97 }}
          transition={IOS_SPRING}
          onClick={onAddCard}
          className="aspect-[360/520] rounded-[24px] border border-dashed border-[var(--cf-border)] bg-black/10 hover:bg-black/15 flex flex-col items-center justify-center gap-2 opacity-65 hover:opacity-100 cursor-pointer transition-colors"
        >
          <span
            className="w-11 h-11 rounded-full flex items-center justify-center"
            style={{ backgroundColor: 'rgba(var(--cf-accent-rgb), 0.16)' }}
          >
            <Plus className="w-5 h-5" style={{ color: 'var(--cf-accent-1)' }} />
          </span>
          <span className="text-xs font-medium">{t('新建卡牌', 'New Card')}</span>
        </motion.button>
      </div>
    </div>
  );
};
