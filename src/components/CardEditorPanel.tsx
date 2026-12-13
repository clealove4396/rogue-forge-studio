import React, { useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Camera,
  Copy,
  ImagePlus,
  Move,
  Paintbrush,
  RotateCcw,
  Trash2,
  X,
} from 'lucide-react';
import { useCardStore } from '../store/useCardStore';
import {
  CardElementId,
  CardItem,
  getCardDisplayArt,
  renderCardDescription,
  rgbToCss,
  SegmentSeparator,
} from '../types/card';
import { exportSingleCardPng } from '../utils/exporters';
import { useI18n } from '../utils/i18n';
import { GlassButton, GlassPanel, IOS_BOUNCY, IOS_SPRING } from './LiquidGlass';
import { SvgCardCanvas } from './SvgCardCanvas';
import { ArtSketchPad } from './ArtSketchPad';

interface CardEditorPanelProps {
  card: CardItem | null;
  onClose: () => void;
  onOpenConfig: (tab?: 'rarities' | 'classes' | 'effects' | 'keywords' | 'forms') => void;
}

const SEPARATOR_CYCLE: SegmentSeparator[] = ['，', '。', '；', ''];
const COND_PREFIX_CYCLE: Array<'如果' | '若' | '当'> = ['如果', '若', '当'];
const THEN_CYCLE: Array<'，则' | '时，' | '：'> = ['，则', '时，', '：'];

