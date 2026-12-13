import React, { useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Copy,
  Gem,
  Paintbrush,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { useCardStore } from '../store/useCardStore';
import {
  clampByte,
  hexToRgb,
  RelicTier,
  rgbaToCss,
  rgbToCss,
  rgbToHex,
} from '../types/card';
import { ArtSketchPad } from './ArtSketchPad';
import {
  GlassButton,
  GlassPanel,
  IOS_SHEET,
  IOS_SPRING,
} from './LiquidGlass';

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
  '拾取时',
  '战斗开始',
  '回合开始',
  '回合结束',
  '打出卡牌时',
  '受到伤害时',
  '击杀敌人时',
  '战斗结束',
  '常驻被动',
];

export const RelicsWorkspace: React.FC = () => {
  const {
    project,
    addRelic,
    duplicateRelic,
    updateRelic,
    deleteRelic,
  } = useCardStore();

  const [search, setSearch] = useState('');
  const [tierFilter, setTierFilter] = useState<'all' | RelicTier>('all');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [sketchOpen, setSketchOpen] = useState(false);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return project.relics.filter((r) => {
      if (tierFilter !== 'all' && r.tier !== tierFilter) return false;
      if (q) {
        const hit =
          r.name.toLowerCase().includes(q) ||
          r.effect.toLowerCase().includes(q) ||
          r.trigger.toLowerCase().includes(q);
        if (!hit) return false;
      }
      return true;
    });
  }, [project.relics, search, tierFilter]);

  const selected = useMemo(
    () => project.relics.find((r) => r.id === selectedId) ?? null,
    [project.relics, selectedId]
  );

  return (
    <div className="h-full flex flex-col overflow-hidden">
      {/* Sub-header */}
      <div className="px-5 pb-2 flex items-center flex-wrap gap-2 shrink-0">
        <div className="relative w-44">
          <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 opacity-45" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="搜索遗物..."
            className="liquid-input w-full pl-8 pr-3 py-1 text-xs rounded-full"
          />
        </div>

        <div className="inline-flex items-center p-0.5 rounded-full bg-black/15 border border-[var(--cf-border)] text-[11px] flex-wrap">
          <button
            onClick={() => setTierFilter('all')}
            className={`px-2.5 py-0.5 rounded-full cursor-pointer ${
              tierFilter === 'all' ? 'liquid-active-chip font-medium' : 'opacity-65 hover:opacity-100'
            }`}
          >
            全部
          </button>
          {(Object.keys(RELIC_TIER_LABELS) as RelicTier[]).map((t) => (
            <button
              key={t}
              onClick={() => setTierFilter(t)}
              className={`px-2.5 py-0.5 rounded-full cursor-pointer ${
                tierFilter === t ? 'liquid-active-chip font-medium' : 'opacity-65 hover:opacity-100'
              }`}
            >
              {RELIC_TIER_LABELS[t]}
            </button>
          ))}
        </div>

        <div className="ml-auto">
          <GlassButton
            size="xs"
            variant="primary"
            onClick={() => {
              const id = addRelic();
              setSelectedId(id);
            }}
          >
            <Plus className="w-3.5 h-3.5" />
            新建遗物
          </GlassButton>
        </div>
      </div>

      {/* Main Content */}
      <div className="flex-1 min-h-0 flex overflow-hidden">
        <div className="flex-1 overflow-y-auto px-4 pb-8 pt-1">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3.5">
            <AnimatePresence mode="popLayout">
              {filtered.map((rel) => {
                const isSelected = rel.id === selectedId;
                return (
                  <motion.div
                    key={rel.id}
                    layout
                    initial={{ opacity: 0, scale: 0.94 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0, scale: 0.9 }}
                    whileHover={{ y: -3 }}
                    transition={IOS_SPRING}
                    onClick={() => {
                      setSelectedId(rel.id);
                      setSketchOpen(false);
                    }}
                    className={`liquid-glass rounded-3xl p-4 cursor-pointer space-y-3 transition-all ${
                      isSelected ? 'ring-2 ring-[var(--cf-accent-1)]' : ''
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <div
                        className="w-12 h-12 rounded-2xl shrink-0 overflow-hidden flex items-center justify-center border"
                        style={{
                          borderColor: rgbaToCss(rel.rgb, 0.7),
                          backgroundColor: rgbaToCss(rel.rgb, 0.16),
                          boxShadow: `0 6px 18px -6px ${rgbaToCss(rel.rgb, 0.55)}`,
                        }}
                      >
                        {rel.artDataUrl ? (
                          <img
                            src={rel.artDataUrl}
                            alt={rel.name}
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <Gem
                            className="w-5 h-5"
                            style={{ color: rgbToCss(rel.rgb) }}
                          />
                        )}
                      </div>

                      <div className="min-w-0 flex-1">
                        <h3 className="text-sm font-bold truncate">{rel.name}</h3>
                        <div className="flex items-center gap-1.5 mt-0.5 text-[11px]">
                          <span
                            className="px-1.5 py-0.2 rounded-full font-medium"
                            style={{
                              backgroundColor: rgbaToCss(rel.rgb, 0.2),
                              color: rgbToCss(rel.rgb),
                            }}
                          >
                            {RELIC_TIER_LABELS[rel.tier]}
                          </span>
                          <span className="opacity-60 truncate">
                            {rel.trigger || '常驻'}
                          </span>
                        </div>
                      </div>
                    </div>

                    <p className="text-xs leading-relaxed line-clamp-3">
                      {rel.effect || '暂无遗物效果'}
                    </p>

                    {rel.flavor && (
                      <p className="text-[11px] italic opacity-50 line-clamp-2">
                        “{rel.flavor}”
                      </p>
                    )}
                  </motion.div>
                );
              })}
            </AnimatePresence>
          </div>
        </div>

        {/* Right Relic Editor Drawer */}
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
                      updateRelic(selected.id, { name: e.target.value })
                    }
                    placeholder="遗物名称..."
                    className="bg-transparent text-sm font-bold outline-none flex-1 min-w-0"
                  />
                  <div className="flex items-center gap-1 shrink-0">
                    <GlassButton
                      size="xs"
                      variant={sketchOpen ? 'primary' : 'ghost'}
                      onClick={() => setSketchOpen((v) => !v)}
                    >
                      <Paintbrush className="w-3 h-3" />
                      图标
                    </GlassButton>
                    {selected.artDataUrl && (
                      <GlassButton
                        size="xs"
                        variant="ghost"
                        onClick={() =>
                          updateRelic(selected.id, { artDataUrl: undefined })
                        }
                        title="清除图标"
                      >
                        清图
                      </GlassButton>
                    )}
                    <GlassButton
                      size="xs"
                      variant="ghost"
                      onClick={() => {
                        const copyId = duplicateRelic(selected.id);
                        if (copyId) setSelectedId(copyId);
                      }}
                    >
                      <Copy className="w-3.5 h-3.5" />
                    </GlassButton>
                    <GlassButton
                      size="xs"
                      variant="ghost"
                      onClick={() => {
                        deleteRelic(selected.id);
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
                        updateRelic(selected.id, { artDataUrl: url })
                      }
                      onClose={() => setSketchOpen(false)}
                    />
                  )}

                  <div className="grid grid-cols-2 gap-2.5">
                    <div className="space-y-1">
                      <label className="text-[11px] opacity-60">遗物品质</label>
                      <select
                        value={selected.tier}
                        onChange={(e) =>
                          updateRelic(selected.id, {
                            tier: e.target.value as RelicTier,
                          })
                        }
                        className="liquid-input w-full px-2.5 py-1.5 text-xs rounded-xl cursor-pointer"
                      >
                        {(Object.keys(RELIC_TIER_LABELS) as RelicTier[]).map(
                          (k) => (
                            <option key={k} value={k}>
                              {RELIC_TIER_LABELS[k]}
                            </option>
                          )
                        )}
                      </select>
                    </div>

                    <div className="space-y-1">
                      <label className="text-[11px] opacity-60">光晕 RGB</label>
                      <div className="flex items-center gap-1.5">
                        <input
                          type="color"
                          value={rgbToHex(selected.rgb)}
                          onChange={(e) =>
                            updateRelic(selected.id, {
                              rgb: hexToRgb(e.target.value),
                            })
                          }
                          className="w-7 h-7 rounded-lg cursor-pointer bg-transparent shrink-0"
                        />
                        {(['r', 'g', 'b'] as const).map((ch) => (
                          <input
                            key={ch}
                            type="number"
                            min={0}
                            max={255}
                            value={selected.rgb[ch]}
                            onChange={(e) =>
                              updateRelic(selected.id, {
                                rgb: {
                                  ...selected.rgb,
                                  [ch]: clampByte(Number(e.target.value)),
                                },
                              })
                            }
                            className="liquid-input w-full px-1 py-1 text-[11px] rounded-lg text-center"
                          />
                        ))}
                      </div>
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-[11px] opacity-60">触发时机</label>
                    <input
                      value={selected.trigger}
                      onChange={(e) =>
                        updateRelic(selected.id, { trigger: e.target.value })
                      }
                      placeholder="例如：战斗开始 / 每回合首次打出攻击牌..."
                      className="liquid-input w-full px-3 py-1.5 text-xs rounded-xl"
                    />
                    <div className="flex flex-wrap gap-1">
                      {TRIGGER_PRESETS.map((tr) => (
                        <button
                          key={tr}
                          onClick={() =>
                            updateRelic(selected.id, { trigger: tr })
                          }
                          className="px-2 py-0.5 text-[10px] rounded-full bg-white/8 hover:bg-white/16 cursor-pointer"
                        >
                          {tr}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-1">
                    <label className="text-[11px] opacity-60">遗物效果</label>
                    <textarea
                      rows={3}
                      value={selected.effect}
                      onChange={(e) =>
                        updateRelic(selected.id, { effect: e.target.value })
                      }
                      placeholder="描述遗物的核心数值或规则改变..."
                      className="liquid-input w-full px-3 py-2 text-xs rounded-xl resize-y"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="text-[11px] opacity-60">背景风味文案</label>
                    <textarea
                      rows={2}
                      value={selected.flavor}
                      onChange={(e) =>
                        updateRelic(selected.id, { flavor: e.target.value })
                      }
                      placeholder="简短的世界观风味描述..."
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
