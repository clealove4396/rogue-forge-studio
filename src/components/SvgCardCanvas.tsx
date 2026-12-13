import React, { useId, useRef, useState } from 'react';
import {
  CardElementId,
  CardItem,
  CardLayoutMap,
  ClassDef,
  EffectTemplate,
  getActiveVariant,
  getCardDisplayArt,
  RarityDef,
  renderCardDescription,
  rgbaToCss,
  rgbToCss,
  rgbToHex,
} from '../types/card';

export const CARD_W = 360;
export const CARD_H = 520;

interface SvgCardCanvasProps {
  card: CardItem;
  layout: CardLayoutMap;
  classes: ClassDef[];
  rarities: RarityDef[];
  effectTemplates: EffectTemplate[];
  editableLayout?: boolean;
  selectedElementId?: CardElementId | null;
  onSelectElement?: (id: CardElementId | null) => void;
  onMoveElement?: (id: CardElementId, x: number, y: number) => void;
  svgRef?: React.RefObject<SVGSVGElement | null>;
  className?: string;
}

/** CJK + Latin line wrapper for pure SVG <tspan> rendering */
export function wrapTextLines(text: string, maxUnitsPerLine: number): string[] {
  if (!text) return ['暂无效果描述'];
  const paragraphs = text.split(/\r?\n/);
  const lines: string[] = [];

  for (const para of paragraphs) {
    if (!para.trim()) {
      lines.push('');
      continue;
    }
    let current = '';
    let units = 0;
    for (const ch of para) {
      const w = /[\u4e00-\u9fff\u3000-\u303f\uff00-\uffef]/.test(ch) ? 1 : 0.56;
      if (units + w > maxUnitsPerLine && current.length > 0) {
        lines.push(current);
        current = ch;
        units = w;
      } else {
        current += ch;
        units += w;
      }
    }
    if (current) lines.push(current);
  }
  return lines.slice(0, 9);
}