export const CardEditorPanel: React.FC<CardEditorPanelProps> = ({
  card,
  onClose,
  onOpenConfig,
}) => {
  const { t } = useI18n();
  const {
    project,
    updateCard,
    duplicateCard,
    deleteCard,
    appendEffectSegment,
    appendTextSegment,
    appendConditionSegment,
    updateSegment,
    removeSegment,
    addTagToCard,
    removeTagFromCard,
    addJob,
    setActiveVariant,
    addVariantToCard,
    removeVariantFromCard,
    updateVariantMeta,
    updateLayoutElement,
    resetLayout,
  } = useCardStore();

  const [tagInput, setTagInput] = useState('');
  const [layoutMode, setLayoutMode] = useState(false);
  const [sketchOpen, setSketchOpen] = useState(false);
  const [selectedEl, setSelectedEl] = useState<CardElementId | null>(null);
  const [snapshotting, setSnapshotting] = useState(false);
  const artInputRef = useRef<HTMLInputElement | null>(null);

  const templateMap = useMemo(
    () => new Map(project.effectTemplates.map((t) => [t.id, t])),
    [project.effectTemplates]
  );

  if (!card) return null;

  const rarity =
    project.rarities.find((r) => r.id === card.rarityId) ?? project.rarities[0];
  const rarRgb = rarity?.rgb ?? { r: 148, g: 163, b: 184 };

  const variantCount = card.variants?.length ?? 0;
  const activeVariantIdx =
    variantCount > 0
      ? Math.max(0, Math.min(card.activeVariantIndex ?? 0, variantCount - 1))
      : 0;
  const activeVariant =
    variantCount > 0 ? (card.variants?.[activeVariantIdx] ?? null) : null;
  const renderedDesc = renderCardDescription(card, project.effectTemplates);

  const saveCompressedArt = (jpegDataUrl: string) => {
    if (activeVariant && card.variants && card.variants.length > 0) {
      updateVariantMeta(card.id, activeVariantIdx, { art: jpegDataUrl });
    } else {
      updateCard(card.id, { artDataUrl: jpegDataUrl });
    }
  };

  const handleArtUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        // Compress uploaded image into lightweight JPEG Base64 (matching compatible JSON)
        const canvas = document.createElement('canvas');
        const maxW = 480;
        const maxH = 304;
        const scale = Math.min(1, Math.max(maxW / img.width, maxH / img.height));
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        const ctx = canvas.getContext('2d');
        ctx?.drawImage(img, 0, 0, canvas.width, canvas.height);
        saveCompressedArt(canvas.toDataURL('image/jpeg', 0.82));
      };
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleNum = (field: 'attack' | 'block' | 'heal', raw: string) => {
    if (raw.trim() === '') {
      updateCard(card.id, { [field]: null });
    } else {
      const num = Number(raw);
      if (Number.isFinite(num)) updateCard(card.id, { [field]: num });
    }
  };

  const cycleSep = (cur: SegmentSeparator): SegmentSeparator =>
    SEPARATOR_CYCLE[(SEPARATOR_CYCLE.indexOf(cur) + 1) % SEPARATOR_CYCLE.length];

  const unusedForms = project.forms.filter(
    (f) => !(card.variants ?? []).some((v) => v.label === f)
  );

  const handleSinglePng = async () => {
    setSnapshotting(true);
    try {
      await exportSingleCardPng(card, project, 2);
    } finally {
      setSnapshotting(false);
    }
  };

  return (
    <GlassPanel
      sheen={false}
      className="h-full rounded-[28px] flex flex-col overflow-hidden"
    >
      {/* Top Bar */}
      <div className="px-4 py-3 border-b border-[var(--cf-border)] flex items-center justify-between gap-2">
        <input
          value={card.name}
          onChange={(e) => updateCard(card.id, { name: e.target.value })}
          placeholder={t('卡牌名称...', 'Card name...')}
          className="bg-transparent text-sm font-bold outline-none flex-1 min-w-0 placeholder:opacity-35"
        />
        <div className="flex items-center gap-1 shrink-0">
          <GlassButton
            size="xs"
            variant={layoutMode ? 'primary' : 'ghost'}
            onClick={() => {
              setLayoutMode((v) => !v);
              setSelectedEl(null);
            }}
            title={t('拖拽调整 SVG 卡面元素位置', 'Drag SVG elements to adjust card layout')}
          >
            <Move className="w-3 h-3" />
            {layoutMode ? t('返回编辑', 'Edit') : t('排版', 'Layout')}
          </GlassButton>
          <GlassButton
            size="xs"
            variant="ghost"
            onClick={handleSinglePng}
            disabled={snapshotting}
            title={t('导出当前单卡 PNG', 'Export card PNG')}
          >
            <Camera className="w-3.5 h-3.5" />
          </GlassButton>
          <GlassButton
            size="xs"
            variant="ghost"
            onClick={() => duplicateCard(card.id)}
            title={t('复制卡牌', 'Duplicate card')}
          >
            <Copy className="w-3.5 h-3.5" />
          </GlassButton>
          <GlassButton
            size="xs"
            variant="ghost"
            onClick={() => deleteCard(card.id)}
            title={t('删除卡牌', 'Delete card')}
            className="hover:!text-rose-400"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </GlassButton>
          <GlassButton
            size="xs"
            variant="ghost"
            onClick={onClose}
            title={t('收起编辑面板', 'Close editor')}
          >
            <X className="w-4 h-4" />
          </GlassButton>
        </div>
      </div>

      {/* Mode 1: Draggable SVG Layout Editor */}
      {layoutMode ? (
        <div className="flex-1 overflow-y-auto p-4 flex flex-col items-center justify-center gap-3">
          <div className="w-full max-w-[300px] drop-shadow-[0_22px_36px_rgba(0,0,0,0.65)]">
            <SvgCardCanvas
              card={card}
              layout={project.layout}
              classes={project.classes}
              rarities={project.rarities}
              effectTemplates={project.effectTemplates}
              editableLayout
              selectedElementId={selectedEl}
              onSelectElement={setSelectedEl}
              onMoveElement={(id, x, y) => updateLayoutElement(id, { x, y })}
              className="w-full h-auto"
            />
          </div>
          <div className="w-full flex items-center justify-between px-3 py-2 rounded-2xl bg-black/15 border border-[var(--cf-border)] text-[11px] opacity-80">
            <span>
              {t('拖动卡面元素调整全局排版，改动实时保存', 'Drag elements to adjust global layout')}
            </span>
            <button
              type="button"
              onClick={resetLayout}
              className="inline-flex items-center gap-1 text-[var(--cf-accent-1)] hover:underline cursor-pointer"
            >
              <RotateCcw className="w-3 h-3" />
              {t('重置', 'Reset')}
            </button>
          </div>
        </div>
      ) : (
        /* Mode 2: Clean Card Content Editor */
        <div className="flex-1 overflow-y-auto px-4 py-4 space-y-4">
          {/* 1. Core Attributes: Type, Job, Rarity */}
          <div className="grid grid-cols-3 gap-2">
            <div className="space-y-1">
              <label className="text-[11px] opacity-65">
                {t('卡牌类型', 'Type')}
              </label>
              <select
                value={card.classId}
                onChange={(e) => updateCard(card.id, { classId: e.target.value })}
                className="liquid-input w-full px-2 py-1.5 text-xs rounded-xl cursor-pointer"
              >
                {project.classes.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1">
              <label className="text-[11px] opacity-65">
                {t('职业', 'Job')}
              </label>
              <input
                value={card.job ?? ''}
                list={`jobs-dl-${card.id}`}
                onChange={(e) => updateCard(card.id, { job: e.target.value })}
                onBlur={(e) => {
                  const v = e.target.value.trim();
                  if (v) addJob(v);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
                    const v = e.currentTarget.value.trim();
                    if (v) addJob(v);
                  }
                }}
                placeholder={t('如：通用/骑士', 'e.g. Universal')}
                className="liquid-input w-full px-2 py-1.5 text-xs rounded-xl"
              />
              <datalist id={`jobs-dl-${card.id}`}>
                {(project.jobs ?? []).map((j) => (
                  <option key={j} value={j} />
                ))}
              </datalist>
            </div>

            <div className="space-y-1">
              <label className="text-[11px] opacity-65 flex items-center justify-between">
                <span>{t('品质', 'Rarity')}</span>
                <button
                  type="button"
                  onClick={() => onOpenConfig('rarities')}
                  className="text-[10px] text-[var(--cf-accent-1)] hover:underline cursor-pointer"
                >
                  RGB
                </button>
              </label>
              <div className="flex items-center gap-1.5">
                <span
                  className="w-2.5 h-2.5 rounded-full shrink-0"
                  style={{ backgroundColor: rgbToCss(rarRgb) }}
                />
                <select
                  value={card.rarityId}
                  onChange={(e) => updateCard(card.id, { rarityId: e.target.value })}
                  className="liquid-input w-full px-2 py-1.5 text-xs rounded-xl cursor-pointer"
                >
                  {project.rarities.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          {/* Numeric Fields Row */}
          <div className="grid grid-cols-4 gap-2">
            <div className="space-y-1">
              <div className="flex items-center justify-center gap-1">
                <label className="text-[11px] opacity-65">{t('费用', 'Cost')}</label>
                <button
                  type="button"
                  onClick={() =>
                    updateCard(card.id, {
                      cost: Number.isFinite(card.cost) && card.cost >= 0 ? -1 : 1,
                    })
                  }
                  title={t('切换为无费用 (—)', 'Toggle no-cost (—)')}
                  className={`text-[9.5px] px-1 rounded border cursor-pointer ${
                    !Number.isFinite(card.cost) || card.cost < 0
                      ? 'liquid-active-chip border-transparent'
                      : 'border-[var(--cf-border)] opacity-60 hover:opacity-100'
                  }`}
                >
                  {t('无', '—')}
                </button>
              </div>
              <input
                type="number"
                placeholder="—"
                value={Number.isFinite(card.cost) && card.cost >= 0 ? card.cost : ''}
                onChange={(e) => {
                  const raw = e.target.value.trim();
                  if (raw === '') {
                    updateCard(card.id, { cost: -1 });
                  } else {
                    const num = Number(raw);
                    if (Number.isFinite(num)) updateCard(card.id, { cost: num });
                  }
                }}
                className="liquid-input w-full px-2 py-1.5 text-xs font-semibold rounded-xl text-center"
              />
            </div>
            <div className="space-y-1">
              <label className="text-[11px] opacity-65 block text-center">
                {t('攻击', 'Attack')}
              </label>
              <input
                type="number"
                placeholder="-"
                value={card.attack ?? ''}
                onChange={(e) => handleNum('attack', e.target.value)}
                className="liquid-input w-full px-2 py-1.5 text-xs font-semibold rounded-xl text-center"
              />
            </div>
            <div className="space-y-1">
              <label className="text-[11px] opacity-65 block text-center">
                {t('格挡', 'Block')}
              </label>
              <input
                type="number"
                placeholder="-"
                value={card.block ?? ''}
                onChange={(e) => handleNum('block', e.target.value)}
                className="liquid-input w-full px-2 py-1.5 text-xs font-semibold rounded-xl text-center"
              />
            </div>
            <div className="space-y-1">
              <label className="text-[11px] opacity-65 block text-center">
                {t('治疗', 'Heal')}
              </label>
              <input
                type="number"
                placeholder="-"
                value={card.heal ?? ''}
                onChange={(e) => handleNum('heal', e.target.value)}
                className="liquid-input w-full px-2 py-1.5 text-xs font-semibold rounded-xl text-center"
              />
            </div>
          </div>

          {project.customFieldDefs.length > 0 && (
            <div className="grid grid-cols-2 gap-2">
              {project.customFieldDefs.map((fld) => (
                <div key={fld.id} className="space-y-1">
                  <label className="text-[11px] opacity-65 block truncate">
                    {fld.name}
                  </label>
                  <input
                    type={fld.type === 'number' ? 'number' : 'text'}
                    value={card.customFields[fld.id] ?? fld.defaultValue}
                    onChange={(e) =>
                      updateCard(card.id, {
                        customFields: {
                          ...card.customFields,
                          [fld.id]:
                            fld.type === 'number'
                              ? Number(e.target.value)
                              : e.target.value,
                        },
                      })
                    }
                    className="liquid-input w-full px-2.5 py-1.5 text-xs rounded-xl"
                  />
                </div>
              ))}
            </div>
          )}

          {/* 2. Forms & Art Row */}
          <div className="flex items-center justify-between flex-wrap gap-2 pt-1">
            <div className="flex items-center flex-wrap gap-1">
              {card.variants && card.variants.length > 0 && (
                <div className="inline-flex items-center flex-wrap p-0.5 rounded-full bg-black/15 border border-[var(--cf-border)] gap-0.5">
                  {card.variants.map((v, idx) => {
                    const active = idx === activeVariantIdx;
                    return (
                      <div key={`${v.label}-${idx}`} className="relative flex items-center">
                        <button
                          type="button"
                          onClick={() => setActiveVariant(card.id, idx)}
                          className={`relative z-10 px-2.5 py-1 text-[11px] rounded-full cursor-pointer transition-colors ${
                            active ? 'text-white font-semibold' : 'opacity-65 hover:opacity-100'
                          }`}
                        >
                          {active && (
                            <motion.span
                              layoutId={`var-pill-${card.id}`}
                              transition={IOS_SPRING}
                              className="absolute inset-0 -z-10 rounded-full liquid-btn-primary shadow-sm"
                            />
                          )}
                          {v.label || t(`形态${idx + 1}`, `Form ${idx + 1}`)}
                        </button>
                        {card.variants && card.variants.length > 1 && active && (
                          <button
                            type="button"
                            onClick={() => removeVariantFromCard(card.id, idx)}
                            title={t('删除此形态', 'Delete form')}
                            className="relative z-10 -ml-1.5 mr-1 p-0.5 opacity-80 hover:opacity-100 cursor-pointer"
                          >
                            <X className="w-2.5 h-2.5" />
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}

              {activeVariant && card.variants && card.variants.length > 1 && (
                <select
                  aria-label={t('更改当前形态所属标签', 'Change form label')}
                  value={activeVariant.label}
                  onChange={(e) =>
                    updateVariantMeta(card.id, activeVariantIdx, {
                      label: e.target.value,
                    })
                  }
                  title={t('更改当前形态所属标签', 'Change form label')}
                  className="liquid-input px-2 py-0.5 text-[11px] rounded-full cursor-pointer"
                >
                  {!project.forms.includes(activeVariant.label) && (
                    <option value={activeVariant.label}>
                      {activeVariant.label}
                    </option>
                  )}
                  {project.forms.map((formName) => (
                    <option key={formName} value={formName}>
                      {formName}
                    </option>
                  ))}
                </select>
              )}

              {unusedForms
                .filter((formName, idx) => variantCount > 0 || idx > 0)
                .map((formName) => (
                  <button
                    key={formName}
                    type="button"
                    onClick={() => addVariantToCard(card.id, formName)}
                    className="px-2 py-1 text-[11px] rounded-full bg-black/15 border border-[var(--cf-border)] opacity-75 hover:opacity-100 cursor-pointer transition-opacity"
                  >
                    + {formName}
                  </button>
                ))}
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setSketchOpen((v) => !v)}
                className={`inline-flex items-center gap-1 text-[11px] px-2.5 py-0.5 rounded-full cursor-pointer transition-colors border ${
                  sketchOpen
                    ? 'liquid-active-chip font-medium border-transparent'
                    : 'bg-black/15 border-[var(--cf-border)] opacity-80 hover:opacity-100'
                }`}
              >
                <Paintbrush className="w-3 h-3" />
                {t('画板', 'Sketch')}
              </button>
              <input
                ref={artInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={handleArtUpload}
              />
              <button
                type="button"
                onClick={() => artInputRef.current?.click()}
                className="inline-flex items-center gap-1 text-[11px] opacity-80 hover:opacity-100 text-[var(--cf-accent-1)] cursor-pointer"
              >
                <ImagePlus className="w-3.5 h-3.5" />
                {getCardDisplayArt(card) ? t('换图', 'Replace') : t('插图', 'Art')}
              </button>
              {getCardDisplayArt(card) && (
                <button
                  type="button"
                  onClick={() => {
                    if (activeVariant && card.variants && card.variants.length > 0) {
                      if (activeVariant.art) {
                        updateVariantMeta(card.id, activeVariantIdx, { art: '' });
                      } else {
                        updateCard(card.id, { artDataUrl: undefined });
                      }
                    } else {
                      updateCard(card.id, { artDataUrl: undefined });
                    }
                  }}
                  className="text-[11px] opacity-55 hover:text-rose-500 cursor-pointer"
                >
                  {t('清除', 'Clear')}
                </button>
              )}
            </div>
          </div>

          {/* Built-in Sketch Pad (draws & saves as compressed JPEG Base64) */}
          {sketchOpen && (
            <ArtSketchPad
              key={`${card.id}-${activeVariantIdx}`}
              initialDataUrl={getCardDisplayArt(card)}
              onChange={saveCompressedArt}
              onClose={() => setSketchOpen(false)}
            />
          )}

          {/* 3. Effect Segments */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium opacity-75">
                {t('效果词段', 'Effect Segments')}
              </span>
              <div className="flex items-center gap-2 text-[11px]">
                <button
                  type="button"
                  onClick={() => appendConditionSegment(card.id, '')}
                  className="px-2 py-0.5 rounded-full bg-amber-400/18 text-amber-300 hover:bg-amber-400/28 font-medium cursor-pointer transition-colors"
                  title={t('添加条件判断：如果 [条件]，则 + 后续词条', 'Add IF condition')}
                >
                  + {t('如果 (IF)', 'IF')}
                </button>
                <button
                  type="button"
                  onClick={() => appendTextSegment(card.id, '')}
                  className="text-[var(--cf-accent-1)] opacity-85 hover:opacity-100 cursor-pointer"
                >
                  + {t('文本', 'Text')}
                </button>
                <button
                  type="button"
                  onClick={() => onOpenConfig('effects')}
                  className="text-[var(--cf-accent-1)] opacity-85 hover:opacity-100 cursor-pointer"
                >
                  + {t('新增效果', 'New Effect')}
                </button>
              </div>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {project.effectTemplates.map((tpl) => (
                <motion.button
                  key={tpl.id}
                  type="button"
                  whileTap={{ scale: 0.94 }}
                  transition={IOS_BOUNCY}
                  onClick={() => appendEffectSegment(card.id, tpl)}
                  className="px-2.5 py-1 text-[11px] rounded-full bg-black/15 hover:bg-[var(--cf-accent-1)]/15 border border-[var(--cf-border)] cursor-pointer transition-colors"
                >
                  + {tpl.label}
                </motion.button>
              ))}
            </div>

            <div className="p-2.5 rounded-2xl bg-black/20 border border-[var(--cf-border)] min-h-[64px] flex flex-wrap items-center gap-1.5 content-start">
              <AnimatePresence mode="popLayout">
                {card.segments.map((seg) => {
                  const tpl = seg.templateId
                    ? templateMap.get(seg.templateId)
                    : undefined;

                  return (
                    <motion.div
                      key={seg.id}
                      layout
                      initial={{ opacity: 0, scale: 0.9 }}
                      animate={{ opacity: 1, scale: 1 }}
                      exit={{ opacity: 0, scale: 0.85 }}
                      transition={IOS_SPRING}
                      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs max-w-full ${
                        seg.kind === 'condition'
                          ? 'bg-amber-400/16 border border-amber-400/35 text-amber-100'
                          : 'bg-black/20 border border-[var(--cf-border)]'
                      }`}
                    >
                      {seg.kind === 'condition' ? (
                        <>
                          <button
                            type="button"
                            onClick={() => {
                              const cur = seg.conditionPrefix ?? '如果';
                              const next =
                                COND_PREFIX_CYCLE[
                                  (COND_PREFIX_CYCLE.indexOf(cur) + 1) %
                                    COND_PREFIX_CYCLE.length
                                ];
                              updateSegment(card.id, seg.id, { conditionPrefix: next });
                            }}
                            className="font-bold text-amber-300 hover:opacity-80 cursor-pointer"
                            title={t('点击切换：如果 / 若 / 当', 'Cycle prefix')}
                          >
                            {seg.conditionPrefix ?? '如果'}
                          </button>
                          <input
                            value={seg.conditionText ?? ''}
                            onChange={(e) =>
                              updateSegment(card.id, seg.id, {
                                conditionText: e.target.value,
                              })
                            }
                            placeholder={t('输入判断条件...', 'Condition...')}
                            className="bg-black/20 px-2 py-0.5 rounded-full outline-none text-xs text-amber-50 min-w-[96px] max-w-[180px] focus:ring-1 focus:ring-amber-400/60"
                          />
                          <button
                            type="button"
                            onClick={() => {
                              const cur = seg.thenKeyword ?? '，则';
                              const next =
                                THEN_CYCLE[
                                  (THEN_CYCLE.indexOf(cur) + 1) % THEN_CYCLE.length
                                ];
                              updateSegment(card.id, seg.id, { thenKeyword: next });
                            }}
                            className="font-bold text-amber-300 hover:opacity-80 cursor-pointer"
                            title={t('点击切换：，则 / 时， / ：', 'Cycle connector')}
                          >
                            {seg.thenKeyword ?? '，则'}
                          </button>
                        </>
                      ) : seg.kind === 'effect' && tpl ? (
                        tpl.hasValue ? (
                          <span className="inline-flex items-center gap-1">
                            <span>{tpl.template.split('{n}')[0]}</span>
                            <input
                              type="number"
                              value={seg.value ?? tpl.defaultValue}
                              onChange={(e) =>
                                updateSegment(card.id, seg.id, {
                                  value: Number(e.target.value),
                                })
                              }
                              className="w-10 px-1 bg-[var(--cf-accent-1)]/20 text-[var(--cf-accent-1)] font-bold text-center rounded-md outline-none focus:ring-1 focus:ring-[var(--cf-accent-1)]"
                            />
                            <span>{tpl.template.split('{n}')[1] ?? ''}</span>
                          </span>
                        ) : (
                          <span>{tpl.template}</span>
                        )
                      ) : (
                        <input
                          value={seg.text ?? ''}
                          onChange={(e) =>
                            updateSegment(card.id, seg.id, { text: e.target.value })
                          }
                          placeholder={t('输入文本...', 'Enter text...')}
                          className="bg-transparent outline-none text-xs min-w-[110px] max-w-[220px]"
                        />
                      )}

                      {seg.kind !== 'condition' && (
                        <button
                          type="button"
                          onClick={() =>
                            updateSegment(card.id, seg.id, {
                              separator: cycleSep(seg.separator),
                            })
                          }
                          className="px-0.5 text-[11px] font-bold text-[var(--cf-accent-1)] hover:opacity-75 cursor-pointer"
                          title={t('点击切换标点', 'Cycle separator')}
                        >
                          {seg.separator || '·'}
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => removeSegment(card.id, seg.id)}
                        className="opacity-55 hover:text-rose-500 hover:opacity-100 cursor-pointer"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </motion.div>
                  );
                })}
              </AnimatePresence>

              {card.segments.length === 0 && (
                <span className="text-[11px] opacity-45 px-1">
                  {t('点击上方效果词段或条件按钮组合描述', 'Click segments above to build card text')}
                </span>
              )}
            </div>

            {renderedDesc && (
              <div className="px-3 py-2 rounded-2xl bg-[var(--cf-accent-1)]/10 border border-[var(--cf-accent-1)]/20 text-xs leading-relaxed whitespace-pre-wrap">
                {renderedDesc}
              </div>
            )}
          </div>

          {/* 3.5. Quick Keywords Bar */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium opacity-75">
                {t('关键词', 'Keywords')}
              </span>
              <button
                type="button"
                onClick={() => onOpenConfig('keywords')}
                className="text-[11px] text-[var(--cf-accent-1)] opacity-85 hover:opacity-100 cursor-pointer"
              >
                + {t('新增 / 管理关键词', 'Manage Keywords')}
              </button>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {project.keywords.map((kw) => (
                <motion.button
                  key={kw.id}
                  type="button"
                  whileTap={{ scale: 0.94 }}
                  transition={IOS_BOUNCY}
                  onClick={() => {
                    appendTextSegment(card.id, kw.name);
                    addTagToCard(card.id, kw.name);
                  }}
                  title={kw.description || kw.name}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] rounded-full bg-black/15 hover:bg-black/25 border border-[var(--cf-border)] cursor-pointer transition-colors"
                >
                  <span
                    className="w-2 h-2 rounded-full shrink-0"
                    style={{ backgroundColor: kw.color }}
                  />
                  <span>{kw.name}</span>
                </motion.button>
              ))}
              {project.keywords.length === 0 && (
                <button
                  type="button"
                  onClick={() => onOpenConfig('keywords')}
                  className="text-[11px] opacity-55 hover:opacity-100 cursor-pointer"
                >
                  {t('点击添加自定义关键词', 'Click to add keywords')}
                </button>
              )}
            </div>
          </div>

          {/* 4. Tags */}
          <div className="flex items-center flex-wrap gap-1.5 pt-1">
            {card.tags.map((tag) => (
              <span
                key={tag}
                className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] bg-[var(--cf-accent-1)]/15 border border-[var(--cf-accent-1)]/25"
              >
                #{tag}
                <button
                  type="button"
                  onClick={() => removeTagFromCard(card.id, tag)}
                  className="opacity-60 hover:text-rose-500 hover:opacity-100 cursor-pointer"
                >
                  <X className="w-2.5 h-2.5" />
                </button>
              </span>
            ))}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (tagInput.trim()) {
                  addTagToCard(card.id, tagInput);
                  setTagInput('');
                }
              }}
            >
              <input
                value={tagInput}
                onChange={(e) => setTagInput(e.target.value)}
                placeholder={t('+ Tag 回车', '+ Tag Enter')}
                className="bg-transparent text-xs placeholder:opacity-40 outline-none px-1.5 py-0.5 w-28"
              />
            </form>
          </div>
        </div>
      )}
    </GlassPanel>
  );
};
