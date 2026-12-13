import React, { useEffect, useRef } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowRight,
  Backpack,
  Cloud,
  Compass,
  Gem,
  Layers,
  ShieldCheck,
  Skull,
  Sparkles,
  Upload,
} from 'lucide-react';
import { GlassButton, IOS_SHEET } from './LiquidGlass';

interface WelcomeGuideModalProps {
  open: boolean;
  onEnterWorkspace: (dontShowAgain: boolean) => void;
  onOpenImport: () => void;
  onOpenCloudRoom: () => void;
}

const FEATURES = [
  { icon: Layers, title: '卡牌工坊', desc: '全屏卡墙 · 词段与 IF 拼接 · 手绘板' },
  { icon: Compass, title: '事件节点流', desc: '可视化节点拖拽连线 · 缩放画布' },
  { icon: Backpack, title: '网格背包', desc: '5×5 自定义占格形状绘制与旋转' },
  { icon: Skull, title: '敌人图鉴', desc: '血量区间 · 被动机制 · 意图序列' },
  { icon: Gem, title: '遗物图鉴', desc: 'RGB 光晕 · 触发时机 · 效果文案' },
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
  phase: number;
  hueShift: number;
}

interface RippleWave {
  x: number;
  y: number;
  r: number;
  maxR: number;
  alpha: number;
}

/**
 * Full-screen Antigravity-inspired Interactive Matrix & Fluid Dash Field:
 * - Clean dot-matrix grid with magnetic spring warp following the mouse
 * - Multi-hue micro-dashes oriented along the mouse vector field (signature fluid feel)
 * - Luminous grid links near cursor + ambient diagonal radar sweep + click shockwave
 * - Automatically adapts to dark and light themes
 */
