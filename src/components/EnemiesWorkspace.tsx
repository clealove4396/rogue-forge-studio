import React, { useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Copy,
  Paintbrush,
  Plus,
  Search,
  Skull,
  Sparkles,
  Swords,
  Trash2,
  X,
} from 'lucide-react';
import { useCardStore } from '../store/useCardStore';
import { EnemyTier, IntentType } from '../types/card';
import { ArtSketchPad } from './ArtSketchPad';
import {
  GlassButton,
  GlassPanel,
  IOS_SHEET,
  IOS_SPRING,
} from './LiquidGlass';

const TIER_META: Record<EnemyTier, { label: string; cls: string }> = {
  normal: { label: '普通', cls: 'bg-slate-500/25 text-slate-200' },
  elite: { label: '精英', cls: 'bg-amber-500/25 text-amber-200' },
  boss: { label: '首领', cls: 'bg-rose-500/30 text-rose-200' },
};

const INTENT_META: Record<IntentType, { label: string; color: string }> = {
  attack: { label: '攻击', color: '#f43f5e' },
  defend: { label: '格挡', color: '#38bdf8' },
  buff: { label: '强化', color: '#10b981' },
  debuff: { label: '减益', color: '#c084fc' },
  summon: { label: '召唤', color: '#f59e0b' },
  special: { label: '特殊', color: '#ec4899' },
};

