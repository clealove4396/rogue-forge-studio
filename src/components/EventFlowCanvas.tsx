import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Crosshair,
  LayoutGrid,
  Plus,
  Trash2,
  Unlink,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { EventOutcomeType, EventStage, GameEvent } from '../types/card';
import { useI18n } from '../utils/i18n';
import { GlassButton } from './LiquidGlass';

const MIN_ZOOM = 0.35;
const MAX_ZOOM = 2.0;

const NODE_W = 258;
const HEADER_H = 44;
const DESC_H = 46;
const CHOICE_ROW_H = 30;
const CHOICE_GAP = 4;
const CHOICE_STEP = CHOICE_ROW_H + CHOICE_GAP;
const PORT_SIZE = 14;
const INPUT_PORT_Y = HEADER_H / 2;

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

function getBaseStagePos(stage: EventStage, idx: number): { x: number; y: number } {
  return {
    x: stage.x ?? 48 + idx * 336,
    y: stage.y ?? 64 + (idx % 2) * 220,
  };
}

function getStageHeight(stage: EventStage): number {
  const choicesBlock =
    stage.choices.length > 0
      ? stage.choices.length * CHOICE_ROW_H + (stage.choices.length - 1) * CHOICE_GAP
      : 0;
  return HEADER_H + DESC_H + choicesBlock + 42;
}

function makeBezierPath(x1: number, y1: number, x2: number, y2: number): string {
  const dx = Math.max(64, Math.abs(x2 - x1) * 0.5);
  return `M ${x1} ${y1} C ${x1 + dx} ${y1}, ${x2 - dx} ${y2}, ${x2} ${y2}`;
}

