import React from 'react';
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

export const WelcomeGuideModal: React.FC<WelcomeGuideModalProps> = ({
  open,
  onEnterWorkspace,
  onOpenImport,
  onOpenCloudRoom,
}) => {
  const [dontShow, setDontShow] = React.useState(true);

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/55 backdrop-blur-md"
        >
          <GlassPanel
            sheen
            initial={{ opacity: 0, scale: 0.95, y: 20 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 12 }}
            transition={IOS_SHEET}
            className="w-full max-w-xl rounded-[30px] p-6 sm:p-7 space-y-5"
          >
            {/* Brand Header */}
            <div className="flex items-center gap-3">
              <div
                className="w-11 h-11 rounded-2xl text-white flex items-center justify-center shrink-0"
                style={{
                  background:
                    'linear-gradient(135deg, var(--cf-accent-1), var(--cf-accent-2))',
                  boxShadow: '0 8px 24px -6px rgba(var(--cf-accent-rgb), 0.6)',
                }}
              >
                <Sparkles className="w-5 h-5" />
              </div>
              <div>
                <h1 className="text-lg font-bold tracking-tight">
                  欢迎使用 RogueForge Studio
                </h1>
                <p className="text-xs opacity-65 mt-0.5">
                  肉鸽卡牌游戏全栈设计工坊 · 本地实时保存 · 支持免费云端房间协作
                </p>
              </div>
            </div>

            {/* 5 Modules Quick Overview */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {FEATURES.map((f) => {
                const Icon = f.icon;
                return (
                  <div
                    key={f.title}
                    className="p-3 rounded-2xl bg-black/20 border border-[var(--cf-border)] flex items-start gap-2.5"
                  >
                    <Icon className="w-4 h-4 text-[var(--cf-accent-1)] shrink-0 mt-0.5" />
                    <div>
                      <div className="text-xs font-semibold">{f.title}</div>
                      <div className="text-[11px] opacity-65 mt-0.5 leading-snug">
                        {f.desc}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Quick Start Actions */}
            <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[var(--cf-border)]">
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
        </motion.div>
      )}
    </AnimatePresence>
  );
};
