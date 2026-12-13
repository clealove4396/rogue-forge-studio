import React, { useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Copy,
  GitBranch,
  Paintbrush,
  Plus,
  Search,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import {
  type EventGeneratorPreset,
  useCardStore,
} from '../store/useCardStore';
import { EventCategory, EventOutcomeType } from '../types/card';
import { ArtSketchPad } from './ArtSketchPad';
import {
  GlassButton,
  GlassPanel,
  IOS_SHEET,
  IOS_SPRING,
} from './LiquidGlass';

const OUTCOME_LABELS: Record<EventOutcomeType, string> = {
  reward: '获得收益',
  battle: '触发战斗',
  leave: '和平离开',
  next_stage: '推进下一阶段',
  branch_end: '支线结束',
};

const GENERATOR_PRESETS: Array<{ id: EventGeneratorPreset; label: string }> = [
  { id: 'single-trade', label: '献祭交易' },
  { id: 'chain-2', label: '两阶段因果' },
  { id: 'chain-3', label: '三阶段神迹' },
  { id: 'elite-ambush', label: '精英遭遇' },
];

export const EventsWorkspace: React.FC = () => {
  const {
    project,
    addEvent,
    generateEventFromPreset,
    duplicateEvent,
    updateEvent,
    deleteEvent,
    addEventStage,
    updateEventStage,
    deleteEventStage,
    addEventChoice,
    updateEventChoice,
    deleteEventChoice,
  } = useCardStore();

  const [search, setSearch] = useState('');
  const [catFilter, setCatFilter] = useState<'all' | EventCategory>('all');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [sketchOpen, setSketchOpen] = useState(false);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return project.events.filter((e) => {
      if (catFilter !== 'all' && e.category !== catFilter) return false;
      if (q) {
        const hit =
          e.title.toLowerCase().includes(q) ||
          e.background.toLowerCase().includes(q) ||
          e.tags.some((t) => t.toLowerCase().includes(q));
        if (!hit) return false;
      }
      return true;
    });
  }, [project.events, search, catFilter]);

  const selected = useMemo(
    () => project.events.find((e) => e.id === selectedId) ?? null,
    [project.events, selectedId]
  );

  return (
    <div className="h-full flex flex-col overflow-hidden">
      {/* Sub-header: Filter + One-click Event Generator */}
      <div className="px-5 pb-2 flex items-center flex-wrap gap-2 shrink-0">
        <div className="relative w-44">
          <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 opacity-45" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="搜索事件..."
            className="liquid-input w-full pl-8 pr-3 py-1 text-xs rounded-full"
          />
        </div>

        <div className="inline-flex items-center p-0.5 rounded-full bg-black/15 border border-[var(--cf-border)] text-[11px]">
          {(
            [
              ['all', '全部'],
              ['single', '单阶段'],
              ['chain', '多阶段连锁'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              onClick={() => setCatFilter(id)}
              className={`px-2.5 py-0.5 rounded-full cursor-pointer transition-colors ${
                catFilter === id ? 'liquid-active-chip font-medium' : 'opacity-65 hover:opacity-100'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {/* Event Generator Presets */}
        <div className="flex items-center flex-wrap gap-1.5 ml-auto">
          <span className="text-[11px] opacity-60 inline-flex items-center gap-1">
            <Sparkles className="w-3 h-3" />
            快速生成：
          </span>
          {GENERATOR_PRESETS.map((p) => (
            <GlassButton
              key={p.id}
              size="xs"
              onClick={() => {
                const id = generateEventFromPreset(p.id);
                setSelectedId(id);
              }}
            >
              + {p.label}
            </GlassButton>
          ))}
          <GlassButton
            size="xs"
            variant="primary"
            onClick={() => {
              const id = addEvent();
              setSelectedId(id);
            }}
          >
            <Plus className="w-3.5 h-3.5" />
            空白事件
          </GlassButton>
        </div>
      </div>

      {/* Main Content: Expanded Event Cards + Right Drawer */}
      <div className="flex-1 min-h-0 flex overflow-hidden">
        <div className="flex-1 overflow-y-auto px-4 pb-8 pt-1">
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5">
            <AnimatePresence mode="popLayout">
              {filtered.map((evt) => {
                const isSelected = evt.id === selectedId;
                const totalChoices = evt.stages.reduce(
                  (sum, s) => sum + s.choices.length,
                  0
                );
                return (
                  <motion.div
                    key={evt.id}
                    layout
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, scale: 0.94 }}
                    whileHover={{ y: -3 }}
                    transition={IOS_SPRING}
                    onClick={() => {
                      setSelectedId(evt.id);
                      setSketchOpen(false);
                    }}
                    className={`liquid-glass rounded-3xl p-4 cursor-pointer space-y-3 transition-all ${
                      isSelected ? 'ring-2 ring-[var(--cf-accent-1)]' : ''
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span
                            className={`text-[10px] px-2 py-0.5 rounded-full font-medium ${
                              evt.category === 'chain'
                                ? 'bg-violet-500/25 text-violet-200'
                                : 'bg-pink-500/20 text-pink-200'
                            }`}
                          >
                            {evt.category === 'chain'
                              ? `连锁 · ${evt.stages.length} 阶段`
                              : '单阶段遭遇'}
                          </span>
                          <span className="text-[11px] opacity-55">{evt.act}</span>
                        </div>
                        <h3 className="text-sm font-bold mt-1.5 truncate">
                          {evt.title || '未命名事件'}
                        </h3>
                      </div>
                      <span className="text-[11px] opacity-55 shrink-0 inline-flex items-center gap-1">
                        <GitBranch className="w-3 h-3" />
                        {totalChoices} 选项
                      </span>
                    </div>

                    {evt.artDataUrl && (
                      <img
                        src={evt.artDataUrl}
                        alt={evt.title}
                        className="w-full h-28 object-cover rounded-2xl border border-white/10"
                      />
                    )}

                    <p className="text-xs opacity-70 line-clamp-2 leading-relaxed">
                      {evt.background || '暂无背景设定'}
                    </p>

                    {/* Mini Stage Flow Preview */}
                    <div className="space-y-1.5 pt-1">
                      {evt.stages.slice(0, 3).map((stg, idx) => (
                        <div
                          key={stg.id}
                          className="px-2.5 py-1.5 rounded-xl bg-black/20 text-[11px] space-y-1"
                        >
                          <div className="font-semibold opacity-90 truncate">
                            {stg.title || `Step ${idx + 1}`}
                          </div>
                          <div className="flex flex-wrap gap-1">
                            {stg.choices.map((ch) => (
                              <span
                                key={ch.id}
                                className="px-1.5 py-0.2 rounded-md bg-white/8 opacity-75 text-[10px]"
                              >
                                {ch.label}
                              </span>
                            ))}
                          </div>
                        </div>
                      ))}
                      {evt.stages.length > 3 && (
                        <div className="text-[10px] opacity-50 pl-1">
                          + 其余 {evt.stages.length - 3} 个阶段...
                        </div>
                      )}
                    </div>
                  </motion.div>
                );
              })}
            </AnimatePresence>
          </div>
        </div>

        {/* Right Event Editor Drawer */}
        <AnimatePresence>
          {selected && (
            <motion.aside
              initial={{ opacity: 0, x: 44 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: 44 }}
              transition={IOS_SHEET}
              className="w-full sm:w-[460px] lg:w-[500px] shrink-0 h-full pr-4 pb-4 pt-1"
            >
              <GlassPanel
                sheen={false}
                className="h-full rounded-[28px] flex flex-col overflow-hidden"
              >
                <div className="px-4 py-3 border-b border-[var(--cf-border)] flex items-center justify-between gap-2">
                  <input
                    value={selected.title}
                    onChange={(e) =>
                      updateEvent(selected.id, { title: e.target.value })
                    }
                    placeholder="事件标题..."
                    className="bg-transparent text-sm font-bold outline-none flex-1 min-w-0"
                  />
                  <div className="flex items-center gap-1 shrink-0">
                    <GlassButton
                      size="xs"
                      variant={sketchOpen ? 'primary' : 'ghost'}
                      onClick={() => setSketchOpen((v) => !v)}
                    >
                      <Paintbrush className="w-3 h-3" />
                      插图
                    </GlassButton>
                    {selected.artDataUrl && (
                      <GlassButton
                        size="xs"
                        variant="ghost"
                        onClick={() =>
                          updateEvent(selected.id, { artDataUrl: undefined })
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
                        const copyId = duplicateEvent(selected.id);
                        if (copyId) setSelectedId(copyId);
                      }}
                    >
                      <Copy className="w-3.5 h-3.5" />
                    </GlassButton>
                    <GlassButton
                      size="xs"
                      variant="ghost"
                      onClick={() => {
                        deleteEvent(selected.id);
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
                        updateEvent(selected.id, { artDataUrl: url })
                      }
                      onClose={() => setSketchOpen(false)}
                    />
                  )}

                  <div className="grid grid-cols-2 gap-2.5">
                    <div className="space-y-1">
                      <label className="text-[11px] opacity-60">事件类型</label>
                      <select
                        value={selected.category}
                        onChange={(e) =>
                          updateEvent(selected.id, {
                            category: e.target.value as EventCategory,
                          })
                        }
                        className="liquid-input w-full px-2.5 py-1.5 text-xs rounded-xl cursor-pointer"
                      >
                        <option value="single">单阶段遭遇</option>
                        <option value="chain">多阶段连锁奇遇</option>
                      </select>
                    </div>
                    <div className="space-y-1">
                      <label className="text-[11px] opacity-60">出现章节 / 区域</label>
                      <input
                        value={selected.act}
                        onChange={(e) =>
                          updateEvent(selected.id, { act: e.target.value })
                        }
                        placeholder="如：第一章 / 全章节"
                        className="liquid-input w-full px-2.5 py-1.5 text-xs rounded-xl"
                      />
                    </div>
                  </div>

                  <div className="space-y-1">
                    <label className="text-[11px] opacity-60">背景设定</label>
                    <textarea
                      rows={2}
                      value={selected.background}
                      onChange={(e) =>
                        updateEvent(selected.id, { background: e.target.value })
                      }
                      placeholder="描述该事件的背景故事与氛围..."
                      className="liquid-input w-full px-3 py-2 text-xs rounded-xl resize-y"
                    />
                  </div>

                  {/* Stages & Branch Choices */}
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold">
                        阶段与分支流程（{selected.stages.length} 阶段）
                      </span>
                      <GlassButton
                        size="xs"
                        variant="primary"
                        onClick={() => addEventStage(selected.id)}
                      >
                        <Plus className="w-3 h-3" />
                        新增阶段
                      </GlassButton>
                    </div>

                    {selected.stages.map((stage, sIdx) => (
                      <div
                        key={stage.id}
                        className="p-3 rounded-2xl bg-black/20 border border-[var(--cf-border)] space-y-2.5"
                      >
                        <div className="flex items-center gap-2">
                          <input
                            value={stage.title}
                            onChange={(e) =>
                              updateEventStage(selected.id, stage.id, {
                                title: e.target.value,
                              })
                            }
                            placeholder={`Step ${sIdx + 1} 标题`}
                            className="liquid-input flex-1 px-2.5 py-1 text-xs font-semibold rounded-lg"
                          />
                          {selected.stages.length > 1 && (
                            <button
                              onClick={() =>
                                deleteEventStage(selected.id, stage.id)
                              }
                              className="p-1 text-rose-400 hover:bg-rose-500/15 rounded-lg cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>

                        <input
                          value={stage.triggerCondition ?? ''}
                          onChange={(e) =>
                            updateEventStage(selected.id, stage.id, {
                              triggerCondition: e.target.value,
                            })
                          }
                          placeholder="触发条件（如：前置选择援助 / 持有指定遗物）"
                          className="liquid-input w-full px-2.5 py-1 text-[11px] rounded-lg"
                        />

                        <textarea
                          rows={2}
                          value={stage.description}
                          onChange={(e) =>
                            updateEventStage(selected.id, stage.id, {
                              description: e.target.value,
                            })
                          }
                          placeholder="阶段剧情与提示文案..."
                          className="liquid-input w-full px-2.5 py-1.5 text-xs rounded-lg resize-y"
                        />

                        {/* Choices */}
                        <div className="space-y-2 pt-1">
                          <div className="flex items-center justify-between text-[11px] opacity-70">
                            <span>选项分支</span>
                            <button
                              onClick={() =>
                                addEventChoice(selected.id, stage.id)
                              }
                              className="text-[var(--cf-accent-1)] hover:underline cursor-pointer"
                            >
                              + 添加选项
                            </button>
                          </div>

                          {stage.choices.map((ch) => (
                            <div
                              key={ch.id}
                              className="p-2.5 rounded-xl bg-white/[0.05] border border-[var(--cf-border)] space-y-1.5 text-xs"
                            >
                              <div className="flex items-center gap-1.5">
                                <input
                                  value={ch.label}
                                  onChange={(e) =>
                                    updateEventChoice(
                                      selected.id,
                                      stage.id,
                                      ch.id,
                                      { label: e.target.value }
                                    )
                                  }
                                  placeholder="选项标题"
                                  className="liquid-input flex-1 px-2 py-1 text-xs font-medium rounded-lg"
                                />
                                <select
                                  value={ch.outcomeType}
                                  onChange={(e) =>
                                    updateEventChoice(
                                      selected.id,
                                      stage.id,
                                      ch.id,
                                      {
                                        outcomeType: e.target
                                          .value as EventOutcomeType,
                                      }
                                    )
                                  }
                                  className="liquid-input px-2 py-1 text-[11px] rounded-lg cursor-pointer"
                                >
                                  {(
                                    Object.keys(
                                      OUTCOME_LABELS
                                    ) as EventOutcomeType[]
                                  ).map((k) => (
                                    <option key={k} value={k}>
                                      {OUTCOME_LABELS[k]}
                                    </option>
                                  ))}
                                </select>
                                <button
                                  onClick={() =>
                                    deleteEventChoice(
                                      selected.id,
                                      stage.id,
                                      ch.id
                                    )
                                  }
                                  className="p-1 opacity-55 hover:text-rose-400 cursor-pointer"
                                >
                                  <X className="w-3.5 h-3.5" />
                                </button>
                              </div>

                              <div className="grid grid-cols-2 gap-1.5">
                                <input
                                  value={ch.condition ?? ''}
                                  onChange={(e) =>
                                    updateEventChoice(
                                      selected.id,
                                      stage.id,
                                      ch.id,
                                      { condition: e.target.value }
                                    )
                                  }
                                  placeholder="条件 / 阈值（可选）"
                                  className="liquid-input px-2 py-1 text-[11px] rounded-lg"
                                />
                                <input
                                  value={ch.cost ?? ''}
                                  onChange={(e) =>
                                    updateEventChoice(
                                      selected.id,
                                      stage.id,
                                      ch.id,
                                      { cost: e.target.value }
                                    )
                                  }
                                  placeholder="代价（如：-10生命）"
                                  className="liquid-input px-2 py-1 text-[11px] rounded-lg"
                                />
                              </div>

                              <div className="grid grid-cols-2 gap-1.5">
                                <input
                                  value={ch.reward ?? ''}
                                  onChange={(e) =>
                                    updateEventChoice(
                                      selected.id,
                                      stage.id,
                                      ch.id,
                                      { reward: e.target.value }
                                    )
                                  }
                                  placeholder="收益 / 结算效果"
                                  className="liquid-input px-2 py-1 text-[11px] rounded-lg"
                                />
                                {ch.outcomeType === 'battle' ? (
                                  <select
                                    value={ch.battleEnemyId ?? ''}
                                    onChange={(e) =>
                                      updateEventChoice(
                                        selected.id,
                                        stage.id,
                                        ch.id,
                                        { battleEnemyId: e.target.value }
                                      )
                                    }
                                    className="liquid-input px-2 py-1 text-[11px] rounded-lg cursor-pointer"
                                  >
                                    <option value="">关联敌人（可选）</option>
                                    {project.enemies.map((en) => (
                                      <option key={en.id} value={en.id}>
                                        {en.name}
                                      </option>
                                    ))}
                                  </select>
                                ) : ch.outcomeType === 'next_stage' ? (
                                  <select
                                    value={ch.nextStageId ?? ''}
                                    onChange={(e) =>
                                      updateEventChoice(
                                        selected.id,
                                        stage.id,
                                        ch.id,
                                        { nextStageId: e.target.value }
                                      )
                                    }
                                    className="liquid-input px-2 py-1 text-[11px] rounded-lg cursor-pointer"
                                  >
                                    <option value="">跳转目标阶段（可选）</option>
                                    {selected.stages
                                      .filter((s) => s.id !== stage.id)
                                      .map((s) => (
                                        <option key={s.id} value={s.id}>
                                          → {s.title}
                                        </option>
                                      ))}
                                  </select>
                                ) : (
                                  <input
                                    value={ch.flagSet ?? ''}
                                    onChange={(e) =>
                                      updateEventChoice(
                                        selected.id,
                                        stage.id,
                                        ch.id,
                                        { flagSet: e.target.value }
                                      )
                                    }
                                    placeholder="路线标记（如：route=A）"
                                    className="liquid-input px-2 py-1 text-[11px] rounded-lg"
                                  />
                                )}
                              </div>
                              {ch.outcomeType === 'next_stage' && (
                                <input
                                  value={ch.flagSet ?? ''}
                                  onChange={(e) =>
                                    updateEventChoice(
                                      selected.id,
                                      stage.id,
                                      ch.id,
                                      { flagSet: e.target.value }
                                    )
                                  }
                                  placeholder="附带路线标记（可选，如：route=peaceful）"
                                  className="liquid-input w-full px-2 py-1 text-[11px] rounded-lg"
                                />
                              )}
                            </div>
                          ))}
                        </div>
                      </div>
                    ))}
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