/** Point on cubic Bezier at parameter t in [0, 1] */
function evalCubicPoint(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  t: number
): { x: number; y: number } {
  const dx = Math.max(64, Math.abs(x2 - x1) * 0.5);
  const cx1 = x1 + dx;
  const cy1 = y1;
  const cx2 = x2 - dx;
  const cy2 = y2;
  const u = 1 - t;
  return {
    x: u * u * u * x1 + 3 * u * u * t * cx1 + 3 * u * t * t * cx2 + t * t * t * x2,
    y: u * u * u * y1 + 3 * u * u * t * cy1 + 3 * u * t * t * cy2 + t * t * t * y2,
  };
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
  const { t } = useI18n();
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [zoom, setZoom] = useState(1);
  const panRef = useRef(pan);
  const zoomRef = useRef(zoom);
  panRef.current = pan;
  zoomRef.current = zoom;

  const [panning, setPanning] = useState<{
    startX: number;
    startY: number;
    origPanX: number;
    origPanY: number;
  } | null>(null);

  // Local smooth drag preview so we only commit once to undo history on pointerUp!
  const [draggingNode, setDraggingNode] = useState<{
    stageId: string;
    startClientX: number;
    startClientY: number;
    origX: number;
    origY: number;
    curX: number;
    curY: number;
  } | null>(null);

  const [connecting, setConnecting] = useState<{
    fromStageId: string;
    choiceId: string;
    startX: number;
    startY: number;
    curX: number;
    curY: number;
  } | null>(null);

  const [hoverTargetStageId, setHoverTargetStageId] = useState<string | null>(null);

  // Reset pan, zoom & active interactions whenever switching event
  useEffect(() => {
    setPan({ x: 0, y: 0 });
    setZoom(1);
    setPanning(null);
    setDraggingNode(null);
    setConnecting(null);
    setHoverTargetStageId(null);
  }, [event.id]);

  // Smooth cursor-centered wheel zoom (non-passive so page does not scroll)
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const rect = el.getBoundingClientRect();
      const mouseX = e.clientX - rect.left;
      const mouseY = e.clientY - rect.top;

      const prevZoom = zoomRef.current;
      const prevPan = panRef.current;
      const factor = e.deltaY < 0 ? 1.12 : 1 / 1.12;
      const nextZoom = Math.min(
        MAX_ZOOM,
        Math.max(MIN_ZOOM, Number((prevZoom * factor).toFixed(3)))
      );
      if (nextZoom === prevZoom) return;

      const canvasX = (mouseX - prevPan.x) / prevZoom;
      const canvasY = (mouseY - prevPan.y) / prevZoom;
      setZoom(nextZoom);
      setPan({
        x: mouseX - canvasX * nextZoom,
        y: mouseY - canvasY * nextZoom,
      });
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, []);

  const zoomBy = (factor: number) => {
    const el = containerRef.current;
    const prevZoom = zoomRef.current;
    const prevPan = panRef.current;
    const nextZoom = Math.min(
      MAX_ZOOM,
      Math.max(MIN_ZOOM, Number((prevZoom * factor).toFixed(3)))
    );
    if (nextZoom === prevZoom) return;
    const cx = el ? el.clientWidth / 2 : 0;
    const cy = el ? el.clientHeight / 2 : 0;
    const canvasX = (cx - prevPan.x) / prevZoom;
    const canvasY = (cy - prevPan.y) / prevZoom;
    setZoom(nextZoom);
    setPan({
      x: cx - canvasX * nextZoom,
      y: cy - canvasY * nextZoom,
    });
  };

  const getStagePos = (stage: EventStage, idx: number): { x: number; y: number } => {
    if (draggingNode && draggingNode.stageId === stage.id) {
      return { x: draggingNode.curX, y: draggingNode.curY };
    }
    return getBaseStagePos(stage, idx);
  };

  const getChoicePortPos = (
    stage: EventStage,
    stageIdx: number,
    choiceIdx: number
  ): { x: number; y: number } => {
    const pos = getStagePos(stage, stageIdx);
    return {
      x: pos.x + NODE_W,
      y: pos.y + HEADER_H + DESC_H + choiceIdx * CHOICE_STEP + CHOICE_ROW_H / 2,
    };
  };

  const getStageInputPos = (stage: EventStage, idx: number): { x: number; y: number } => {
    const pos = getStagePos(stage, idx);
    return { x: pos.x, y: pos.y + INPUT_PORT_Y };
  };

  const clientToCanvas = (clientX: number, clientY: number) => {
    const rect = containerRef.current?.getBoundingClientRect();
    if (!rect) return { x: 0, y: 0 };
    return {
      x: (clientX - rect.left - pan.x) / zoom,
      y: (clientY - rect.top - pan.y) / zoom,
    };
  };

  /** Hit-test stages in visual z-order (selected stage first, then reverse DOM order) */
  const hitTestStage = (
    pt: { x: number; y: number },
    excludeStageId?: string
  ): string | null => {
    const ordered: Array<{ stage: EventStage; idx: number }> = [];
    const selIdx = event.stages.findIndex((s) => s.id === selectedStageId);
    if (selIdx >= 0) {
      ordered.push({ stage: event.stages[selIdx], idx: selIdx });
    }
    for (let i = event.stages.length - 1; i >= 0; i--) {
      if (i === selIdx) continue;
      ordered.push({ stage: event.stages[i], idx: i });
    }

    for (const { stage, idx } of ordered) {
      if (stage.id === excludeStageId) continue;
      const pos = getStagePos(stage, idx);
      const h = getStageHeight(stage);
      if (
        pt.x >= pos.x - 16 &&
        pt.x <= pos.x + NODE_W + 16 &&
        pt.y >= pos.y - 14 &&
        pt.y <= pos.y + h + 14
      ) {
        return stage.id;
      }
    }
    return null;
  };

  const isInsideStage = (pt: { x: number; y: number }, stageId: string): boolean => {
    const idx = event.stages.findIndex((s) => s.id === stageId);
    if (idx < 0) return false;
    const stage = event.stages[idx];
    const pos = getStagePos(stage, idx);
    const h = getStageHeight(stage);
    return (
      pt.x >= pos.x - 8 &&
      pt.x <= pos.x + NODE_W + 8 &&
      pt.y >= pos.y - 8 &&
      pt.y <= pos.y + h + 8
    );
  };

  const clearInteractions = () => {
    setPanning(null);
    setDraggingNode(null);
    setConnecting(null);
    setHoverTargetStageId(null);
  };

  const handleCanvasPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 && e.button !== 1) return;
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
      const nextX =
        Math.round(
          (draggingNode.origX + (e.clientX - draggingNode.startClientX) / zoom) / 8
        ) * 8;
      const nextY =
        Math.round(
          (draggingNode.origY + (e.clientY - draggingNode.startClientY) / zoom) / 8
        ) * 8;
      if (nextX !== draggingNode.curX || nextY !== draggingNode.curY) {
        setDraggingNode((prev) =>
          prev ? { ...prev, curX: nextX, curY: nextY } : null
        );
      }
      return;
    }

    if (connecting) {
      const pt = clientToCanvas(e.clientX, e.clientY);
      setConnecting((prev) => (prev ? { ...prev, curX: pt.x, curY: pt.y } : null));
      setHoverTargetStageId(hitTestStage(pt, connecting.fromStageId));
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (panning) setPanning(null);

    if (draggingNode) {
      if (
        draggingNode.curX !== draggingNode.origX ||
        draggingNode.curY !== draggingNode.origY
      ) {
        onMoveStage(draggingNode.stageId, draggingNode.curX, draggingNode.curY);
      }
      setDraggingNode(null);
    }

    if (connecting) {
      const pt = clientToCanvas(e.clientX, e.clientY);
      const targetStageId = hitTestStage(pt, connecting.fromStageId);

      if (targetStageId) {
        onConnectChoice(connecting.fromStageId, connecting.choiceId, targetStageId);
      } else if (!isInsideStage(pt, connecting.fromStageId)) {
        const dist = Math.hypot(pt.x - connecting.startX, pt.y - connecting.startY);
        if (dist > 48) {
          onAddLinkedStage(connecting.fromStageId, connecting.choiceId, {
            x: Math.round(pt.x / 8) * 8,
            y: Math.round((pt.y - INPUT_PORT_Y) / 8) * 8,
          });
        }
      }
      setConnecting(null);
      setHoverTargetStageId(null);
    }
  };

  const stageIndexMap = useMemo(
    () => new Map(event.stages.map((s, i) => [s.id, { stage: s, idx: i }])),
    [event.stages]
  );

  // Compute all active Bezier edges with parallel-edge midpoint offset
  const edges = useMemo(() => {
    const raw: Array<{
      key: string;
      pairKey: string;
      fromStageId: string;
      choiceId: string;
      x1: number;
      y1: number;
      x2: number;
      y2: number;
    }> = [];

    event.stages.forEach((stage, sIdx) => {
      stage.choices.forEach((ch, cIdx) => {
        if (!ch.nextStageId) return;
        const target = stageIndexMap.get(ch.nextStageId);
        if (!target) return;
        const p1 = getChoicePortPos(stage, sIdx, cIdx);
        const p2 = getStageInputPos(target.stage, target.idx);
        raw.push({
          key: `${stage.id}-${ch.id}-${target.stage.id}`,
          pairKey: `${stage.id}->${target.stage.id}`,
          fromStageId: stage.id,
          choiceId: ch.id,
          x1: p1.x,
          y1: p1.y,
          x2: p2.x,
          y2: p2.y,
        });
      });
    });

    const pairCounts = new Map<string, number>();
    for (const e of raw) {
      pairCounts.set(e.pairKey, (pairCounts.get(e.pairKey) ?? 0) + 1);
    }
    const pairSeen = new Map<string, number>();

    return raw.map((e) => {
      const total = pairCounts.get(e.pairKey) ?? 1;
      const idx = pairSeen.get(e.pairKey) ?? 0;
      pairSeen.set(e.pairKey, idx + 1);
      const t = total === 1 ? 0.5 : 0.36 + (idx / Math.max(1, total - 1)) * 0.28;
      const mid = evalCubicPoint(e.x1, e.y1, e.x2, e.y2, t);
      return { ...e, mx: mid.x, my: mid.y };
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [event.stages, stageIndexMap, draggingNode]);

  return (
    <div
      ref={containerRef}
      onPointerDown={handleCanvasPointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={clearInteractions}
      className="relative w-full h-full overflow-hidden rounded-[26px] border border-[var(--cf-border)] bg-black/15 select-none touch-none cursor-grab active:cursor-grabbing"
      style={{
        backgroundImage:
          'radial-gradient(rgba(var(--cf-accent-rgb), 0.22) 1px, transparent 1px)',
        backgroundSize: `${24 * zoom}px ${24 * zoom}px`,
        backgroundPosition: `${pan.x}px ${pan.y}px`,
      }}
    >
      {/* Floating Canvas Toolbar (pointer-events-none wrapper so hint never blocks pan) */}
      <div className="absolute top-3 left-3 right-3 z-30 flex items-center gap-1.5 flex-wrap pointer-events-none">
        <div className="pointer-events-auto flex items-center gap-1.5 flex-wrap">
          <GlassButton
            size="xs"
            variant="primary"
            onClick={() => {
              const slot = event.stages.length % 5;
              onAddStage({
                x: Math.round((-pan.x / zoom + 64 + slot * 52) / 8) * 8,
                y:
                  Math.round(
                    (-pan.y / zoom + 72 + (event.stages.length % 3) * 48) / 8
                  ) * 8,
              });
            }}
          >
            <Plus className="w-3.5 h-3.5" />
            {t('新增节点', 'Add Node')}
          </GlassButton>
          <GlassButton
            size="xs"
            onClick={() => {
              onAutoLayout();
              setPan({ x: 0, y: 0 });
              setZoom(1);
            }}
          >
            <LayoutGrid className="w-3 h-3" />
            {t('自动排布', 'Auto Layout')}
          </GlassButton>
          <GlassButton
            size="xs"
            onClick={() => {
              setPan({ x: 0, y: 0 });
              setZoom(1);
            }}
            title={t('回到画布原点并重置缩放', 'Reset pan & zoom')}
          >
            <Crosshair className="w-3 h-3" />
            {t('重置视图', 'Reset View')}
          </GlassButton>

          {/* Zoom Controls */}
          <div className="inline-flex items-center rounded-full bg-black/25 border border-[var(--cf-border)] px-1 py-0.5 text-[11px]">
            <button
              onClick={() => zoomBy(1 / 1.2)}
              title="缩小画布"
              className="p-1 rounded-full hover:bg-white/10 cursor-pointer opacity-80 hover:opacity-100"
            >
              <ZoomOut className="w-3 h-3" />
            </button>
            <button
              onClick={() => setZoom(1)}
              title="点击恢复 100%"
              className="px-1.5 font-mono tabular-nums opacity-85 hover:opacity-100 cursor-pointer"
            >
              {Math.round(zoom * 100)}%
            </button>
            <button
              onClick={() => zoomBy(1.2)}
              title="放大画布"
              className="p-1 rounded-full hover:bg-white/10 cursor-pointer opacity-80 hover:opacity-100"
            >
              <ZoomIn className="w-3 h-3" />
            </button>
          </div>
        </div>
        <span className="text-[11px] opacity-60 px-2.5 py-1 rounded-full bg-black/20">
          滚轮缩放 · 拖动空白平移 · 右侧圆点拖线连接或新建分支
        </span>
      </div>

      {/* Transformed Graph Layer */}
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          transformOrigin: '0 0',
          transform: `translate3d(${pan.x}px, ${pan.y}px, 0) scale(${zoom})`,
        }}
      >
        {/* Bottom SVG Wires Layer */}
        <svg
          className="overflow-visible absolute top-0 left-0 w-1 h-1 pointer-events-none"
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

          {edges.map((edge) => (
            <path
              key={edge.key}
              d={makeBezierPath(edge.x1, edge.y1, edge.x2, edge.y2)}
              fill="none"
              stroke="var(--cf-accent-1)"
              strokeWidth="2.4"
              strokeOpacity="0.85"
              markerEnd="url(#rf-arrow)"
            />
          ))}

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
          const isDropTarget = stage.id === hoverTargetStageId;

          return (
            <div
              key={stage.id}
              style={{
                position: 'absolute',
                top: 0,
                left: 0,
                width: NODE_W,
                transform: `translate3d(${pos.x}px, ${pos.y}px, 0)`,
                zIndex: isSelected ? 15 : 10,
              }}
              onClick={(e) => {
                e.stopPropagation();
                onSelectStage(stage.id);
              }}
              className={`pointer-events-auto liquid-glass rounded-2xl transition-shadow ${
                isDropTarget
                  ? 'ring-2 ring-emerald-400 shadow-[0_0_24px_rgba(16,185,129,0.45)]'
                  : isSelected
                    ? 'ring-2 ring-[var(--cf-accent-1)]'
                    : ''
              }`}
            >
              {/* Input Port on left edge — centered at (pos.x, pos.y + INPUT_PORT_Y) */}
              <span
                title="拖线到此节点建立连接"
                style={{
                  position: 'absolute',
                  left: -PORT_SIZE / 2,
                  top: INPUT_PORT_Y - PORT_SIZE / 2,
                  width: PORT_SIZE,
                  height: PORT_SIZE,
                  backgroundColor: isDropTarget
                    ? '#10b981'
                    : 'var(--cf-input-bg)',
                }}
                className="rounded-full border-2 border-[var(--cf-accent-1)] shadow-sm transition-colors"
              />

              {/* Draggable Node Header */}
              <div
                onPointerDown={(e) => {
                  if (e.button !== 0) return;
                  e.stopPropagation();
                  containerRef.current?.setPointerCapture(e.pointerId);
                  onSelectStage(stage.id);
                  setDraggingNode({
                    stageId: stage.id,
                    startClientX: e.clientX,
                    startClientY: e.clientY,
                    origX: pos.x,
                    origY: pos.y,
                    curX: pos.x,
                    curY: pos.y,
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
                    onPointerDown={(e) => e.stopPropagation()}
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

              {/* Choices List with Exact-Aligned Output Ports */}
              <div
                className="px-2 pb-2 flex flex-col"
                style={{ gap: CHOICE_GAP }}
              >
                {stage.choices.map((ch, cIdx) => {
                  const color = OUTCOME_COLORS[ch.outcomeType] ?? '#3794ff';
                  return (
                    <div
                      key={ch.id}
                      style={{ height: CHOICE_ROW_H }}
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
                          onPointerDown={(e) => e.stopPropagation()}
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

                      {/* Output Drag Port — centered exactly at (pos.x + NODE_W, rowCenterY) */}
                      <span
                        onPointerDown={(e) => {
                          if (e.button !== 0) return;
                          e.preventDefault();
                          e.stopPropagation();
                          containerRef.current?.setPointerCapture(e.pointerId);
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
                        onClick={(e) => e.stopPropagation()}
                        title="按住拖出连线到目标节点（拖到空白处自动新建节点）"
                        style={{
                          position: 'absolute',
                          right: -(8 + PORT_SIZE / 2),
                          top: (CHOICE_ROW_H - PORT_SIZE) / 2,
                          width: PORT_SIZE,
                          height: PORT_SIZE,
                          backgroundColor: color,
                        }}
                        className="rounded-full cursor-crosshair border-2 border-white shadow-md hover:scale-125 transition-transform"
                      />
                    </div>
                  );
                })}

                <button
                  onPointerDown={(e) => e.stopPropagation()}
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

        {/* Top SVG Layer for Edge Disconnect Buttons (never hidden behind nodes) */}
        <svg
          className="overflow-visible absolute top-0 left-0 w-1 h-1 pointer-events-none"
          style={{ zIndex: 18 }}
        >
          {edges.map((edge) => (
            <g
              key={`btn-${edge.key}`}
              transform={`translate(${edge.mx}, ${edge.my})`}
              onPointerDown={(e) => e.stopPropagation()}
              onClick={(e) => {
                e.stopPropagation();
                onDisconnectChoice(edge.fromStageId, edge.choiceId);
              }}
              className="pointer-events-auto cursor-pointer opacity-75 hover:opacity-100"
            >
              <circle
                r="9"
                fill="var(--cf-input-bg)"
                stroke="var(--cf-accent-1)"
                strokeWidth="1.5"
              />
              <text
                textAnchor="middle"
                y="3.5"
                fontSize="11"
                fill="var(--cf-text)"
                fontWeight="bold"
                className="pointer-events-none"
              >
                ×
              </text>
            </g>
          ))}
        </svg>
      </div>
    </div>
  );
};