export const EnemiesWorkspace: React.FC = () => {
  const {
    project,
    addEnemy,
    duplicateEnemy,
    updateEnemy,
    deleteEnemy,
    addEnemyIntent,
    updateEnemyIntent,
    deleteEnemyIntent,
  } = useCardStore();

  const [search, setSearch] = useState('');
  const [tierFilter, setTierFilter] = useState<'all' | EnemyTier>('all');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [sketchOpen, setSketchOpen] = useState(false);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return project.enemies.filter((en) => {
      if (tierFilter !== 'all' && en.tier !== tierFilter) return false;
      if (q) {
        const hit =
          en.name.toLowerCase().includes(q) ||
          en.passives.toLowerCase().includes(q) ||
          en.act.toLowerCase().includes(q);
        if (!hit) return false;
      }
      return true;
    });
  }, [project.enemies, search, tierFilter]);

  const selected = useMemo(
    () => project.enemies.find((e) => e.id === selectedId) ?? null,
    [project.enemies, selectedId]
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
            placeholder="搜索敌人..."
            className="liquid-input w-full pl-8 pr-3 py-1 text-xs rounded-full"
          />
        </div>

        <div className="inline-flex items-center p-0.5 rounded-full bg-black/15 border border-[var(--cf-border)] text-[11px]">
          <button
            onClick={() => setTierFilter('all')}
            className={`px-2.5 py-0.5 rounded-full cursor-pointer ${
              tierFilter === 'all' ? 'liquid-active-chip font-medium' : 'opacity-65 hover:opacity-100'
            }`}
          >
            全部
          </button>
          {(Object.keys(TIER_META) as EnemyTier[]).map((t) => (
            <button
              key={t}
              onClick={() => setTierFilter(t)}
              className={`px-2.5 py-0.5 rounded-full cursor-pointer ${
                tierFilter === t ? 'liquid-active-chip font-medium' : 'opacity-65 hover:opacity-100'
              }`}
            >
              {TIER_META[t].label}
            </button>
          ))}
        </div>

        <div className="ml-auto">
          <GlassButton
            size="xs"
            variant="primary"
            onClick={() => {
              const id = addEnemy();
              setSelectedId(id);
            }}
          >
            <Plus className="w-3.5 h-3.5" />
            新建敌人
          </GlassButton>
        </div>
      </div>

      {/* Main Content */}
      <div className="flex-1 min-h-0 flex overflow-hidden">
        <div className="flex-1 overflow-y-auto px-4 pb-8 pt-1">
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5">
            <AnimatePresence mode="popLayout">
              {filtered.map((en) => {
                const isSelected = en.id === selectedId;
                return (
                  <motion.div
                    key={en.id}
                    layout
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, scale: 0.94 }}
                    whileHover={{ y: -3 }}
                    transition={IOS_SPRING}
                    onClick={() => {
                      setSelectedId(en.id);
                      setSketchOpen(false);
                    }}
                    className={`liquid-glass rounded-3xl p-4 cursor-pointer space-y-3 transition-all ${
                      isSelected ? 'ring-2 ring-[var(--cf-accent-1)]' : ''
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-2">
                          <span
                            className={`text-[10px] px-2 py-0.5 rounded-full font-semibold ${TIER_META[en.tier].cls}`}
                          >
                            {TIER_META[en.tier].label}
                          </span>
                          <span className="text-[11px] opacity-55">{en.act}</span>
                        </div>
                        <h3 className="text-sm font-bold mt-1">{en.name}</h3>
                      </div>
                      <span className="text-xs font-bold px-2.5 py-1 rounded-full bg-rose-500/20 text-rose-300 shrink-0">
                        HP {en.hpMin === en.hpMax ? en.hpMin : `${en.hpMin}~${en.hpMax}`}
                      </span>
                    </div>

                    {en.artDataUrl ? (
                      <img
                        src={en.artDataUrl}
                        alt={en.name}
                        className="w-full h-32 object-cover rounded-2xl border border-white/10"
                      />
                    ) : (
                      <div className="w-full h-24 rounded-2xl bg-black/20 border border-white/8 flex items-center justify-center opacity-35">
                        <Skull className="w-8 h-8" />
                      </div>
                    )}

                    {en.passives && (
                      <p className="text-[11px] opacity-75 line-clamp-2 leading-relaxed">
                        {en.passives}
                      </p>
                    )}

                    {/* Intent Pills */}
                    <div className="flex flex-wrap gap-1.5">
                      {en.intents.map((intent) => (
                        <span
                          key={intent.id}
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] bg-black/25 border border-white/10"
                        >
                          <span
                            className="w-2 h-2 rounded-full"
                            style={{ backgroundColor: INTENT_META[intent.type].color }}
                          />
                          <span className="font-medium">{intent.name}</span>
                          {intent.value !== undefined && intent.value > 0 && (
                            <span className="opacity-75">
                              {intent.value}
                              {intent.hits && intent.hits > 1 ? `×${intent.hits}` : ''}
                            </span>
                          )}
                        </span>
                      ))}
                    </div>
                  </motion.div>
                );
              })}
            </AnimatePresence>
          </div>
        </div>

        {/* Right Enemy Editor Drawer */}
        <AnimatePresence>
          {selected && (
            <motion.aside
              initial={{ opacity: 0, x: 44 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: 44 }}
              transition={IOS_SHEET}
              className="w-full sm:w-[440px] shrink-0 h-full pr-4 pb-4 pt-1"
            >
              <GlassPanel
                sheen={false}
                className="h-full rounded-[28px] flex flex-col overflow-hidden"
              >
                <div className="px-4 py-3 border-b border-[var(--cf-border)] flex items-center justify-between gap-2">
                  <input
                    value={selected.name}
                    onChange={(e) =>
                      updateEnemy(selected.id, { name: e.target.value })
                    }
                    placeholder="敌人名称..."
                    className="bg-transparent text-sm font-bold outline-none flex-1 min-w-0"
                  />
                  <div className="flex items-center gap-1 shrink-0">
                    <GlassButton
                      size="xs"
                      variant={sketchOpen ? 'primary' : 'ghost'}
                      onClick={() => setSketchOpen((v) => !v)}
                    >
                      <Paintbrush className="w-3 h-3" />
                      立绘
                    </GlassButton>
                    {selected.artDataUrl && (
                      <GlassButton
                        size="xs"
                        variant="ghost"
                        onClick={() =>
                          updateEnemy(selected.id, { artDataUrl: undefined })
                        }
                        title="清除立绘"
                      >
                        清图
                      </GlassButton>
                    )}
                    <GlassButton
                      size="xs"
                      variant="ghost"
                      onClick={() => {
                        const copyId = duplicateEnemy(selected.id);
                        if (copyId) setSelectedId(copyId);
                      }}
                    >
                      <Copy className="w-3.5 h-3.5" />
                    </GlassButton>
                    <GlassButton
                      size="xs"
                      variant="ghost"
                      onClick={() => {
                        deleteEnemy(selected.id);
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
                        updateEnemy(selected.id, { artDataUrl: url })
                      }
                      onClose={() => setSketchOpen(false)}
                    />
                  )}

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    <div className="space-y-1">
                      <label className="text-[11px] opacity-60">定位</label>
                      <select
                        value={selected.tier}
                        onChange={(e) =>
                          updateEnemy(selected.id, {
                            tier: e.target.value as EnemyTier,
                          })
                        }
                        className="liquid-input w-full px-2 py-1.5 text-xs rounded-xl cursor-pointer"
                      >
                        <option value="normal">普通</option>
                        <option value="elite">精英</option>
                        <option value="boss">首领</option>
                      </select>
                    </div>
                    <div className="space-y-1">
                      <label className="text-[11px] opacity-60">章节</label>
                      <input
                        value={selected.act}
                        onChange={(e) =>
                          updateEnemy(selected.id, { act: e.target.value })
                        }
                        className="liquid-input w-full px-2 py-1.5 text-xs rounded-xl"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-[11px] opacity-60">HP 下限</label>
                      <input
                        type="number"
                        value={selected.hpMin}
                        onChange={(e) =>
                          updateEnemy(selected.id, {
                            hpMin: Number(e.target.value) || 1,
                          })
                        }
                        className="liquid-input w-full px-2 py-1.5 text-xs rounded-xl text-center"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-[11px] opacity-60">HP 上限</label>
                      <input
                        type="number"
                        value={selected.hpMax}
                        onChange={(e) =>
                          updateEnemy(selected.id, {
                            hpMax: Number(e.target.value) || 1,
                          })
                        }
                        className="liquid-input w-full px-2 py-1.5 text-xs rounded-xl text-center"
                      />
                    </div>
                  </div>

                  <div className="space-y-1">
                    <label className="text-[11px] opacity-60">被动特性 / 阶段机制</label>
                    <textarea
                      rows={2}
                      value={selected.passives}
                      onChange={(e) =>
                        updateEnemy(selected.id, { passives: e.target.value })
                      }
                      placeholder="例如：金属外壳、半血狂暴转阶段..."
                      className="liquid-input w-full px-3 py-2 text-xs rounded-xl resize-y"
                    />
                  </div>

                  {/* Intents */}
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold flex items-center gap-1.5">
                        <Swords className="w-3.5 h-3.5 text-rose-400" />
                        意图行动序列
                      </span>
                      <GlassButton
                        size="xs"
                        variant="primary"
                        onClick={() => addEnemyIntent(selected.id)}
                      >
                        <Plus className="w-3 h-3" />
                        新增意图
                      </GlassButton>
                    </div>

                    {selected.intents.map((intent) => (
                      <div
                        key={intent.id}
                        className="p-3 rounded-2xl bg-black/20 border border-[var(--cf-border)] space-y-2"
                      >
                        <div className="flex items-center gap-1.5">
                          <select
                            value={intent.type}
                            onChange={(e) =>
                              updateEnemyIntent(selected.id, intent.id, {
                                type: e.target.value as IntentType,
                              })
                            }
                            className="liquid-input px-2 py-1 text-[11px] rounded-lg cursor-pointer"
                          >
                            {(Object.keys(INTENT_META) as IntentType[]).map(
                              (k) => (
                                <option key={k} value={k}>
                                  {INTENT_META[k].label}
                                </option>
                              )
                            )}
                          </select>
                          <input
                            value={intent.name}
                            onChange={(e) =>
                              updateEnemyIntent(selected.id, intent.id, {
                                name: e.target.value,
                              })
                            }
                            placeholder="招式名称"
                            className="liquid-input flex-1 px-2 py-1 text-xs font-semibold rounded-lg"
                          />
                          <button
                            onClick={() =>
                              deleteEnemyIntent(selected.id, intent.id)
                            }
                            className="p-1 opacity-55 hover:text-rose-400 cursor-pointer"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>

                        <div className="grid grid-cols-3 gap-1.5">
                          <input
                            type="number"
                            value={intent.value ?? ''}
                            onChange={(e) =>
                              updateEnemyIntent(selected.id, intent.id, {
                                value: e.target.value
                                  ? Number(e.target.value)
                                  : undefined,
                              })
                            }
                            placeholder="数值"
                            className="liquid-input px-2 py-1 text-xs rounded-lg text-center"
                          />
                          <input
                            type="number"
                            value={intent.hits ?? ''}
                            onChange={(e) =>
                              updateEnemyIntent(selected.id, intent.id, {
                                hits: e.target.value
                                  ? Number(e.target.value)
                                  : undefined,
                              })
                            }
                            placeholder="段数"
                            className="liquid-input px-2 py-1 text-xs rounded-lg text-center"
                          />
                          <input
                            value={intent.patternNote ?? ''}
                            onChange={(e) =>
                              updateEnemyIntent(selected.id, intent.id, {
                                patternNote: e.target.value,
                              })
                            }
                            placeholder="循环/概率"
                            className="liquid-input px-2 py-1 text-[11px] rounded-lg"
                          />
                        </div>

                        <input
                          value={intent.description}
                          onChange={(e) =>
                            updateEnemyIntent(selected.id, intent.id, {
                              description: e.target.value,
                            })
                          }
                          placeholder="意图效果说明..."
                          className="liquid-input w-full px-2.5 py-1 text-xs rounded-lg"
                        />
                      </div>
                    ))}
                  </div>

                  <div className="space-y-1">
                    <label className="text-[11px] opacity-60 flex items-center gap-1">
                      <Sparkles className="w-3 h-3" />
                      掉落与战利品
                    </label>
                    <input
                      value={selected.drops}
                      onChange={(e) =>
                        updateEnemy(selected.id, { drops: e.target.value })
                      }
                      placeholder="例如：金币、专属素材、遗物..."
                      className="liquid-input w-full px-3 py-1.5 text-xs rounded-xl"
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
