import React, { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Copy,
  Paintbrush,
  Plus,
  RotateCw,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { useCardStore } from '../store/useCardStore';
import {
  BackpackItemCategory,
  countShapeCells,
  RelicTier,
  rgbToCss,
  rotateShapeMatrix,
  trimShapeMatrix,
} from '../types/card';
import { ArtSketchPad } from './ArtSketchPad';
import {
  GlassButton,
  GlassPanel,
  IOS_SHEET,
  IOS_SPRING,
} from './LiquidGlass';

const CATEGORY_LABELS: Record<BackpackItemCategory, string> = {
  consumable: '消耗品',
  weapon: '武器',
  equipment: '装备',
  material: '素材',
  key: '关键道具',
  relic: '遗物',
};

const RELIC_TIER_LABELS: Record<RelicTier, string> = {
  starter: '初始',
  common: '普通',
  uncommon: '罕见',
  rare: '稀有',
  boss: '首领',
  event: '事件',
  shop: '商店',
};

const TRIGGER_PRESETS = [
  '常驻被动',
  '拾取时',
  '战斗开始',
  '回合开始',
  '回合结束',
  '打出卡牌时',
  '受到伤害时',
  '击杀敌人时',
  '战斗结束',
];

const SHAPE_PRESETS: Array<{ label: string; matrix: number[][] }> = [
  { label: '1×1', matrix: [[1]] },
  { label: '1×2', matrix: [[1], [1]] },
  { label: '2×2', matrix: [[1, 1], [1, 1]] },
  { label: '1×4', matrix: [[1, 1, 1, 1]] },
  { label: 'L形', matrix: [[1, 0], [1, 0], [1, 1]] },
  { label: 'T形', matrix: [[0, 1, 0], [1, 1, 1]] },
  { label: '十字', matrix: [[0, 1, 0], [1, 1, 1], [0, 1, 0]] },
];

const EDITOR_GRID_SIZE = 5;

function toEditorGrid(shape: number[][]): number[][] {
  const grid = Array.from({ length: EDITOR_GRID_SIZE }, () =>
    Array(EDITOR_GRID_SIZE).fill(0)
  );
  for (let r = 0; r < Math.min(EDITOR_GRID_SIZE, shape.length); r++) {
    for (let c = 0; c < Math.min(EDITOR_GRID_SIZE, shape[r].length); c++) {
      grid[r][c] = shape[r][c] ? 1 : 0;
    }
  }
  return grid;
}

export const BackpackWorkspace: React.FC = () => {
  const {
    project,
    addBackpackItem,
    duplicateBackpackItem,
    updateBackpackItem,
    deleteBackpackItem,
  } = useCardStore();

  const [search, setSearch] = useState('');
  const [catFilter, setCatFilter] = useState<'all' | BackpackItemCategory>('all');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [sketchOpen, setSketchOpen] = useState(false);
  const [draftGrid, setDraftGrid] = useState<number[][]>(() =>
    toEditorGrid([[1]])
  );

  const rarityMap = useMemo(
    () => new Map(project.rarities.map((r) => [r.id, r])),
    [project.rarities]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return project.backpackItems.filter((item) => {
      if (catFilter !== 'all' && item.category !== catFilter) return false;
      if (q) {
        const hit =
          item.name.toLowerCase().includes(q) ||
          item.effectText.toLowerCase().includes(q) ||
          item.description.toLowerCase().includes(q);
        if (!hit) return false;
      }
      return true;
    });
  }, [project.backpackItems, search, catFilter]);

  const selected = useMemo(
    () => project.backpackItems.find((i) => i.id === selectedId) ?? null,
    [project.backpackItems, selectedId]
  );

  useEffect(() => {
    if (selected) {
      setDraftGrid(toEditorGrid(selected.shape));
    }
    // Sync draftGrid only when switching selected item so painting cells never jumps
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selected?.id]);

  const toggleEditorCell = (r: number, c: number) => {
    if (!selected) return;
    const nextGrid = draftGrid.map((row) => [...row]);
    nextGrid[r][c] = nextGrid[r][c] ? 0 : 1;
    setDraftGrid(nextGrid);
    updateBackpackItem(selected.id, { shape: trimShapeMatrix(nextGrid) });
  };

  const applyShape = (matrix: number[][]) => {
    if (!selected) return;
    const trimmed = trimShapeMatrix(matrix);
    setDraftGrid(toEditorGrid(trimmed));
    updateBackpackItem(selected.id, { shape: trimmed });
  };

  return (
    <div className="h-full flex flex-col overflow-hidden">
      {/* Sub-header */}
      <div className="px-5 pb-2 flex items-center flex-wrap gap-2 shrink-0">
        <div className="relative w-44">
          <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 opacity-45" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="搜索物品 / 遗物..."
            className="liquid-input w-full pl-8 pr-3 py-1 text-xs rounded-full"
          />
        </div>

        <div className="inline-flex items-center p-0.5 rounded-full bg-black/15 border border-[var(--cf-border)] text-[11px] flex-wrap">
          <button
            onClick={() => setCatFilter('all')}
            className={`px-2.5 py-0.5 rounded-full cursor-pointer ${
              catFilter === 'all' ? 'liquid-active-chip font-medium' : 'opacity-65 hover:opacity-100'
            }`}
          >
            全部
          </button>
          {(Object.keys(CATEGORY_LABELS) as BackpackItemCategory[]).map((cat) => (
            <button
              key={cat}
              onClick={() => setCatFilter(cat)}
              className={`px-2.5 py-0.5 rounded-full cursor-pointer ${
                catFilter === cat ? 'liquid-active-chip font-medium' : 'opacity-65 hover:opacity-100'
              }`}
            >
              {CATEGORY_LABELS[cat]}
            </button>
          ))}
        </div>

        <div className="ml-auto flex items-center gap-1.5">
          <GlassButton
            size="xs"
            onClick={() => {
              const id = addBackpackItem('relic');
              setSelectedId(id);
            }}
          >
            <Plus className="w-3.5 h-3.5 text-amber-400" />
            新建遗物
          </GlassButton>
          <GlassButton
            size="xs"
            variant="primary"
            onClick={() => {
              const id = addBackpackItem();
              setSelectedId(id);
            }}
          >
            <Plus className="w-3.5 h-3.5" />
            新建物品
          </GlassButton>
        </div>
      </div>

      {/* Main Content */}
      <div className="flex-1 min-h-0 flex overflow-hidden">
        <div className="flex-1 overflow-y-auto px-4 pb-8 pt-1">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3.5">
            <AnimatePresence mode="popLayout">
              {filtered.map((item) => {
                const rar = rarityMap.get(item.rarityId);
                const rarRgb = rar?.rgb ?? { r: 148, g: 163, b: 184 };
                const cells = countShapeCells(item.shape);
                const rows = item.shape.length;
                const cols = item.shape[0]?.length ?? 1;
                const isSelected = item.id === selectedId;

                return (
                  <motion.div
                    key={item.id}
                    layout
                    initial={{ opacity: 0, scale: 0.94 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0, scale: 0.9 }}
                    whileHover={{ y: -3 }}
                    transition={IOS_SPRING}
                    onClick={() => {
                      setSelectedId(item.id);
                      setSketchOpen(false);
                    }}
                    className={`liquid-glass rounded-3xl p-4 cursor-pointer flex flex-col gap-3 transition-all ${
                      isSelected ? 'ring-2 ring-[var(--cf-accent-1)]' : ''
                    } ${item.category === 'relic' ? 'border-amber-400/35' : ''}`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span
                            className="w-2.5 h-2.5 rounded-full shrink-0"
                            style={{ backgroundColor: rgbToCss(rarRgb) }}
                          />
                          <h3 className="text-sm font-bold truncate">
                            {item.name}
                          </h3>
                          {item.category === 'relic' && (
                            <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-amber-500/20 text-amber-300 border border-amber-400/30 shrink-0 font-medium">
                              遗物{item.relicTier ? ` · ${RELIC_TIER_LABELS[item.relicTier] ?? item.relicTier}` : ''}
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] opacity-60 mt-0.5 flex flex-wrap items-center gap-1">
                          <span>{CATEGORY_LABELS[item.category]} · {rar?.name ?? '-'} · {item.price} 金币</span>
                          {item.trigger && (
                            <span className="px-1.5 py-0 rounded-full bg-white/10 text-[10px]">
                              {item.trigger}
                            </span>
                          )}
                        </div>
                      </div>
                      <span className="text-[10px] px-2 py-0.5 rounded-full bg-white/10 shrink-0">
                        {cols}×{rows} ({cells}格)
                      </span>
                    </div>

                    {/* Visual Grid Shape Preview + Optional Art */}
                    <div className="h-28 rounded-2xl bg-black/25 border border-white/10 flex items-center justify-center gap-4 px-3">
                      <div
                        className="grid gap-1"
                        style={{
                          gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`,
                        }}
                      >
                        {item.shape.map((row, rIdx) =>
                          row.map((val, cIdx) => (
                            <span
                              key={`${rIdx}-${cIdx}`}
                              className="w-5 h-5 rounded-md transition-all"
                              style={
                                val
                                  ? {
                                      backgroundColor: item.color,
                                      boxShadow: `inset 0 1px 1px rgba(255,255,255,0.45), 0 2px 8px ${item.color}66`,
                                    }
                                  : {
                                      backgroundColor: 'rgba(255,255,255,0.04)',
                                      border: '1px dashed rgba(255,255,255,0.1)',
                                    }
                              }
                            />
                          ))
                        )}
                      </div>

                      {item.artDataUrl && (
                        <img
                          src={item.artDataUrl}
                          alt={item.name}
                          className="w-20 h-20 object-cover rounded-xl border border-white/15"
                        />
                      )}
                    </div>

                    <div className="space-y-1">
                      <p className="text-xs leading-relaxed line-clamp-2">
                        {item.effectText || '暂无实际效果'}
                      </p>
                      {item.description && (
                        <p className="text-[11px] opacity-55 line-clamp-1">
                          {item.description}
                        </p>
                      )}
                    </div>
                  </motion.div>
                );
              })}
            </AnimatePresence>
          </div>
        </div>

        {/* Right Item & Shape Editor Drawer */}
        <AnimatePresence>
          {selected && (
            <motion.aside
              initial={{ opacity: 0, x: 44 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: 44 }}
              transition={IOS_SHEET}
              className="w-full sm:w-[420px] shrink-0 h-full pr-4 pb-4 pt-1"
            >
              <GlassPanel
                sheen={false}
                className="h-full rounded-[28px] flex flex-col overflow-hidden"
              >
                <div className="px-4 py-3 border-b border-[var(--cf-border)] flex items-center justify-between gap-2">
                  <input
                    value={selected.name}
                    onChange={(e) =>
                      updateBackpackItem(selected.id, { name: e.target.value })
                    }
                    placeholder="道具名称..."
                    className="bg-transparent text-sm font-bold outline-none flex-1 min-w-0"
                  />
                  <div className="flex items-center gap-1 shrink-0">
                    <GlassButton
                      size="xs"
                      variant={sketchOpen ? 'primary' : 'ghost'}
                      onClick={() => setSketchOpen((v) => !v)}
                    >
                      <Paintbrush className="w-3 h-3" />
                      画板
                    </GlassButton>
                    {selected.artDataUrl && (
                      <GlassButton
                        size="xs"
                        variant="ghost"
                        onClick={() =>
                          updateBackpackItem(selected.id, { artDataUrl: undefined })
                        }
                        title="清除插图"
                      >
                        清图
                      </GlassButton>
                    )}
                    <GlassButton
                      size="xs"
                      variant="ghost"
                      onClick={() => {
                        const copyId = duplicateBackpackItem(selected.id);
                        if (copyId) setSelectedId(copyId);
                      }}
                    >
                      <Copy className="w-3.5 h-3.5" />
                    </GlassButton>
                    <GlassButton
                      size="xs"
                      variant="ghost"
                      onClick={() => {
                        deleteBackpackItem(selected.id);
                        setSelectedId(null);
                      }}
                      className="hover:!text-rose-400"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </GlassButton>
                    <GlassButton
                      size="xs"
                      variant="ghost"
                      onClick={() => setSelectedId(null)}
                    >
                      <X className="w-4 h-4" />
                    </GlassButton>
                  </div>
                </div>

                <div className="flex-1 overflow-y-auto p-4 space-y-4">
                  {sketchOpen && (
                    <ArtSketchPad
                      key={selected.id}
                      initialDataUrl={selected.artDataUrl}
                      onChange={(url) =>
                        updateBackpackItem(selected.id, { artDataUrl: url })
                      }
                      onClose={() => setSketchOpen(false)}
                    />
                  )}

                  {/* Interactive 5x5 Custom Polyomino Shape Painter */}
                  <div className="p-3.5 rounded-2xl bg-black/25 border border-[var(--cf-border)] space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold">
                        自定义占格形状（点击格子绘制 · 占 {countShapeCells(selected.shape)} 格）
                      </span>
                      <GlassButton
                        size="xs"
                        onClick={() =>
                          applyShape(rotateShapeMatrix(selected.shape))
                        }
                      >
                        <RotateCw className="w-3 h-3" />
                        旋转
                      </GlassButton>
                    </div>

                    <div className="flex items-center justify-center py-1">
                      <div className="grid grid-cols-5 gap-1.5">
                        {draftGrid.map((row, r) =>
                          row.map((cell, c) => (
                            <motion.button
                              key={`${r}-${c}`}
                              whileTap={{ scale: 0.88 }}
                              onClick={() => toggleEditorCell(r, c)}
                              className="w-9 h-9 rounded-xl cursor-pointer transition-all"
                              style={
                                cell
                                  ? {
                                      backgroundColor: selected.color,
                                      boxShadow: `inset 0 1px 2px rgba(255,255,255,0.5), 0 4px 12px ${selected.color}66`,
                                    }
                                  : {
                                      backgroundColor: 'rgba(255,255,255,0.06)',
                                      border: '1px dashed rgba(255,255,255,0.16)',
                                    }
                              }
                            />
                          ))
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 justify-between">
                      <div className="flex flex-wrap gap-1">
                        {SHAPE_PRESETS.map((preset) => (
                          <button
                            key={preset.label}
                            onClick={() =>
                              applyShape(structuredClone(preset.matrix))
                            }
                            className="px-2 py-0.5 text-[11px] rounded-full bg-white/8 hover:bg-white/16 cursor-pointer"
                          >
                            {preset.label}
                          </button>
                        ))}
                      </div>
                      <label className="inline-flex items-center gap-1 text-[11px] opacity-75">
                        格色
                        <input
                          type="color"
                          value={selected.color}
                          onChange={(e) =>
                            updateBackpackItem(selected.id, {
                              color: e.target.value,
                            })
                          }
                          className="w-5 h-5 rounded cursor-pointer bg-transparent"
                        />
                      </label>
                    </div>
                  </div>

                  {/* Metadata */}
                  <div className="grid grid-cols-2 gap-2.5">
                    <div className="space-y-1">
                      <label className="text-[11px] opacity-60">物品分类</label>
                      <select
                        value={selected.category}
                        onChange={(e) =>
                          updateBackpackItem(selected.id, {
                            category: e.target.value as BackpackItemCategory,
                            ...(e.target.value === 'relic' && !selected.relicTier
                              ? { relicTier: 'common', trigger: selected.trigger || '常驻被动' }
                              : {}),
                          })
                        }
                        className="liquid-input w-full px-2.5 py-1.5 text-xs rounded-xl cursor-pointer"
                      >
                        {(
                          Object.keys(CATEGORY_LABELS) as BackpackItemCategory[]
                        ).map((k) => (
                          <option key={k} value={k}>
                            {CATEGORY_LABELS[k]}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="space-y-1">
                      <label className="text-[11px] opacity-60">品质</label>
                      <select
                        value={selected.rarityId}
                        onChange={(e) =>
                          updateBackpackItem(selected.id, {
                            rarityId: e.target.value,
                          })
                        }
                        className="liquid-input w-full px-2.5 py-1.5 text-xs rounded-xl cursor-pointer"
                      >
                        {project.rarities.map((r) => (
                          <option key={r.id} value={r.id}>
                            {r.name}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  {selected.category === 'relic' && (
                    <div className="space-y-1">
                      <label className="text-[11px] opacity-60">遗物来源 / 品阶</label>
                      <div className="flex flex-wrap gap-1">
                        {(Object.keys(RELIC_TIER_LABELS) as RelicTier[]).map((t) => (
                          <button
                            key={t}
                            onClick={() =>
                              updateBackpackItem(selected.id, { relicTier: t })
                            }
                            className={`px-2.5 py-1 text-[11px] rounded-full cursor-pointer transition-colors ${
                              selected.relicTier === t
                                ? 'liquid-active-chip font-semibold'
                                : 'bg-white/8 hover:bg-white/15 opacity-75'
                            }`}
                          >
                            {RELIC_TIER_LABELS[t]}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  <div className="space-y-1.5">
                    <label className="text-[11px] opacity-60">
                      触发时机（遗物 / 被动生效条件，可选）
                    </label>
                    <input
                      value={selected.trigger ?? ''}
                      onChange={(e) =>
                        updateBackpackItem(selected.id, {
                          trigger: e.target.value,
                        })
                      }
                      placeholder="例如：常驻被动 / 战斗开始 / 拾取时..."
                      className="liquid-input w-full px-3 py-1.5 text-xs rounded-xl"
                    />
                    <div className="flex flex-wrap gap-1">
                      {TRIGGER_PRESETS.map((preset) => (
                        <button
                          key={preset}
                          onClick={() =>
                            updateBackpackItem(selected.id, { trigger: preset })
                          }
                          className={`px-2 py-0.5 text-[10px] rounded-full cursor-pointer transition-colors ${
                            selected.trigger === preset
                              ? 'liquid-active-chip font-medium'
                              : 'bg-white/8 hover:bg-white/15 opacity-75'
                          }`}
                        >
                          {preset}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-2">
                    <div className="space-y-1">
                      <label className="text-[11px] opacity-60">价格(金币)</label>
                      <input
                        type="number"
                        value={selected.price}
                        onChange={(e) =>
                          updateBackpackItem(selected.id, {
                            price: Number(e.target.value) || 0,
                          })
                        }
                        className="liquid-input w-full px-2.5 py-1.5 text-xs rounded-xl text-center"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-[11px] opacity-60">可堆叠</label>
                      <button
                        onClick={() =>
                          updateBackpackItem(selected.id, {
                            stackable: !selected.stackable,
                          })
                        }
                        className="liquid-input w-full px-2.5 py-1.5 text-xs rounded-xl cursor-pointer"
                      >
                        {selected.stackable ? '是' : '否'}
                      </button>
                    </div>
                    <div className="space-y-1">
                      <label className="text-[11px] opacity-60">堆叠上限</label>
                      <input
                        type="number"
                        min={1}
                        disabled={!selected.stackable}
                        value={selected.maxStack}
                        onChange={(e) =>
                          updateBackpackItem(selected.id, {
                            maxStack: Math.max(1, Number(e.target.value) || 1),
                          })
                        }
                        className="liquid-input w-full px-2.5 py-1.5 text-xs rounded-xl text-center disabled:opacity-40"
                      />
                    </div>
                  </div>

                  <div className="space-y-1">
                    <label className="text-[11px] opacity-60">实际效果</label>
                    <textarea
                      rows={3}
                      value={selected.effectText}
                      onChange={(e) =>
                        updateBackpackItem(selected.id, {
                          effectText: e.target.value,
                        })
                      }
                      placeholder="描述主动使用效果、遗物被动光环或相邻格加成..."
                      className="liquid-input w-full px-3 py-2 text-xs rounded-xl resize-y"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="text-[11px] opacity-60">背景 / 风味文案</label>
                    <textarea
                      rows={2}
                      value={selected.description}
                      onChange={(e) =>
                        updateBackpackItem(selected.id, {
                          description: e.target.value,
                        })
                      }
                      placeholder="物品或遗物外观与背景故事..."
                      className="liquid-input w-full px-3 py-2 text-xs rounded-xl resize-y"
                    />
                  </div>
                </div>
              </GlassPanel>
            </motion.aside>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
};
