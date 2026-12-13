import React, { useMemo, useRef, useState } from 'react';
import { LayoutGrid, Plus, Trash2, Unlink } from 'lucide-react';
import { EventOutcomeType, EventStage, GameEvent } from '../types/card';
import { GlassButton } from './LiquidGlass';

const NODE_W = 258;
const HEADER_H = 44;
const DESC_H = 46;
const CHOICE_H = 34;

const OUTCOME_COLORS: Record<EventOutcomeType, string> = {
  reward: '#10b981',
  battle: '#f43f5e',
  leave: '#94a3b8',
  next_stage: '#3794ff',
  branch_end: '#f59e0b',
};

interface EventFlowCanvasProps {
  event: GameEvent;
  selectedStageId: string | null;
  onSelectStage: (stageId: string) => void;
  onMoveStage: (stageId: string, x: number, y: number) => void;
  onAddStage: (pos?: { x: number; y: number }) => void;
  onAddLinkedStage: (
    fromStageId: string,
    choiceId: string,
    pos: { x: number; y: number }
  ) => void;
  onConnectChoice: (
    fromStageId: string,
    choiceId: string,
    targetStageId: string
  ) => void;
  onDisconnectChoice: (fromStageId: string, choiceId: string) => void;
  onAddChoice: (stageId: string) => void;
  onDeleteStage: (stageId: string) => void;
  onAutoLayout: () => void;
}

function getStagePos(stage: EventStage, idx: number): { x: number; y: number } {
  return {
    x: stage.x ?? 48 + idx * 320,
    y: stage.y ?? 56 + (idx % 2) * 120,
  };
}

function getChoicePortPos(
  stage: EventStage,
  stageIdx: number,
  choiceIdx: number
): { x: number; y: number } {
  const pos = getStagePos(stage, stageIdx);
  return {
    x: pos.x + NODE_W,
    y: pos.y + HEADER_H + DESC_H + choiceIdx * CHOICE_H + CHOICE_H / 2,
  };
}

function getStageInputPos(stage: EventStage, idx: number): { x: number; y: number } {
  const pos = getStagePos(stage, idx);
  return { x: pos.x, y: pos.y + 26 };
}

function makeBezierPath(x1: number, y1: number, x2: number, y2: number): string {
  const dx = Math.max(60, Math.abs(x2 - x1) * 0.52);
  return `M ${x1} ${y1} C ${x1 + dx} ${y1}, ${x2 - dx} ${y2}, ${x2} ${y2}`;
}

