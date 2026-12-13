import React, { useEffect, useRef } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowRight,
  Backpack,
  Cloud,
  Compass,
  Gem,
  Layers,
  Skull,
  Sparkles,
  Upload,
} from 'lucide-react';
import { GlassButton, GlassPanel, IOS_SHEET } from './LiquidGlass';

interface WelcomeGuideModalProps {
  open: boolean;
  onEnterWorkspace: (dontShowAgain: boolean) => void;
  onOpenImport: () => void;
  onOpenCloudRoom: () => void;
}

const FEATURES = [
  { icon: Layers, title: '卡牌工坊', desc: '全屏卡墙、词段与 IF 拼接、手绘板与 SVG 拖拽排版' },
  { icon: Compass, title: '事件节点流', desc: '可视化节点拖拽连线，一键生成多阶段奇遇分支' },
  { icon: Backpack, title: '网格背包', desc: '5×5 自定义占格形状绘制与旋转，配置道具效果' },
  { icon: Skull, title: '敌人图鉴', desc: '血量区间、被动机制与意图行动序列配置' },
  { icon: Gem, title: '遗物图鉴', desc: '自定义 RGB 光晕、触发时机与效果文案' },
];

interface MatrixNode {
  bx: number;
  by: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  col: number;
  row: number;
}

interface RippleWave {
  x: number;
  y: number;
  r: number;
  maxR: number;
  alpha: number;
}

/**
 * Interactive 60fps Canvas Matrix Field:
 * - Elastic magnetic grid warp following the mouse
 * - Dynamic luminous matrix connections + crosshair accents near cursor
 * - Ambient diagonal scan pulse + click-to-emit energy shockwave
 * - Automatically inherits the active theme's --cf-accent-rgb color
 */