export const SvgCardCanvas: React.FC<SvgCardCanvasProps> = ({
  card,
  layout,
  classes,
  rarities,
  effectTemplates,
  editableLayout = false,
  selectedElementId = null,
  onSelectElement,
  onMoveElement,
  svgRef,
  className = '',
}) => {
  const internalRef = useRef<SVGSVGElement | null>(null);
  const activeRef = svgRef ?? internalRef;

  const [dragging, setDragging] = useState<{
    id: CardElementId;
    startSvgX: number;
    startSvgY: number;
    origX: number;
    origY: number;
  } | null>(null);

  const cls = classes.find((c) => c.id === card.classId) ?? classes[0];
  const rar = rarities.find((r) => r.id === card.rarityId) ?? rarities[0];
  const rarRgb = rar?.rgb ?? { r: 148, g: 163, b: 184 };
  const rarCss = rgbToCss(rarRgb);
  const rarHex = rgbToHex(rarRgb);

  const activeVariant = getActiveVariant(card);
  const artUrl = getCardDisplayArt(card);
  const description = renderCardDescription(card, effectTemplates);
  const descFontSize = layout.description.fontSize ?? 15;
  const descWidth = layout.description.width ?? 308;
  const descHeight = layout.description.height ?? 154;
  const maxCharsPerLine = Math.max(10, Math.floor((descWidth - 28) / (descFontSize * 1.04)));
  const descLines = wrapTextLines(description, maxCharsPerLine);

  const clientToSvg = (clientX: number, clientY: number) => {
    const svg = activeRef.current;
    if (!svg) return { x: 0, y: 0 };
    const rect = svg.getBoundingClientRect();
    return {
      x: ((clientX - rect.left) / rect.width) * CARD_W,
      y: ((clientY - rect.top) / rect.height) * CARD_H,
    };
  };

  const startDrag = (id: CardElementId) => (e: React.PointerEvent) => {
    if (!editableLayout) return;
    e.stopPropagation();
    (e.currentTarget as Element).setPointerCapture(e.pointerId);
    const pt = clientToSvg(e.clientX, e.clientY);
    onSelectElement?.(id);
    setDragging({
      id,
      startSvgX: pt.x,
      startSvgY: pt.y,
      origX: layout[id].x,
      origY: layout[id].y,
    });
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    if (!dragging || !editableLayout) return;
    const pt = clientToSvg(e.clientX, e.clientY);
    const rawX = dragging.origX + (pt.x - dragging.startSvgX);
    const rawY = dragging.origY + (pt.y - dragging.startSvgY);
    // Gentle 2px snap for crisp alignment
    const snappedX = Math.round(Math.max(4, Math.min(CARD_W - 12, rawX)) / 2) * 2;
    const snappedY = Math.round(Math.max(4, Math.min(CARD_H - 12, rawY)) / 2) * 2;
    onMoveElement?.(dragging.id, snappedX, snappedY);
  };

  const handlePointerUp = () => {
    if (dragging) setDragging(null);
  };

  const dragCursor = editableLayout ? 'cursor-grab active:cursor-grabbing' : '';
  const isSelected = (id: CardElementId) => editableLayout && selectedElementId === id;

  const reactUid = useId().replace(/[^a-zA-Z0-9]/g, '');
  const gradPrefix = `cf-${card.id.replace(/[^a-zA-Z0-9]/g, '')}-${reactUid}`;

  return (
    <svg
      ref={activeRef}
      xmlns="http://www.w3.org/2000/svg"
      viewBox={`0 0 ${CARD_W} ${CARD_H}`}
      className={`select-none touch-none ${className}`}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerLeave={handlePointerUp}
      onClick={() => editableLayout && onSelectElement?.(null)}
    >
      <defs>
        <linearGradient id={`${gradPrefix}-bg`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#1e2433" />
          <stop offset="55%" stopColor="#121622" />
          <stop offset="100%" stopColor="#0b0f19" />
        </linearGradient>

        <linearGradient id={`${gradPrefix}-frame`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor={rgbaToCss(rarRgb, 0.95)} />
          <stop offset="50%" stopColor="#ffffff" stopOpacity="0.65" />
          <stop offset="100%" stopColor={rgbaToCss(rarRgb, 0.85)} />
        </linearGradient>

        <linearGradient id={`${gradPrefix}-sheen`} x1="0" y1="0" x2="0.8" y2="1">
          <stop offset="0%" stopColor="#ffffff" stopOpacity="0.22" />
          <stop offset="35%" stopColor="#ffffff" stopOpacity="0.04" />
          <stop offset="100%" stopColor="#ffffff" stopOpacity="0" />
        </linearGradient>

        <radialGradient id={`${gradPrefix}-cost`} cx="35%" cy="30%" r="70%">
          <stop offset="0%" stopColor="#7dd3fc" />
          <stop offset="60%" stopColor="#0284c7" />
          <stop offset="100%" stopColor="#0c4a6e" />
        </radialGradient>

        <clipPath id={`${gradPrefix}-art-clip`}>
          <rect
            x={layout.art.x}
            y={layout.art.y}
            width={layout.art.width ?? 312}
            height={layout.art.height ?? 198}
            rx="16"
          />
        </clipPath>
      </defs>

      {/* Outer Card Body */}
      <rect
        x="4"
        y="4"
        width={CARD_W - 8}
        height={CARD_H - 8}
        rx="26"
        fill={`url(#${gradPrefix}-bg)`}
        stroke={`url(#${gradPrefix}-frame)`}
        strokeWidth="3.5"
      />

      {/* Subtle Rarity Ambient Glow */}
      <rect
        x="10"
        y="10"
        width={CARD_W - 20}
        height={CARD_H - 20}
        rx="21"
        fill="none"
        stroke={rgbaToCss(rarRgb, 0.35)}
        strokeWidth="1.2"
      />

      {/* Specular Top Sheen */}
      <rect
        x="6"
        y="6"
        width={CARD_W - 12}
        height={CARD_H - 12}
        rx="24"
        fill={`url(#${gradPrefix}-sheen)`}
        pointerEvents="none"
      />

      {/* Alignment Grid Overlay in Layout Edit Mode */}
      {editableLayout && (
        <g opacity="0.16" pointerEvents="none">
          {Array.from({ length: 17 }).map((_, i) => (
            <line
              key={`v-${i}`}
              x1={(i + 1) * 20}
              y1="12"
              x2={(i + 1) * 20}
              y2={CARD_H - 12}
              stroke="#38bdf8"
              strokeWidth="0.6"
              strokeDasharray="3 3"
            />
          ))}
          {Array.from({ length: 25 }).map((_, i) => (
            <line
              key={`h-${i}`}
              x1="12"
              y1={(i + 1) * 20}
              x2={CARD_W - 12}
              y2={(i + 1) * 20}
              stroke="#38bdf8"
              strokeWidth="0.6"
              strokeDasharray="3 3"
            />
          ))}
        </g>
      )}

      {/* 1. Art Box */}
      {layout.art.visible && (
        <g onPointerDown={startDrag('art')} className={dragCursor}>
          <rect
            x={layout.art.x}
            y={layout.art.y}
            width={layout.art.width ?? 312}
            height={layout.art.height ?? 198}
            rx="16"
            fill="#151b2b"
            stroke={isSelected('art') ? '#38bdf8' : rgbaToCss(rarRgb, 0.45)}
            strokeWidth={isSelected('art') ? 2.5 : 1.5}
          />
          {artUrl ? (
            <image
              href={artUrl}
              x={layout.art.x}
              y={layout.art.y}
              width={layout.art.width ?? 312}
              height={layout.art.height ?? 198}
              preserveAspectRatio="xMidYMid slice"
              clipPath={`url(#${gradPrefix}-art-clip)`}
            />
          ) : (
            <g opacity="0.65">
              <circle
                cx={layout.art.x + (layout.art.width ?? 312) / 2}
                cy={layout.art.y + (layout.art.height ?? 198) / 2 - 10}
                r="42"
                fill={rgbaToCss(rarRgb, 0.14)}
                stroke={rgbaToCss(rarRgb, 0.4)}
                strokeWidth="1.2"
              />
              <text
                x={layout.art.x + (layout.art.width ?? 312) / 2}
                y={layout.art.y + (layout.art.height ?? 198) / 2 + 2}
                textAnchor="middle"
                fontSize="32"
                fill={rarCss}
              >
                {cls?.emoji ?? '✦'}
              </text>
              <text
                x={layout.art.x + (layout.art.width ?? 312) / 2}
                y={layout.art.y + (layout.art.height ?? 198) / 2 + 52}
                textAnchor="middle"
                fontSize="11"
                fill="#94a3b8"
              >
                插图区域
              </text>
            </g>
          )}
          {activeVariant && (
            <g>
              <rect
                x={layout.art.x + 10}
                y={layout.art.y + 10}
                width={Math.max(46, activeVariant.label.length * 14 + 18)}
                height="22"
                rx="11"
                fill="rgba(15, 23, 42, 0.72)"
                stroke="rgba(255,255,255,0.28)"
                strokeWidth="1"
              />
              <text
                x={layout.art.x + 10 + Math.max(46, activeVariant.label.length * 14 + 18) / 2}
                y={layout.art.y + 25}
                textAnchor="middle"
                fontSize="11"
                fontWeight="600"
                fill="#f8fafc"
              >
                {activeVariant.label}
              </text>
            </g>
          )}
        </g>
      )}

      {/* 2. Description Box */}
      {layout.description.visible && (
        <g onPointerDown={startDrag('description')} className={dragCursor}>
          <rect
            x={layout.description.x}
            y={layout.description.y}
            width={descWidth}
            height={descHeight}
            rx="16"
            fill="rgba(255, 255, 255, 0.08)"
            stroke={isSelected('description') ? '#38bdf8' : 'rgba(255, 255, 255, 0.18)'}
            strokeWidth={isSelected('description') ? 2.5 : 1.2}
          />
          <text
            x={layout.description.x + 16}
            y={layout.description.y + 28}
            fontSize={descFontSize}
            fill="#f1f5f9"
            fontFamily="-apple-system, BlinkMacSystemFont, 'PingFang SC', 'Microsoft YaHei', sans-serif"
          >
            {descLines.map((line, i) => (
              <tspan
                key={i}
                x={layout.description.x + 16}
                dy={i === 0 ? 0 : descFontSize * 1.42}
              >
                {line || ' '}
              </tspan>
            ))}
          </text>
        </g>
      )}

      {/* 3. Name Banner */}
      {layout.name.visible && (
        <g onPointerDown={startDrag('name')} className={dragCursor}>
          <rect
            x={layout.name.x - (layout.name.width ?? 220) / 2}
            y={layout.name.y - 20}
            width={layout.name.width ?? 220}
            height="36"
            rx="14"
            fill="rgba(255,255,255,0.08)"
            stroke={isSelected('name') ? '#38bdf8' : 'rgba(255,255,255,0.18)'}
            strokeWidth={isSelected('name') ? 2.2 : 1}
          />
          <text
            x={layout.name.x}
            y={layout.name.y + 4}
            textAnchor="middle"
            fontSize={layout.name.fontSize ?? 19}
            fontWeight="700"
            fill={card.nameColor || '#f8fafc'}
            fontFamily="-apple-system, BlinkMacSystemFont, 'PingFang SC', 'Microsoft YaHei', sans-serif"
          >
            {card.name || '未命名卡牌'}
          </text>
        </g>
      )}

      {/* 4. Cost Crystal */}
      {layout.cost.visible && (
        <g onPointerDown={startDrag('cost')} className={dragCursor}>
          <circle
            cx={layout.cost.x}
            cy={layout.cost.y}
            r="23"
            fill={`url(#${gradPrefix}-cost)`}
            stroke={isSelected('cost') ? '#38bdf8' : '#e0f2fe'}
            strokeWidth={isSelected('cost') ? 3 : 2}
          />
          <text
            x={layout.cost.x}
            y={layout.cost.y + 7}
            textAnchor="middle"
            fontSize={layout.cost.fontSize ?? 22}
            fontWeight="800"
            fill="#ffffff"
          >
            {!Number.isFinite(card.cost) || card.cost < 0 ? '—' : card.cost}
          </text>
        </g>
      )}

      {/* 5. Class / Type Badge */}
      {layout.classBadge.visible && cls && (
        <g onPointerDown={startDrag('classBadge')} className={dragCursor}>
          <rect
            x={layout.classBadge.x - 32}
            y={layout.classBadge.y - 14}
            width="64"
            height="28"
            rx="14"
            fill={cls.color}
            fillOpacity="0.88"
            stroke={isSelected('classBadge') ? '#38bdf8' : 'rgba(255,255,255,0.45)'}
            strokeWidth={isSelected('classBadge') ? 2.2 : 1}
          />
          <text
            x={layout.classBadge.x}
            y={layout.classBadge.y + 4}
            textAnchor="middle"
            fontSize={layout.classBadge.fontSize ?? 12}
            fontWeight="700"
            fill="#ffffff"
          >
            {cls.name}
          </text>
        </g>
      )}

      {/* 5.5. Job Badge (shown cleanly in top-left of art frame when card has job) */}
      {card.job && card.job.trim() !== '' && (
        <g pointerEvents="none">
          <rect
            x={layout.art.x + 8}
            y={layout.art.y + 8}
            width={Math.max(38, Math.min(88, card.job.trim().length * 12 + 16))}
            height="20"
            rx="10"
            fill="rgba(15, 23, 42, 0.78)"
            stroke="rgba(255, 255, 255, 0.35)"
            strokeWidth="1"
          />
          <text
            x={layout.art.x + 8 + Math.max(38, Math.min(88, card.job.trim().length * 12 + 16)) / 2}
            y={layout.art.y + 21.5}
            textAnchor="middle"
            fontSize="10.5"
            fontWeight="600"
            fill="#f8fafc"
          >
            {card.job.trim().slice(0, 6)}
          </text>
        </g>
      )}

      {/* 6. Rarity Pill (with custom RGB!) */}
      {layout.rarity.visible && rar && (
        <g onPointerDown={startDrag('rarity')} className={dragCursor}>
          <rect
            x={layout.rarity.x - 52}
            y={layout.rarity.y - 13}
            width="104"
            height="26"
            rx="13"
            fill="#0f172a"
            fillOpacity="0.9"
            stroke={isSelected('rarity') ? '#38bdf8' : rarCss}
            strokeWidth={isSelected('rarity') ? 2.5 : 1.6}
          />
          <circle cx={layout.rarity.x - 34} cy={layout.rarity.y} r="5.5" fill={rarCss} />
          <text
            x={layout.rarity.x + 6}
            y={layout.rarity.y + 4}
            textAnchor="middle"
            fontSize={layout.rarity.fontSize ?? 12}
            fontWeight="700"
            fill={rarHex}
          >
            {rar.name}
          </text>
        </g>
      )}

      {/* 7. Attack Field Badge */}
      {layout.attack.visible && (card.attack !== null || editableLayout) && (
        <g onPointerDown={startDrag('attack')} className={dragCursor}>
          <circle
            cx={layout.attack.x}
            cy={layout.attack.y}
            r="21"
            fill="#dc2626"
            fillOpacity={card.attack !== null ? 0.94 : 0.35}
            stroke={isSelected('attack') ? '#38bdf8' : '#fecaca'}
            strokeWidth={isSelected('attack') ? 2.8 : 1.8}
          />
          <text
            x={layout.attack.x}
            y={layout.attack.y - 4}
            textAnchor="middle"
            fontSize="9"
            fontWeight="600"
            fill="#fee2e2"
          >
            攻
          </text>
          <text
            x={layout.attack.x}
            y={layout.attack.y + 12}
            textAnchor="middle"
            fontSize={layout.attack.fontSize ?? 16}
            fontWeight="800"
            fill="#ffffff"
          >
            {card.attack ?? '-'}
          </text>
        </g>
      )}

      {/* 8. Block Field Badge */}
      {layout.block.visible && (card.block !== null || editableLayout) && (
        <g onPointerDown={startDrag('block')} className={dragCursor}>
          <circle
            cx={layout.block.x}
            cy={layout.block.y}
            r="21"
            fill="#0284c7"
            fillOpacity={card.block !== null ? 0.94 : 0.35}
            stroke={isSelected('block') ? '#38bdf8' : '#bae6fd'}
            strokeWidth={isSelected('block') ? 2.8 : 1.8}
          />
          <text
            x={layout.block.x}
            y={layout.block.y - 4}
            textAnchor="middle"
            fontSize="9"
            fontWeight="600"
            fill="#e0f2fe"
          >
            盾
          </text>
          <text
            x={layout.block.x}
            y={layout.block.y + 12}
            textAnchor="middle"
            fontSize={layout.block.fontSize ?? 16}
            fontWeight="800"
            fill="#ffffff"
          >
            {card.block ?? '-'}
          </text>
        </g>
      )}

      {/* 9. Heal Field Badge */}
      {layout.heal.visible && (card.heal !== null || editableLayout) && (
        <g onPointerDown={startDrag('heal')} className={dragCursor}>
          <circle
            cx={layout.heal.x}
            cy={layout.heal.y}
            r="19"
            fill="#059669"
            fillOpacity={card.heal !== null ? 0.94 : 0.35}
            stroke={isSelected('heal') ? '#38bdf8' : '#a7f3d0'}
            strokeWidth={isSelected('heal') ? 2.8 : 1.8}
          />
          <text
            x={layout.heal.x}
            y={layout.heal.y - 3}
            textAnchor="middle"
            fontSize="8.5"
            fontWeight="600"
            fill="#d1fae5"
          >
            疗
          </text>
          <text
            x={layout.heal.x}
            y={layout.heal.y + 11}
            textAnchor="middle"
            fontSize={layout.heal.fontSize ?? 15}
            fontWeight="800"
            fill="#ffffff"
          >
            {card.heal ?? '-'}
          </text>
        </g>
      )}

      {/* 10. Tags Footer */}
      {layout.tags.visible && (
        <g onPointerDown={startDrag('tags')} className={dragCursor}>
          {isSelected('tags') && (
            <rect
              x={layout.tags.x - 140}
              y={layout.tags.y - 14}
              width="280"
              height="26"
              rx="10"
              fill="none"
              stroke="#38bdf8"
              strokeWidth="1.6"
              strokeDasharray="4 3"
            />
          )}
          <text
            x={layout.tags.x}
            y={layout.tags.y + 3}
            textAnchor="middle"
            fontSize={layout.tags.fontSize ?? 11}
            fill="#94a3b8"
            fontFamily="-apple-system, BlinkMacSystemFont, 'PingFang SC', sans-serif"
          >
            {card.tags.length > 0
              ? card.tags.slice(0, 6).map((t) => `#${t}`).join('  ')
              : editableLayout
                ? '#Tag 标签栏'
                : ''}
          </text>
        </g>
      )}
    </svg>
  );
};
