import React, { useEffect, useRef } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ArrowRight, Cloud, Sparkles, Upload } from 'lucide-react';
import { useI18n } from '../utils/i18n';
import { GlassButton, GlassPanel, IOS_SHEET } from './LiquidGlass';
import { WelcomeHeroArt } from './WelcomeHeroArt';

interface WelcomeGuideModalProps {
  open: boolean;
  onEnterWorkspace: (dontShowAgain: boolean) => void;
  onOpenImport: () => void;
  onOpenCloudRoom: () => void;
}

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
 * Full-screen Interactive Matrix & Fluid Dash Field:
 * - Dot-matrix grid with magnetic spring warp following the mouse
 * - Multi-hue micro-dashes oriented along the mouse vector field
 * - Luminous grid links near cursor + ambient diagonal scan + click shockwave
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

    const SPECTRUM: Array<[number, number, number]> = [
      [66, 133, 244],
      [139, 92, 246],
      [236, 72, 153],
      [20, 184, 166],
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

        const diagDist = Math.abs(n.bx + n.by - scanPos);
        if (diagDist < 130) {
          energy = Math.max(energy, (1 - diagDist / 130) * 0.3);
        }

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

      ctx.lineWidth = 1;
      const baseLineAlpha = isLight ? 0.045 : 0.045;
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const idx = r * cols + c;
          const n = nodes[idx];
          const e1 = energies[idx];

          if (c + 1 < cols) {
            const right = nodes[idx + 1];
            const e = Math.max(e1, energies[idx + 1]);
            ctx.strokeStyle = `rgba(${ar}, ${ag}, ${ab}, ${(baseLineAlpha + e * 0.34).toFixed(3)})`;
            ctx.beginPath();
            ctx.moveTo(n.x, n.y);
            ctx.lineTo(right.x, right.y);
            ctx.stroke();
          }
          if (r + 1 < rows) {
            const down = nodes[idx + cols];
            const e = Math.max(e1, energies[idx + cols]);
            ctx.strokeStyle = `rgba(${ar}, ${ag}, ${ab}, ${(baseLineAlpha + e * 0.34).toFixed(3)})`;
            ctx.beginPath();
            ctx.moveTo(n.x, n.y);
            ctx.lineTo(down.x, down.y);
            ctx.stroke();
          }
        }
      }

      ctx.lineCap = 'round';
      for (let i = 0; i < nodes.length; i++) {
        const n = nodes[i];
        const e = energies[i];
        const [sr, sg, sb] = e > 0.25 ? SPECTRUM[n.hueShift] : accentRgb;

        if (e > 0.18) {
          const len = 3.5 + e * 9;
          const ang = angles[i];
          const cos = Math.cos(ang);
          const sin = Math.sin(ang);
          ctx.lineWidth = 1.4 + e * 1.4;
          ctx.strokeStyle = `rgba(${sr}, ${sg}, ${sb}, ${(0.3 + e * 0.68).toFixed(3)})`;
          ctx.beginPath();
          ctx.moveTo(n.x - cos * len * 0.5, n.y - sin * len * 0.5);
          ctx.lineTo(n.x + cos * len * 0.5, n.y + sin * len * 0.5);
          ctx.stroke();
        } else {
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
  const { t } = useI18n();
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
          className="welcome-glass-backdrop fixed inset-0 z-50 flex flex-col items-center justify-between overflow-hidden px-6 py-8"
          style={{ color: 'var(--cf-text)' }}
        >
          {/* Interactive Matrix Field */}
          <AntigravityMatrixCanvas />

          {/* Soft Top Ambient Glow */}
          <div
            className="pointer-events-none fixed -top-44 left-1/2 -translate-x-1/2 w-[760px] h-[400px] rounded-full blur-3xl opacity-30"
            style={{
              background:
                'radial-gradient(circle, var(--cf-accent-1), transparent 70%)',
            }}
          />

          <div />

          {/* Center Stage: Brand Title + Compact Arcane Card Girl Showcase + Short Guide + Buttons */}
          <motion.div
            ref={heroRef}
            initial={{ opacity: 0, y: 20, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -10, scale: 0.98 }}
            transition={IOS_SHEET}
            className="relative z-10 w-full max-w-md flex flex-col items-center text-center space-y-5 transition-transform duration-200 ease-out will-change-transform"
          >
            {/* Compact Brand Header */}
            <div className="flex items-center gap-3">
              <div
                className="w-10 h-10 rounded-2xl text-white flex items-center justify-center shrink-0"
                style={{
                  background:
                    'linear-gradient(135deg, var(--cf-accent-1), var(--cf-accent-2))',
                  boxShadow: '0 10px 28px -6px rgba(var(--cf-accent-rgb), 0.65)',
                }}
              >
                <Sparkles className="w-5 h-5" />
              </div>
              <h1 className="text-2xl sm:text-4xl font-extrabold tracking-tight select-none">
                <span
                  className="bg-clip-text text-transparent"
                  style={{
                    backgroundImage:
                      'linear-gradient(135deg, var(--cf-text) 30%, var(--cf-accent-1) 80%, var(--cf-accent-2) 100%)',
                  }}
                >
                  RogueForge Studio
                </span>
              </h1>
            </div>

            {/* Compact Frosted Showcase Frame with Mage Girl Playing Magic Cards + Concise Guide */}
            <GlassPanel
              sheen
              className="w-full rounded-[26px] p-3.5 space-y-3 text-left"
            >
              <WelcomeHeroArt />
              <div className="px-1 space-y-1 text-xs leading-relaxed opacity-80">
                <p>
                  {t(
                    '点击任意卡牌即可编辑词段、数值与手绘插图；切换顶部「事件 / 物品 / 敌人」管理完整肉鸽内容（遗物已并入物品，支持画格子）。',
                    'Click any card to edit segments, stats & hand-drawn art; switch top tabs for Events, Items (incl. Relics with grid shape) & Enemies.'
                  )}
                </p>
                <p className="text-[11px] opacity-70">
                  {t(
                    '数据默认本地实时保存 · 顶栏「设置」可切换主题、语言与编辑框位置。',
                    'Auto-saved locally · Open Settings in the top bar for themes, language & editor layout.'
                  )}
                </p>
              </div>
            </GlassPanel>

            {/* Action Buttons */}
            <div className="flex flex-wrap items-center justify-center gap-2.5">
              <GlassButton
                size="md"
                variant="primary"
                onClick={() => onEnterWorkspace(dontShow)}
                className="px-6 py-2 text-sm font-semibold shadow-xl"
              >
                {t('进入工坊', 'Enter Studio')}
                <ArrowRight className="w-4 h-4" />
              </GlassButton>
              <GlassButton
                size="md"
                onClick={() => {
                  onEnterWorkspace(dontShow);
                  onOpenImport();
                }}
                className="px-4 py-2 text-sm"
              >
                <Upload className="w-4 h-4" />
                {t('导入 JSON', 'Import JSON')}
              </GlassButton>
              <GlassButton
                size="md"
                onClick={() => {
                  onEnterWorkspace(dontShow);
                  onOpenCloudRoom();
                }}
                className="px-4 py-2 text-sm"
              >
                <Cloud className="w-4 h-4" />
                {t('云端房间', 'Cloud Room')}
              </GlassButton>
            </div>
          </motion.div>

          {/* Subtle Footer Toggle */}
          <label className="relative z-10 inline-flex items-center gap-2 text-xs opacity-55 hover:opacity-95 cursor-pointer select-none transition-opacity">
            <input
              type="checkbox"
              checked={dontShow}
              onChange={(e) => setDontShow(e.target.checked)}
            />
            {t('下次直接进入工坊', 'Skip welcome next time')}
          </label>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
