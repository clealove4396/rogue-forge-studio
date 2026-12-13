import React, { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowLeft,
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
import { EventFlowCanvas } from './EventFlowCanvas';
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
    addLinkedEventStage,
    updateEventStage,
    deleteEventStage,
    autoLayoutEventStages,
    addEventChoice,
    updateEventChoice,
    deleteEventChoice,
  } = useCardStore();

  const [search, setSearch] = useState('');
  const [catFilter, setCatFilter] = useState<'all' | EventCategory>('all');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [selectedStageId, setSelectedStageId] = useState<string | null>(null);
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

  useEffect(() => {
    if (!selected) {
      setSelectedStageId(null);
      return;
    }
    if (
      !selectedStageId ||
      !selected.stages.some((s) => s.id === selectedStageId)
    ) {
      setSelectedStageId(selected.stages[0]?.id ?? null);
    }
  }, [selected, selectedStageId]);

  const activeStage = useMemo(
    () =>
      selected?.stages.find((s) => s.id === selectedStageId) ??
      selected?.stages[0] ??
      null,
    [selected, selectedStageId]
  );

  const handleAutoLayout = () => {
    if (!selected) return;
    autoLayoutEventStages(selected.id);
  };

  /* ================= Mode B: Full Visual Node-Graph Editor ================= */
  if (selected) {
    return (
      <div className="h-full flex flex-col overflow-hidden px-4 pb-4 pt-1 gap-2.5">
        {/* Event Editor Top Bar */}
        <div className="flex items-center justify-between gap-2 flex-wrap shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <GlassButton
              size="xs"
              onClick={() => {
                setSelectedId(null);
                setSketchOpen(false);
              }}
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              返回事件列表
            </GlassButton>
            <input
              value={selected.title}
              onChange={(e) =>
                updateEvent(selected.id, { title: e.target.value })
              }
              className="bg-transparent text-sm font-bold outline-none border-b border-transparent focus:border-[var(--cf-accent-1)] w-48 sm:w-64 truncate"
              placeholder="事件标题..."
            />
            <span className="text-[11px] opacity-55">
              {selected.stages.length} 个节点
            </span>
          </div>

          <div className="flex items-center gap-1.5">
            <GlassButton
              size="xs"
              variant={sketchOpen ? 'primary' : 'default'}
              onClick={() => setSketchOpen((v) => !v)}
            >
              <Paintbrush className="w-3 h-3" />
              事件插图
            </GlassButton>
            {selected.artDataUrl && (
              <GlassButton
                size="xs"
                onClick={() =>
                  updateEvent(selected.id, { artDataUrl: undefined })
                }
              >
                清图
              </GlassButton>
            )}
            <GlassButton
              size="xs"
              onClick={() => {
                const copyId = duplicateEvent(selected.id);
                if (copyId) setSelectedId(copyId);
              }}
            >
              <Copy className="w-3 h-3" />
              复制
            </GlassButton>
            <GlassButton
              size="xs"
              variant="danger"
              onClick={() => {
                deleteEvent(selected.id);
                setSelectedId(null);
              }}
            >
              <Trash2 className="w-3 h-3" />
              删除
            </GlassButton>
          </div>
        </div>

        {/* Left: Interactive Node-Graph Canvas | Right: Node Inspector */}
        <div className="flex-1 min-h-0 flex gap-3 overflow-hidden">
          <div className="flex-1 min-w-0 h-full">
            <EventFlowCanvas
              key={selected.id}
              event={selected}
              selectedStageId={activeStage?.id ?? null}
              onSelectStage={setSelectedStageId}
              onMoveStage={(stageId, x, y) =>
                updateEventStage(selected.id, stageId, { x, y })
              }
              onAddStage={(pos) => {
                const newId = addEventStage(selected.id, pos);
                setSelectedStageId(newId);
              }}
              onAddLinkedStage={(fromStageId, choiceId, pos) => {
                const newId = addLinkedEventStage(
                  selected.id,
                  fromStageId,
                  choiceId,
                  pos
                );
                setSelectedStageId(newId);
              }}
              onConnectChoice={(fromStageId, choiceId, targetStageId) =>
                updateEventChoice(selected.id, fromStageId, choiceId, {
                  outcomeType: 'next_stage',
                  nextStageId: targetStageId,
                })
              }
              onDisconnectChoice={(fromStageId, choiceId) => {
                const stg = selected.stages.find((s) => s.id === fromStageId);
                const ch = stg?.choices.find((c) => c.id === choiceId);
                updateEventChoice(selected.id, fromStageId, choiceId, {
                  nextStageId: undefined,
                  ...(ch?.outcomeType === 'next_stage'
                    ? { outcomeType: 'reward' }
                    : {}),
                });
              }}
              onAddChoice={(stageId) => {
                addEventChoice(selected.id, stageId);
                setSelectedStageId(stageId);
              }}
              onDeleteStage={(stageId) => deleteEventStage(selected.id, stageId)}
              onAutoLayout={handleAutoLayout}
            />
          </div>

          {/* Right Node & Event Inspector */}
          <motion.aside
            initial={{ opacity: 0, x: 24 }}
            animate={{ opacity: 1, x: 0 }}
            transition={IOS_SHEET}
            className="w-full sm:w-[390px] lg:w-[420px] shrink-0 h-full"
          >
            <GlassPanel
              sheen={false}
              className="h-full rounded-[26px] flex flex-col overflow-hidden"
            >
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

                {/* Event Meta */}
                <div className="space-y-2 pb-3 border-b border-[var(--cf-border)]">
                  <div className="grid grid-cols-2 gap-2">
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
                      <label className="text-[11px] opacity-60">出现章节</label>
                      <input
                        value={selected.act}
                        onChange={(e) =>
                          updateEvent(selected.id, { act: e.target.value })
                        }
                        placeholder="如：第一章"
                        className="liquid-input w-full px-2.5 py-1.5 text-xs rounded-xl"
                      />
                    </div>
                  </div>
                  <textarea
                    rows={2}
                    value={selected.background}
                    onChange={(e) =>
                      updateEvent(selected.id, { background: e.target.value })
                    }
                    placeholder="事件背景设定..."
                    className="liquid-input w-full px-2.5 py-1.5 text-xs rounded-xl resize-y"
                  />
                </div>

                {/* Selected Stage Node Editor */}
                {activeStage && (
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold">
                        当前选中节点：{activeStage.title}
                      </span>
                      <GlassButton
                        size="xs"
                        variant="primary"
                        onClick={() =>
                          addEventChoice(selected.id, activeStage.id)
                        }
                      >
                        <Plus className="w-3 h-3" />
                        新增选项
                      </GlassButton>
                    </div>

                    <input
                      value={activeStage.title}
                      onChange={(e) =>
                        updateEventStage(selected.id, activeStage.id, {
                          title: e.target.value,
                        })
                      }
                      placeholder="节点标题（如：Step 1：抉择）"
                      className="liquid-input w-full px-2.5 py-1.5 text-xs font-semibold rounded-xl"
                    />

                    <input
                      value={activeStage.triggerCondition ?? ''}
                      onChange={(e) =>
                        updateEventStage(selected.id, activeStage.id, {
                          triggerCondition: e.target.value,
                        })
                      }
                      placeholder="触发条件（如：前置标记 / 持有遗物）"
                      className="liquid-input w-full px-2.5 py-1.5 text-[11px] rounded-xl"
                    />

                    <textarea
                      rows={2}
                      value={activeStage.description}
                      onChange={(e) =>
                        updateEventStage(selected.id, activeStage.id, {
                          description: e.target.value,
                        })
                      }
                      placeholder="节点剧情与提示文案..."
                      className="liquid-input w-full px-2.5 py-1.5 text-xs rounded-xl resize-y"
                    />

                    {/* Choices of Selected Node */}
                    <div className="space-y-2">
                      {activeStage.choices.map((ch) => (
                        <div
                          key={ch.id}
                          className="p-2.5 rounded-2xl bg-black/20 border border-[var(--cf-border)] space-y-1.5 text-xs"
                        >
                          <div className="flex items-center gap-1.5">
                            <input
                              value={ch.label}
                              onChange={(e) =>
                                updateEventChoice(
                                  selected.id,
                                  activeStage.id,
                                  ch.id,
                                  { label: e.target.value }
                                )
                              }
                              placeholder="选项标题"
                              className="liquid-input flex-1 px-2 py-1 text-xs font-medium rounded-lg"
                            />
                            <select
                              value={ch.outcomeType}
                              onChange={(e) => {
                                const nextType = e.target
                                  .value as EventOutcomeType;
                                updateEventChoice(
                                  selected.id,
                                  activeStage.id,
                                  ch.id,
                                  {
                                    outcomeType: nextType,
                                    ...(nextType !== 'next_stage'
                                      ? { nextStageId: undefined }
                                      : {}),
                                  }
                                );
                              }}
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
                                  activeStage.id,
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
                                  activeStage.id,
                                  ch.id,
                                  { condition: e.target.value }
                                )
                              }
                              placeholder="条件 / 阈值"
                              className="liquid-input px-2 py-1 text-[11px] rounded-lg"
                            />
                            <input
                              value={ch.cost ?? ''}
                              onChange={(e) =>
                                updateEventChoice(
                                  selected.id,
                                  activeStage.id,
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
                                  activeStage.id,
                                  ch.id,
                                  { reward: e.target.value }
                                )
                              }
                              placeholder="收益 / 结算"
                              className="liquid-input px-2 py-1 text-[11px] rounded-lg"
                            />
                            {ch.outcomeType === 'battle' ? (
                              <select
                                value={ch.battleEnemyId ?? ''}
                                onChange={(e) =>
                                  updateEventChoice(
                                    selected.id,
                                    activeStage.id,
                                    ch.id,
                                    { battleEnemyId: e.target.value }
                                  )
                                }
                                className="liquid-input px-2 py-1 text-[11px] rounded-lg cursor-pointer"
                              >
                                <option value="">关联敌人</option>
                                {project.enemies.map((en) => (
                                  <option key={en.id} value={en.id}>
                                    {en.name}
                                  </option>
                                ))}
                              </select>
                            ) : (
                              <select
                                value={ch.nextStageId ?? ''}
                                onChange={(e) => {
                                  const targetId = e.target.value || undefined;
                                  updateEventChoice(
                                    selected.id,
                                    activeStage.id,
                                    ch.id,
                                    {
                                      nextStageId: targetId,
                                      outcomeType: targetId
                                        ? 'next_stage'
                                        : ch.outcomeType === 'next_stage'
                                          ? 'reward'
                                          : ch.outcomeType,
                                    }
                                  );
                                }}
                                className="liquid-input px-2 py-1 text-[11px] rounded-lg cursor-pointer"
                              >
                                <option value="">连向节点（或画布拖线）</option>
                                {selected.stages
                                  .filter((s) => s.id !== activeStage.id)
                                  .map((s) => (
                                    <option key={s.id} value={s.id}>
                                      → {s.title}
                                    </option>
                                  ))}
                              </select>
                            )}
                          </div>

                          <input
                            value={ch.flagSet ?? ''}
                            onChange={(e) =>
                              updateEventChoice(
                                selected.id,
                                activeStage.id,
                                ch.id,
                                { flagSet: e.target.value }
                              )
                            }
                            placeholder="路线标记（可选，如：route=peaceful）"
                            className="liquid-input w-full px-2 py-1 text-[11px] rounded-lg"
                          />
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </GlassPanel>
          </motion.aside>
        </div>
      </div>
    );
  }

  /* ================= Mode A: Expanded Event Cards Gallery ================= */
  return (
    <div className="h-full flex flex-col overflow-hidden">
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

      <div className="flex-1 overflow-y-auto px-4 pb-8 pt-1">
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5">
          <AnimatePresence mode="popLayout">
            {filtered.map((evt) => {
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
                  className="liquid-glass rounded-3xl p-4 cursor-pointer space-y-3 transition-all hover:ring-1 hover:ring-[var(--cf-accent-1)]"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span
                          className={`text-[10px] px-2 py-0.5 rounded-full font-medium ${
                            evt.category === 'chain'
                              ? 'bg-violet-500/25 text-violet-200'
                              : 'bg-sky-500/20 text-sky-300'
                          }`}
                        >
                          {evt.category === 'chain'
                            ? `节点流 · ${evt.stages.length} 阶段`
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
                      {totalChoices} 分支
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
                    {evt.background || '点击进入可视化节点连线画布编辑分支'}
                  </p>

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
                  </div>
                </motion.div>
              );
            })}
          </AnimatePresence>
        </div>
      </div>
    </div>
  );
};