const AntigravityMatrixCanvas: React.FC = () => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const SPACING = 40;
    const RADIUS = 240;
    const SPRING = 0.08;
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

    const readThemePalette = () => {
      const themed = canvas.closest('[data-theme]') ?? document.documentElement;
      const themeName = themed.getAttribute('data-theme') ?? 'vscode';
      const isLight = themeName === 'purewhite' || themeName === 'frost';
      const raw = getComputedStyle(themed)
        .getPropertyValue('--cf-accent-rgb')
        .trim();
      const parts = raw
        .split(',')
        .map((n) => Number.parseInt(n.trim(), 10))
        .filter((n) => !Number.isNaN(n));
      const accent: [number, number, number] =
        parts.length === 3 ? [parts[0], parts[1], parts[2]] : [56, 189, 248];
      return { accent, isLight };
    };

    let { accent: accentRgb, isLight } = readThemePalette();

    // Subtle secondary Antigravity-inspired spectrum accents
    const SPECTRUM: Array<[number, number, number]> = [
      [66, 133, 244],  // Blue
      [139, 92, 246],  // Indigo/Violet
      [236, 72, 153],  // Rose
      [20, 184, 166],  // Teal
    ];

    const buildGrid = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      const pal = readThemePalette();
      accentRgb = pal.accent;
      isLight = pal.isLight;

      cols = Math.ceil(width / SPACING) + 2;
      rows = Math.ceil(height / SPACING) + 2;
      const offsetX = (width - (cols - 1) * SPACING) / 2;
      const offsetY = (height - (rows - 1) * SPACING) / 2;

      nodes = [];
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const bx = offsetX + c * SPACING;
          const by = offsetY + r * SPACING;
          nodes.push({
            bx,
            by,
            x: bx,
            y: by,
            vx: 0,
            vy: 0,
            col: c,
            row: r,
            phase: (c * 0.35 + r * 0.27) % (Math.PI * 2),
            hueShift: (c + r) % SPECTRUM.length,
          });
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
        r: 14,
        maxR: Math.max(width, height) * 0.55,
        alpha: 0.95,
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

      if (pointer.active) {
        pointer.x += (pointer.tx - pointer.x) * 0.18;
        pointer.y += (pointer.ty - pointer.y) * 0.18;
      } else {
        pointer.x = -9999;
        pointer.y = -9999;
      }

      const [ar, ag, ab] = accentRgb;

      // Soft radial aura tracking mouse
      if (pointer.active) {
        const halo = ctx.createRadialGradient(
          pointer.x,
          pointer.y,
          0,
          pointer.x,
          pointer.y,
          RADIUS * 1.3
        );
        halo.addColorStop(0, `rgba(${ar}, ${ag}, ${ab}, ${isLight ? 0.14 : 0.18})`);
        halo.addColorStop(0.5, `rgba(${ar}, ${ag}, ${ab}, ${isLight ? 0.04 : 0.06})`);
        halo.addColorStop(1, `rgba(${ar}, ${ag}, ${ab}, 0)`);
        ctx.fillStyle = halo;
        ctx.fillRect(0, 0, width, height);
      }

      // Advance ripples
      for (let i = ripples.length - 1; i >= 0; i--) {
        const rp = ripples[i];
        rp.r += 10.5;
        rp.alpha *= 0.952;
        if (rp.r > rp.maxR || rp.alpha < 0.02) ripples.splice(i, 1);
      }

      const energies = new Float32Array(nodes.length);
      const angles = new Float32Array(nodes.length);
      const diagLen = width + height;
      const scanPos = ((t * 220) % (diagLen + 420)) - 210;

      for (let i = 0; i < nodes.length; i++) {
        const n = nodes[i];
        let fx = Math.cos(t * 0.8 + n.phase) * 2.2;
        let fy = Math.sin(t * 0.8 + n.phase) * 2.2;
        let energy = 0;
        let angle = Math.atan2(fy, fx);

        // Ambient diagonal scan pulse
        const diagDist = Math.abs(n.bx + n.by - scanPos);
        if (diagDist < 130) {
          energy = Math.max(energy, (1 - diagDist / 130) * 0.3);
        }

        // Magnetic mouse vector field
        if (pointer.active) {
          const dx = n.bx - pointer.x;
          const dy = n.by - pointer.y;
          const dist = Math.hypot(dx, dy);
          if (dist < RADIUS && dist > 0.001) {
            const norm = 1 - dist / RADIUS;
            const force = norm * norm * 28;
            fx += (dx / dist) * force;
            fy += (dy / dist) * force;
            angle = Math.atan2(dy, dx);
            energy = Math.max(energy, norm);
          }
        }

        // Click shockwaves
        for (let k = 0; k < ripples.length; k++) {
          const rp = ripples[k];
          const dx = n.bx - rp.x;
          const dy = n.by - rp.y;
          const dist = Math.hypot(dx, dy);
          const ringDist = Math.abs(dist - rp.r);
          if (ringDist < 60 && dist > 0.001) {
            const wave = (1 - ringDist / 60) * rp.alpha;
            fx += (dx / dist) * wave * 20;
            fy += (dy / dist) * wave * 20;
            angle = Math.atan2(dy, dx);
            energy = Math.max(energy, wave * 0.92);
          }
        }

        const targetX = n.bx + fx;
        const targetY = n.by + fy;
        n.vx = (n.vx + (targetX - n.x) * SPRING) * DAMP;
        n.vy = (n.vy + (targetY - n.y) * SPRING) * DAMP;
        n.x += n.vx;
        n.y += n.vy;

        energies[i] = energy;
        angles[i] = angle;
      }

      // 1. Subtle luminous matrix mesh lines (only brighten near cursor / wave)
      ctx.lineWidth = 1;
      const baseLineAlpha = isLight ? 0.045 : 0.04;
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const idx = r * cols + c;
          const n = nodes[idx];
          const e1 = energies[idx];

          if (c + 1 < cols) {
            const right = nodes[idx + 1];
            const e = Math.max(e1, energies[idx + 1]);
            if (e > 0.06 || baseLineAlpha > 0) {
              ctx.strokeStyle = `rgba(${ar}, ${ag}, ${ab}, ${(baseLineAlpha + e * 0.34).toFixed(3)})`;
              ctx.beginPath();
              ctx.moveTo(n.x, n.y);
              ctx.lineTo(right.x, right.y);
              ctx.stroke();
            }
          }
          if (r + 1 < rows) {
            const down = nodes[idx + cols];
            const e = Math.max(e1, energies[idx + cols]);
            if (e > 0.06 || baseLineAlpha > 0) {
              ctx.strokeStyle = `rgba(${ar}, ${ag}, ${ab}, ${(baseLineAlpha + e * 0.34).toFixed(3)})`;
              ctx.beginPath();
              ctx.moveTo(n.x, n.y);
              ctx.lineTo(down.x, down.y);
              ctx.stroke();
            }
          }
        }
      }

      // 2. Signature Antigravity-style directional micro-dashes & glowing nodes
      ctx.lineCap = 'round';
      for (let i = 0; i < nodes.length; i++) {
        const n = nodes[i];
        const e = energies[i];
        const [sr, sg, sb] = e > 0.25 ? SPECTRUM[n.hueShift] : accentRgb;

        if (e > 0.18) {
          // Oriented fluid dash pointing away from cursor
          const len = 3.5 + e * 9;
          const ang = angles[i];
          const cos = Math.cos(ang);
          const sin = Math.sin(ang);
          ctx.lineWidth = 1.4 + e * 1.4;
          ctx.strokeStyle = `rgba(${sr}, ${sg}, ${sb}, ${(0.28 + e * 0.68).toFixed(3)})`;
          ctx.beginPath();
          ctx.moveTo(n.x - cos * len * 0.5, n.y - sin * len * 0.5);
          ctx.lineTo(n.x + cos * len * 0.5, n.y + sin * len * 0.5);
          ctx.stroke();
        } else {
          // Crisp minimalist matrix dot
          const alpha = isLight ? 0.16 + e * 0.45 : 0.18 + e * 0.5;
          ctx.fillStyle = `rgba(${ar}, ${ag}, ${ab}, ${alpha.toFixed(3)})`;
          ctx.beginPath();
          ctx.arc(n.x, n.y, 1.25 + e * 1.5, 0, Math.PI * 2);
          ctx.fill();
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
  const heroRef = useRef<HTMLDivElement | null>(null);

  const handleHeroMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const el = heroRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const px = (e.clientX - rect.left) / rect.width - 0.5;
    const py = (e.clientY - rect.top) / rect.height - 0.5;
    el.style.transform = `perspective(1200px) rotateX(${(-py * 3.5).toFixed(2)}deg) rotateY(${(px * 3.5).toFixed(2)}deg)`;
  };

  const handleHeroLeave = () => {
    if (heroRef.current) {
      heroRef.current.style.transform =
        'perspective(1200px) rotateX(0deg) rotateY(0deg)';
    }
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0, transition: { duration: 0.25 } }}
          onPointerMove={handleHeroMove}
          onPointerLeave={handleHeroLeave}
          className="fixed inset-0 z-50 flex flex-col justify-between overflow-y-auto overflow-x-hidden"
          style={{
            background: 'var(--cf-bg)',
            color: 'var(--cf-text)',
          }}
        >
          {/* Full-Screen Antigravity-inspired Interactive Matrix Field */}
          <AntigravityMatrixCanvas />

          {/* Subtle Top Ambient Glow */}
          <div
            className="pointer-events-none fixed -top-40 left-1/2 -translate-x-1/2 w-[780px] h-[420px] rounded-full blur-3xl opacity-35"
            style={{
              background:
                'radial-gradient(circle, var(--cf-accent-1), transparent 70%)',
            }}
          />

          {/* Top Minimalist Header Bar */}
          <header className="relative z-10 w-full max-w-6xl mx-auto px-6 sm:px-10 pt-6 flex items-center justify-between gap-4">
            <div className="flex items-center gap-2.5">
              <div
                className="w-8 h-8 rounded-xl text-white flex items-center justify-center"
                style={{
                  background:
                    'linear-gradient(135deg, var(--cf-accent-1), var(--cf-accent-2))',
                  boxShadow: '0 6px 20px -4px rgba(var(--cf-accent-rgb), 0.55)',
                }}
              >
                <Sparkles className="w-4 h-4" />
              </div>
              <span className="font-bold tracking-tight text-sm sm:text-base">
                RogueForge Studio
              </span>
              <span
                className="text-[10px] px-2 py-0.5 rounded-full font-semibold uppercase tracking-wider"
                style={{
                  background: 'rgba(var(--cf-accent-rgb), 0.14)',
                  color: 'var(--cf-accent-1)',
                  border: '1px solid rgba(var(--cf-accent-rgb), 0.28)',
                }}
              >
                v2.0
              </span>
            </div>

            <div className="hidden sm:inline-flex items-center gap-1.5 text-xs opacity-65 px-3 py-1 rounded-full border border-[var(--cf-border)] bg-black/10 backdrop-blur-md">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
              本地优先存储 · 隐私隔离 · MIT 开源
            </div>
          </header>

          {/* Center Hero Stage */}
          <main className="relative z-10 flex-1 flex flex-col items-center justify-center px-6 py-10">
            <motion.div
              ref={heroRef}
              initial={{ opacity: 0, y: 22, scale: 0.97 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -12, scale: 0.98 }}
              transition={IOS_SHEET}
              className="w-full max-w-4xl text-center space-y-7 transition-transform duration-200 ease-out will-change-transform"
            >
              {/* Floating Minimal Pill Tag */}
              <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full text-xs font-medium border border-[var(--cf-border)] bg-black/15 backdrop-blur-md">
                <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                肉鸽卡牌游戏全栈设计工坊
              </div>

              {/* Hero Display Title */}
              <div className="space-y-3">
                <h1 className="text-4xl sm:text-6xl font-extrabold tracking-tight leading-[1.08]">
                  <span
                    className="bg-clip-text text-transparent"
                    style={{
                      backgroundImage:
                        'linear-gradient(135deg, var(--cf-text) 25%, var(--cf-accent-1) 75%, var(--cf-accent-2) 100%)',
                    }}
                  >
                    构思你的下一款肉鸽神作
                  </span>
                </h1>
                <p className="text-sm sm:text-base opacity-70 max-w-2xl mx-auto leading-relaxed">
                  集卡牌排版、事件节点流、网格背包、敌人图鉴与遗物系统于一体。
                  默认 100% 本地浏览器实时保存，亦可一键生成房间码与队友安全同步。
                </p>
              </div>

              {/* Primary CTA Row */}
              <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
                <GlassButton
                  size="md"
                  variant="primary"
                  onClick={() => onEnterWorkspace(dontShow)}
                  className="px-7 py-2.5 text-sm font-semibold shadow-xl"
                >
                  进入工坊
                  <ArrowRight className="w-4 h-4" />
                </GlassButton>
                <GlassButton
                  size="md"
                  onClick={() => {
                    onEnterWorkspace(dontShow);
                    onOpenImport();
                  }}
                  className="px-5 py-2.5 text-sm"
                >
                  <Upload className="w-4 h-4" />
                  导入 JSON
                </GlassButton>
                <GlassButton
                  size="md"
                  onClick={() => {
                    onEnterWorkspace(dontShow);
                    onOpenCloudRoom();
                  }}
                  className="px-5 py-2.5 text-sm"
                >
                  <Cloud className="w-4 h-4" />
                  加入云端房间
                </GlassButton>
              </div>

              {/* 5 Minimalist Feature Pills Grid */}
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 pt-4 text-left">
                {FEATURES.map((f, idx) => {
                  const Icon = f.icon;
                  return (
                    <motion.div
                      key={f.title}
                      initial={{ opacity: 0, y: 14 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ delay: 0.06 * idx + 0.1, duration: 0.32 }}
                      className="liquid-glass rounded-2xl p-3.5 space-y-1.5 hover:border-[var(--cf-accent-1)]/50 transition-colors"
                    >
                      <Icon className="w-4 h-4 text-[var(--cf-accent-1)]" />
                      <div className="text-xs font-bold">{f.title}</div>
                      <div className="text-[11px] opacity-65 leading-snug">
                        {f.desc}
                      </div>
                    </motion.div>
                  );
                })}
              </div>
            </motion.div>
          </main>

          {/* Bottom Minimalist Footer */}
          <footer className="relative z-10 w-full max-w-6xl mx-auto px-6 sm:px-10 pb-6 flex flex-wrap items-center justify-between gap-3 text-xs opacity-65">
            <label className="inline-flex items-center gap-2 cursor-pointer select-none hover:opacity-100">
              <input
                type="checkbox"
                checked={dontShow}
                onChange={(e) => setDontShow(e.target.checked)}
              />
              下次直接进入工坊（随时可点右上角 ? 重温引导）
            </label>
            <span className="text-[11px]">
              移动鼠标扰动矩阵力场 · 点击空白释放脉冲波
            </span>
          </footer>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