export const EventFlowCanvas: React.FC<EventFlowCanvasProps> = ({
  event,
  selectedStageId,
  onSelectStage,
  onMoveStage,
  onAddStage,
  onAddLinkedStage,
  onConnectChoice,
  onDisconnectChoice,
  onAddChoice,
  onDeleteStage,
  onAutoLayout,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [panning, setPanning] = useState<{
    startX: number;
    startY: number;
    origPanX: number;
    origPanY: number;
  } | null>(null);

  const [draggingNode, setDraggingNode] = useState<{
    stageId: string;
    startClientX: number;
    startClientY: number;
    origX: number;
    origY: number;
  } | null>(null);

  const [connecting, setConnecting] = useState<{
    fromStageId: string;
    choiceId: string;
    startX: number;
    startY: number;
    curX: number;
    curY: number;
  } | null>(null);

  const stageIndexMap = useMemo(
    () => new Map(event.stages.map((s, i) => [s.id, { stage: s, idx: i }])),
    [event.stages]
  );

  const clientToCanvas = (clientX: number, clientY: number) => {
    const rect = containerRef.current?.getBoundingClientRect();
    if (!rect) return { x: 0, y: 0 };
    return {
      x: clientX - rect.left - pan.x,
      y: clientY - rect.top - pan.y,
    };
  };

  const handleCanvasPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.target !== e.currentTarget) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    setPanning({
      startX: e.clientX,
      startY: e.clientY,
      origPanX: pan.x,
      origPanY: pan.y,
    });
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (panning) {
      setPan({
        x: panning.origPanX + (e.clientX - panning.startX),
        y: panning.origPanY + (e.clientY - panning.startY),
      });
      return;
    }
    if (draggingNode) {
      const nextX = Math.round((draggingNode.origX + (e.clientX - draggingNode.startClientX)) / 8) * 8;
      const nextY = Math.round((draggingNode.origY + (e.clientY - draggingNode.startClientY)) / 8) * 8;
      onMoveStage(draggingNode.stageId, nextX, nextY);
      return;
    }
    if (connecting) {
      const pt = clientToCanvas(e.clientX, e.clientY);
      setConnecting((prev) => (prev ? { ...prev, curX: pt.x, curY: pt.y } : null));
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (panning) setPanning(null);
    if (draggingNode) setDraggingNode(null);

    if (connecting) {
      const pt = clientToCanvas(e.clientX, e.clientY);
      // Check if dropped onto any stage node
      let targetStageId: string | null = null;
      for (let i = 0; i < event.stages.length; i++) {
        const s = event.stages[i];
        if (s.id === connecting.fromStageId) continue;
        const pos = getStagePos(s, i);
        const h = HEADER_H + DESC_H + Math.max(1, s.choices.length) * CHOICE_H + 40;
        if (
          pt.x >= pos.x - 16 &&
          pt.x <= pos.x + NODE_W + 16 &&
          pt.y >= pos.y - 16 &&
          pt.y <= pos.y + h + 16
        ) {
          targetStageId = s.id;
          break;
        }
      }

      if (targetStageId) {
        onConnectChoice(connecting.fromStageId, connecting.choiceId, targetStageId);
      } else {
        const dist = Math.hypot(pt.x - connecting.startX, pt.y - connecting.startY);
        if (dist > 48) {
          onAddLinkedStage(connecting.fromStageId, connecting.choiceId, {
            x: Math.round(pt.x / 8) * 8,
            y: Math.round((pt.y - 26) / 8) * 8,
          });
        }
      }
      setConnecting(null);
    }
  };

  // Compute all active Bezier edges
  const edges = useMemo(() => {
    const list: Array<{
      key: string;
      fromStageId: string;
      choiceId: string;
      x1: number;
      y1: number;
      x2: number;
      y2: number;
      label: string;
    }> = [];

    event.stages.forEach((stage, sIdx) => {
      stage.choices.forEach((ch, cIdx) => {
        if (!ch.nextStageId) return;
        const target = stageIndexMap.get(ch.nextStageId);
        if (!target) return;
        const p1 = getChoicePortPos(stage, sIdx, cIdx);
        const p2 = getStageInputPos(target.stage, target.idx);
        list.push({
          key: `${stage.id}-${ch.id}-${target.stage.id}`,
          fromStageId: stage.id,
          choiceId: ch.id,
          x1: p1.x,
          y1: p1.y,
          x2: p2.x,
          y2: p2.y,
          label: ch.label,
        });
      });
    });
    return list;
  }, [event.stages, stageIndexMap]);

  return (
    <div
      ref={containerRef}
      onPointerDown={handleCanvasPointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      className="relative w-full h-full overflow-hidden rounded-[26px] border border-[var(--cf-border)] bg-black/15 select-none cursor-grab active:cursor-grabbing"
      style={{
        backgroundImage:
          'radial-gradient(rgba(var(--cf-accent-rgb), 0.22) 1px, transparent 1px)',
        backgroundSize: '24px 24px',
        backgroundPosition: `${pan.x}px ${pan.y}px`,
      }}
    >
      {/* Floating Canvas Toolbar */}
      <div className="absolute top-3 left-3 z-20 flex items-center gap-1.5 flex-wrap pointer-events-auto">
        <GlassButton
          size="xs"
          variant="primary"
          onClick={() =>
            onAddStage({
              x: Math.round((-pan.x + 80 + event.stages.length * 44) / 8) * 8,
              y: Math.round((-pan.y + 80 + (event.stages.length % 3) * 48) / 8) * 8,
            })
          }
        >
          <Plus className="w-3.5 h-3.5" />
          新增节点
        </GlassButton>
        <GlassButton size="xs" onClick={onAutoLayout}>
          <LayoutGrid className="w-3 h-3" />
          自动排布
        </GlassButton>
        <span className="text-[11px] opacity-60 px-2 py-1 rounded-full bg-black/20">
          从选项右侧圆点拖线：连到节点或拖到空白处新建分支
        </span>
      </div>

      {/* Transformed Graph Layer */}
      <div
        className="absolute inset-0 pointer-events-none"
        style={{ transform: `translate3d(${pan.x}px, ${pan.y}px, 0)` }}
      >
        {/* SVG Edges Layer */}
        <svg
          className="overflow-visible absolute top-0 left-0 w-1 h-1"
          style={{ zIndex: 5 }}
        >
          <defs>
            <marker
              id="rf-arrow"
              viewBox="0 0 10 10"
              refX="8"
              refY="5"
              markerWidth="6"
              markerHeight="6"
              orient="auto-start-reverse"
            >
              <path d="M 0 1 L 10 5 L 0 9 z" fill="var(--cf-accent-1)" />
            </marker>
          </defs>

          {edges.map((edge) => {
            const d = makeBezierPath(edge.x1, edge.y1, edge.x2, edge.y2);
            const mx = (edge.x1 + edge.x2) / 2;
            const my = (edge.y1 + edge.y2) / 2;
            return (
              <g key={edge.key} className="pointer-events-auto group">
                <path
                  d={d}
                  fill="none"
                  stroke="var(--cf-accent-1)"
                  strokeWidth="2.4"
                  strokeOpacity="0.82"
                  markerEnd="url(#rf-arrow)"
                />
                {/* Disconnect button at edge midpoint */}
                <g
                  transform={`translate(${mx}, ${my})`}
                  onClick={(e) => {
                    e.stopPropagation();
                    onDisconnectChoice(edge.fromStageId, edge.choiceId);
                  }}
                  className="cursor-pointer opacity-70 hover:opacity-100"
                >
                  <circle r="10" fill="#1e1e1e" stroke="var(--cf-accent-1)" strokeWidth="1.5" />
                  <text
                    textAnchor="middle"
                    y="4"
                    fontSize="11"
                    fill="#ffffff"
                    fontWeight="bold"
                  >
                    ×
                  </text>
                </g>
              </g>
            );
          })}

          {/* Live Elastic Preview Wire while dragging */}
          {connecting && (
            <path
              d={makeBezierPath(
                connecting.startX,
                connecting.startY,
                connecting.curX,
                connecting.curY
              )}
              fill="none"
              stroke="var(--cf-accent-1)"
              strokeWidth="2.5"
              strokeDasharray="6 4"
            />
          )}
        </svg>

        {/* Stage Nodes Layer */}
        {event.stages.map((stage, sIdx) => {
          const pos = getStagePos(stage, sIdx);
          const isSelected = stage.id === selectedStageId;

          return (
            <div
              key={stage.id}
              style={{
                width: NODE_W,
                transform: `translate3d(${pos.x}px, ${pos.y}px, 0)`,
                zIndex: isSelected ? 15 : 10,
              }}
              onClick={(e) => {
                e.stopPropagation();
                onSelectStage(stage.id);
              }}
              className={`absolute top-0 left-0 pointer-events-auto liquid-glass rounded-2xl transition-shadow ${
                isSelected ? 'ring-2 ring-[var(--cf-accent-1)]' : ''
              }`}
            >
              {/* Input Port on left */}
              <span
                title="拖线到此节点建立分支连接"
                className="absolute -left-2.5 top-[20px] w-4 h-4 rounded-full border-2 border-[var(--cf-accent-1)] bg-[#1e1e1e] shadow-sm"
              />

              {/* Draggable Node Header */}
              <div
                onPointerDown={(e) => {
                  e.stopPropagation();
                  onSelectStage(stage.id);
                  setDraggingNode({
                    stageId: stage.id,
                    startClientX: e.clientX,
                    startClientY: e.clientY,
                    origX: pos.x,
                    origY: pos.y,
                  });
                }}
                style={{ height: HEADER_H }}
                className="px-3 flex items-center justify-between gap-2 border-b border-[var(--cf-border)] cursor-move"
              >
                <span className="text-xs font-bold truncate">
                  {stage.title || `Step ${sIdx + 1}`}
                </span>
                {event.stages.length > 1 && (
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      onDeleteStage(stage.id);
                    }}
                    className="p-1 opacity-55 hover:text-rose-400 hover:opacity-100 cursor-pointer"
                    title="删除节点"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                )}
              </div>

              {/* Description Snippet */}
              <div
                style={{ height: DESC_H }}
                className="px-3 py-1.5 text-[11px] opacity-70 overflow-hidden leading-snug"
              >
                {stage.description || stage.triggerCondition || '点击在右侧编辑剧情与分支'}
              </div>

              {/* Choice Rows with Right Output Ports */}
              <div className="px-2 pb-2 space-y-1">
                {stage.choices.map((ch, cIdx) => {
                  const color = OUTCOME_COLORS[ch.outcomeType] ?? '#3794ff';
                  return (
                    <div
                      key={ch.id}
                      style={{ height: CHOICE_H - 4 }}
                      className="relative px-2.5 rounded-xl bg-black/20 border border-[var(--cf-border)] flex items-center justify-between gap-1.5 text-[11px]"
                    >
                      <span
                        className="w-2 h-2 rounded-full shrink-0"
                        style={{ backgroundColor: color }}
                      />
                      <span className="truncate flex-1 font-medium">
                        {ch.label || '未命名选项'}
                      </span>
                      {ch.nextStageId && (
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            onDisconnectChoice(stage.id, ch.id);
                          }}
                          className="opacity-55 hover:text-rose-400 cursor-pointer"
                          title="断开连线"
                        >
                          <Unlink className="w-3 h-3" />
                        </button>
                      )}

                      {/* Output Drag Port */}
                      <span
                        onPointerDown={(e) => {
                          e.stopPropagation();
                          const p = getChoicePortPos(stage, sIdx, cIdx);
                          setConnecting({
                            fromStageId: stage.id,
                            choiceId: ch.id,
                            startX: p.x,
                            startY: p.y,
                            curX: p.x,
                            curY: p.y,
                          });
                        }}
                        title="按住拖出连线到目标节点（拖到空白处自动新建节点）"
                        className="absolute -right-3 top-1/2 -translate-y-1/2 w-4 h-4 rounded-full cursor-crosshair border-2 border-white shadow-md hover:scale-125 transition-transform"
                        style={{ backgroundColor: color }}
                      />
                    </div>
                  );
                })}

                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    onAddChoice(stage.id);
                  }}
                  className="w-full py-1 text-[10px] opacity-60 hover:opacity-100 rounded-lg hover:bg-white/5 cursor-pointer"
                >
                  + 添加选项
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