const InteractiveMatrixCanvas: React.FC = () => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const SPACING = 38;
    const RADIUS = 215;
    const SPRING = 0.085;
    const DAMP = 0.78;

    let width = 0;
    let height = 0;
    let cols = 0;
    let rows = 0;
    let nodes: MatrixNode[] = [];
    const ripples: RippleWave[] = [];

    const pointer = {
      x: -9999,
      y: -9999,
      tx: -9999,
      ty: -9999,
      active: false,
    };

    const readAccentRgb = (): [number, number, number] => {
      const themed =
        canvas.closest('[data-theme]') ?? document.documentElement;
      const raw = getComputedStyle(themed)
        .getPropertyValue('--cf-accent-rgb')
        .trim();
      const parts = raw
        .split(',')
        .map((n) => Number.parseInt(n.trim(), 10))
        .filter((n) => !Number.isNaN(n));
      if (parts.length === 3) return [parts[0], parts[1], parts[2]];
      return [56, 189, 248];
    };

    let accentRgb = readAccentRgb();

    const buildGrid = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      accentRgb = readAccentRgb();
      cols = Math.ceil(width / SPACING) + 2;
      rows = Math.ceil(height / SPACING) + 2;
      const offsetX = ((width - (cols - 1) * SPACING) / 2);
      const offsetY = ((height - (rows - 1) * SPACING) / 2);

      nodes = [];
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const bx = offsetX + c * SPACING;
          const by = offsetY + r * SPACING;
          nodes.push({ bx, by, x: bx, y: by, vx: 0, vy: 0, col: c, row: r });
        }
      }
    };

    buildGrid();

    const onPointerMove = (e: PointerEvent) => {
      pointer.tx = e.clientX;
      pointer.ty = e.clientY;
      if (!pointer.active) {
        pointer.x = e.clientX;
        pointer.y = e.clientY;
        pointer.active = true;
      }
    };

    const onPointerLeave = () => {
      pointer.active = false;
      pointer.tx = -9999;
      pointer.ty = -9999;
    };

    const onPointerDown = (e: PointerEvent) => {
      ripples.push({
        x: e.clientX,
        y: e.clientY,
        r: 12,
        maxR: Math.max(width, height) * 0.45,
        alpha: 0.9,
      });
    };

    window.addEventListener('resize', buildGrid);
    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('pointerleave', onPointerLeave);
    window.addEventListener('pointerdown', onPointerDown, { passive: true });

    let rafId = 0;
    const startTime = performance.now();

    const render = (now: number) => {
      const t = (now - startTime) * 0.001;
      ctx.clearRect(0, 0, width, height);

      // Smooth pointer tracking
      if (pointer.active) {
        pointer.x += (pointer.tx - pointer.x) * 0.22;
        pointer.y += (pointer.ty - pointer.y) * 0.22;
      } else {
        pointer.x = -9999;
        pointer.y = -9999;
      }

      const [ar, ag, ab] = accentRgb;

      // Ambient cursor radial energy halo
      if (pointer.active) {
        const halo = ctx.createRadialGradient(
          pointer.x,
          pointer.y,
          0,
          pointer.x,
          pointer.y,
          RADIUS * 1.15
        );
        halo.addColorStop(0, `rgba(${ar}, ${ag}, ${ab}, 0.20)`);
        halo.addColorStop(0.45, `rgba(${ar}, ${ag}, ${ab}, 0.07)`);
        halo.addColorStop(1, `rgba(${ar}, ${ag}, ${ab}, 0)`);
        ctx.fillStyle = halo;
        ctx.fillRect(0, 0, width, height);
      }

      // Advance click shockwave ripples
      for (let i = ripples.length - 1; i >= 0; i--) {
        const rp = ripples[i];
        rp.r += 9.5;
        rp.alpha *= 0.95;
        if (rp.r > rp.maxR || rp.alpha < 0.02) {
          ripples.splice(i, 1);
        }
      }

      // Compute node physics & energy
      const energies = new Float32Array(nodes.length);
      const diagLen = width + height;
      const scanPos = ((t * 210) % (diagLen + 360)) - 180;

      for (let i = 0; i < nodes.length; i++) {
        const n = nodes[i];
        let fx = 0;
        let fy = 0;
        let energy = 0;

        // Ambient diagonal matrix scan wave
        const diagDist = Math.abs(n.bx + n.by - scanPos);
        if (diagDist < 120) {
          energy = Math.max(energy, (1 - diagDist / 120) * 0.28);
        }

        // Magnetic cursor warp field
        if (pointer.active) {
          const dx = n.bx - pointer.x;
          const dy = n.by - pointer.y;
          const dist = Math.hypot(dx, dy);
          if (dist < RADIUS && dist > 0.001) {
            const norm = 1 - dist / RADIUS;
            const force = norm * norm * 22;
            fx += (dx / dist) * force;
            fy += (dy / dist) * force;
            energy = Math.max(energy, norm);
          }
        }

        // Click shockwave ripples
        for (let k = 0; k < ripples.length; k++) {
          const rp = ripples[k];
          const dx = n.bx - rp.x;
          const dy = n.by - rp.y;
          const dist = Math.hypot(dx, dy);
          const ringDist = Math.abs(dist - rp.r);
          if (ringDist < 55 && dist > 0.001) {
            const wave = (1 - ringDist / 55) * rp.alpha;
            fx += (dx / dist) * wave * 18;
            fy += (dy / dist) * wave * 18;
            energy = Math.max(energy, wave * 0.9);
          }
        }

        // Spring back to anchor + target displacement
        const targetX = n.bx + fx;
        const targetY = n.by + fy;
        n.vx = (n.vx + (targetX - n.x) * SPRING) * DAMP;
        n.vy = (n.vy + (targetY - n.y) * SPRING) * DAMP;
        n.x += n.vx;
        n.y += n.vy;

        energies[i] = energy;
      }

      // Draw luminous matrix grid lines (right & bottom neighbors)
      ctx.lineWidth = 1;
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const idx = r * cols + c;
          const n = nodes[idx];
          const e1 = energies[idx];

          // Horizontal link
          if (c + 1 < cols) {
            const right = nodes[idx + 1];
            const e = Math.max(e1, energies[idx + 1]);
            const alpha = 0.055 + e * 0.42;
            ctx.strokeStyle = `rgba(${ar}, ${ag}, ${ab}, ${alpha.toFixed(3)})`;
            ctx.beginPath();
            ctx.moveTo(n.x, n.y);
            ctx.lineTo(right.x, right.y);
            ctx.stroke();
          }

          // Vertical link
          if (r + 1 < rows) {
            const down = nodes[idx + cols];
            const e = Math.max(e1, energies[idx + cols]);
            const alpha = 0.055 + e * 0.42;
            ctx.strokeStyle = `rgba(${ar}, ${ag}, ${ab}, ${alpha.toFixed(3)})`;
            ctx.beginPath();
            ctx.moveTo(n.x, n.y);
            ctx.lineTo(down.x, down.y);
            ctx.stroke();
          }
        }
      }

      // Draw matrix nodes + high-energy crosshair ticks
      for (let i = 0; i < nodes.length; i++) {
        const n = nodes[i];
        const e = energies[i];
        const dotR = 1.15 + e * 2.35;
        const alpha = 0.16 + e * 0.78;

        ctx.fillStyle =
          e > 0.55
            ? `rgba(255, 255, 255, ${(0.55 + e * 0.45).toFixed(3)})`
            : `rgba(${ar}, ${ag}, ${ab}, ${alpha.toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(n.x, n.y, dotR, 0, Math.PI * 2);
        ctx.fill();

        if (e > 0.48) {
          const arm = 4 + e * 4;
          ctx.strokeStyle = `rgba(${ar}, ${ag}, ${ab}, ${(e * 0.65).toFixed(3)})`;
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(n.x - arm, n.y);
          ctx.lineTo(n.x + arm, n.y);
          ctx.moveTo(n.x, n.y - arm);
          ctx.lineTo(n.x, n.y + arm);
          ctx.stroke();
        }
      }

      rafId = requestAnimationFrame(render);
    };

    rafId = requestAnimationFrame(render);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', buildGrid);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerleave', onPointerLeave);
      window.removeEventListener('pointerdown', onPointerDown);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      className="absolute inset-0 pointer-events-none select-none"
    />
  );
};

export const WelcomeGuideModal: React.FC<WelcomeGuideModalProps> = ({
  open,
  onEnterWorkspace,
  onOpenImport,
  onOpenCloudRoom,
}) => {
  const [dontShow, setDontShow] = React.useState(true);
  const cardRef = useRef<HTMLDivElement | null>(null);
  const spotlightRef = useRef<HTMLDivElement | null>(null);

  const handleCardPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const el = cardRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const px = (e.clientX - rect.left) / rect.width;
    const py = (e.clientY - rect.top) / rect.height;
    const rotY = (px - 0.5) * 6.5;
    const rotX = (0.5 - py) * 6.5;
    el.style.transform = `perspective(1100px) rotateX(${rotX.toFixed(2)}deg) rotateY(${rotY.toFixed(2)}deg) translateZ(0)`;

    if (spotlightRef.current) {
      spotlightRef.current.style.opacity = '1';
      spotlightRef.current.style.background = `radial-gradient(360px circle at ${(px * 100).toFixed(1)}% ${(py * 100).toFixed(1)}%, rgba(var(--cf-accent-rgb), 0.16), transparent 68%)`;
    }
  };

  const handleCardPointerLeave = () => {
    if (cardRef.current) {
      cardRef.current.style.transform =
        'perspective(1100px) rotateX(0deg) rotateY(0deg) translateZ(0)';
    }
    if (spotlightRef.current) {
      spotlightRef.current.style.opacity = '0';
    }
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/68 backdrop-blur-md overflow-hidden"
        >
          {/* Full-screen Interactive Magnetic Matrix Field */}
          <InteractiveMatrixCanvas />

          {/* 3D Perspective Tilt Wrapper */}
          <div
            ref={cardRef}
            onPointerMove={handleCardPointerMove}
            onPointerLeave={handleCardPointerLeave}
            className="relative z-10 w-full max-w-xl transition-transform duration-200 ease-out will-change-transform"
          >
            <GlassPanel
              sheen
              initial={{ opacity: 0, scale: 0.94, y: 24 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 12 }}
              transition={IOS_SHEET}
              className="relative w-full rounded-[30px] p-6 sm:p-7 space-y-5 overflow-hidden"
            >
              {/* Mouse-tracking Spotlight Sheen */}
              <div
                ref={spotlightRef}
                className="pointer-events-none absolute inset-0 opacity-0 transition-opacity duration-300"
              />

              {/* Brand Header */}
              <div className="relative z-10 flex items-center gap-3">
                <div
                  className="w-11 h-11 rounded-2xl text-white flex items-center justify-center shrink-0"
                  style={{
                    background:
                      'linear-gradient(135deg, var(--cf-accent-1), var(--cf-accent-2))',
                    boxShadow: '0 8px 26px -4px rgba(var(--cf-accent-rgb), 0.65)',
                  }}
                >
                  <Sparkles className="w-5 h-5" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h1 className="text-lg font-bold tracking-tight">
                      欢迎使用 RogueForge Studio
                    </h1>
                    <span
                      className="text-[10px] px-2 py-0.5 rounded-full font-semibold tracking-wider uppercase"
                      style={{
                        background: 'rgba(var(--cf-accent-rgb), 0.18)',
                        color: 'var(--cf-accent-1)',
                        border: '1px solid rgba(var(--cf-accent-rgb), 0.35)',
                      }}
                    >
                      v2.0
                    </span>
                  </div>
                  <p className="text-xs opacity-65 mt-0.5">
                    肉鸽卡牌游戏全栈设计工坊 · 本地实时保存 · 免费云端房间协作
                  </p>
                </div>
              </div>

              {/* 5 Modules Quick Overview */}
              <div className="relative z-10 grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {FEATURES.map((f, idx) => {
                  const Icon = f.icon;
                  return (
                    <motion.div
                      key={f.title}
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ delay: 0.05 * idx, duration: 0.28 }}
                      className="p-3 rounded-2xl bg-black/22 border border-[var(--cf-border)] hover:border-[var(--cf-accent-1)]/50 transition-colors flex items-start gap-2.5"
                    >
                      <Icon className="w-4 h-4 text-[var(--cf-accent-1)] shrink-0 mt-0.5" />
                      <div>
                        <div className="text-xs font-semibold">{f.title}</div>
                        <div className="text-[11px] opacity-65 mt-0.5 leading-snug">
                          {f.desc}
                        </div>
                      </div>
                    </motion.div>
                  );
                })}
              </div>

              {/* Quick Start Actions */}
              <div className="relative z-10 flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[var(--cf-border)]">
                <label className="inline-flex items-center gap-1.5 text-xs opacity-70 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={dontShow}
                    onChange={(e) => setDontShow(e.target.checked)}
                  />
                  下次自动进入工坊
                </label>

                <div className="flex items-center gap-2 flex-wrap">
                  <GlassButton
                    size="sm"
                    onClick={() => {
                      onEnterWorkspace(dontShow);
                      onOpenImport();
                    }}
                  >
                    <Upload className="w-3.5 h-3.5" />
                    导入 JSON
                  </GlassButton>
                  <GlassButton
                    size="sm"
                    onClick={() => {
                      onEnterWorkspace(dontShow);
                      onOpenCloudRoom();
                    }}
                  >
                    <Cloud className="w-3.5 h-3.5" />
                    加入房间
                  </GlassButton>
                  <GlassButton
                    size="sm"
                    variant="primary"
                    onClick={() => onEnterWorkspace(dontShow)}
                  >
                    开始构思
                    <ArrowRight className="w-3.5 h-3.5" />
                  </GlassButton>
                </div>
              </div>
            </GlassPanel>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
