import React, { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  FileCode2,
  FileJson,
  FileSpreadsheet,
  FileText,
  Images,
  X,
} from 'lucide-react';
import { useCardStore } from '../store/useCardStore';
import { CardItem } from '../types/card';
import { useI18n } from '../utils/i18n';
import {
  exportPagedScreenshots,
  exportProjectExcel,
  exportProjectJson,
  exportProjectMarkdown,
  type PageGridPreset,
} from '../utils/exporters';
import { GlassButton, GlassPanel, IOS_SHEET } from './LiquidGlass';

interface ExportModalProps {
  open: boolean;
  filteredCards: CardItem[];
  onClose: () => void;
}

export const ExportModal: React.FC<ExportModalProps> = ({
  open,
  filteredCards,
  onClose,
}) => {
  const { project } = useCardStore();
  const { t } = useI18n();
  const [scope, setScope] = useState<'filtered' | 'all'>('filtered');
  const [gridPreset, setGridPreset] = useState<PageGridPreset>('3x3');
  const [busyText, setBusyText] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const targetCards = scope === 'filtered' ? filteredCards : project.cards;
  const hasAnyData =
    targetCards.length > 0 ||
    project.events.length > 0 ||
    project.backpackItems.length > 0 ||
    project.enemies.length > 0 ||
    project.relics.length > 0;

  const runAsync = async (label: string, fn: () => Promise<void>) => {
    setBusyText(label);
    setErrorMsg(null);
    try {
      await fn();
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? `导出失败：${err.message}` : '导出过程中发生错误，请重试'
      );
    } finally {
      setBusyText(null);
    }
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/35 backdrop-blur-md"
          onClick={onClose}
        >
          <GlassPanel
            sheen={false}
            initial={{ opacity: 0, scale: 0.94, y: 18 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.94, y: 16 }}
            transition={IOS_SHEET}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-xl rounded-[30px] flex flex-col overflow-hidden"
          >
            <div className="px-5 py-3.5 border-b border-[var(--cf-border)] flex items-center justify-between">
              <h3 className="text-sm font-bold">{t('导出中心', 'Export Center')}</h3>
              <button
                onClick={onClose}
                className="p-1.5 rounded-full hover:bg-black/15 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              {/* Scope selector */}
              <div className="flex items-center justify-between p-3 rounded-2xl bg-black/15 border border-[var(--cf-border)] text-xs">
                <span className="font-medium">{t('导出范围', 'Export Scope')}</span>
                <div className="flex items-center gap-2">
                  <label className="inline-flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="radio"
                      checked={scope === 'filtered'}
                      onChange={() => setScope('filtered')}
                    />
                    {t(`当前筛选 (${filteredCards.length} 张)`, `Filtered (${filteredCards.length})`)}
                  </label>
                  <label className="inline-flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="radio"
                      checked={scope === 'all'}
                      onChange={() => setScope('all')}
                    />
                    {t(`全部卡牌 (${project.cards.length} 张)`, `All Cards (${project.cards.length})`)}
                  </label>
                </div>
              </div>

              {errorMsg && (
                <div className="p-2.5 rounded-2xl bg-rose-500/15 border border-rose-400/35 text-xs text-rose-400">
                  {errorMsg}
                </div>
              )}

              {/* Data formats grid */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <button
                  disabled={!!busyText || !hasAnyData}
                  onClick={() => exportProjectMarkdown(project, targetCards)}
                  className="p-3.5 rounded-2xl bg-black/15 hover:bg-black/25 border border-[var(--cf-border)] text-left flex items-start gap-3 cursor-pointer transition-all disabled:opacity-45"
                >
                  <FileText className="w-5 h-5 text-[var(--cf-accent-1)] shrink-0 mt-0.5" />
                  <div>
                    <div className="text-xs font-bold">Markdown (.md)</div>
                    <div className="text-[11px] opacity-65 mt-0.5">
                      总览表格 + 事件连线 / 背包 / 敌人 / 遗物
                    </div>
                  </div>
                </button>

                <button
                  disabled={!!busyText || !hasAnyData}
                  onClick={() =>
                    runAsync('正在生成 Excel (.xlsx)...', () =>
                      exportProjectExcel(project, targetCards)
                    )
                  }
                  className="p-3.5 rounded-2xl bg-black/15 hover:bg-black/25 border border-[var(--cf-border)] text-left flex items-start gap-3 cursor-pointer transition-all disabled:opacity-45"
                >
                  <FileSpreadsheet className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" />
                  <div>
                    <div className="text-xs font-bold">Excel 表格 (.xlsx)</div>
                    <div className="text-[11px] opacity-65 mt-0.5">
                      6 个工作表 + 品质 RGB 上色 + 事件节点流向
                    </div>
                  </div>
                </button>

                <button
                  disabled={!!busyText || !hasAnyData}
                  onClick={() =>
                    exportProjectJson(project, project.cards, 'native')
                  }
                  className="p-3.5 rounded-2xl bg-black/15 hover:bg-black/25 border border-[var(--cf-border)] text-left flex items-start gap-3 cursor-pointer transition-all disabled:opacity-45"
                >
                  <FileJson className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
                  <div>
                    <div className="text-xs font-bold">RogueForge 完整工程 JSON</div>
                    <div className="text-[11px] opacity-65 mt-0.5">
                      含卡牌、事件、背包道具、敌人、遗物与排版
                    </div>
                  </div>
                </button>

                <button
                  disabled={!!busyText || targetCards.length === 0}
                  onClick={() =>
                    exportProjectJson(project, targetCards, 'legacy')
                  }
                  className="p-3.5 rounded-2xl bg-black/15 hover:bg-black/25 border border-[var(--cf-border)] text-left flex items-start gap-3 cursor-pointer transition-all disabled:opacity-45"
                >
                  <FileCode2 className="w-5 h-5 text-rose-400 shrink-0 mt-0.5" />
                  <div>
                    <div className="text-xs font-bold">通用多形态 JSON</div>
                    <div className="text-[11px] opacity-65 mt-0.5">
                      通用卡牌变体与内嵌插图 JSON 格式
                    </div>
                  </div>
                </button>
              </div>

              {/* Paged Screenshot Exporter */}
              <div className="p-4 rounded-2xl bg-black/15 border border-[var(--cf-border)] space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Images className="w-4 h-4 text-[var(--cf-accent-1)]" />
                    <span className="text-xs font-bold">
                      分页图集与单卡 PNG 导出
                    </span>
                  </div>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {(
                    [
                      ['3x3', '3×3（9张/页）'],
                      ['2x4', '4×2（8张/页）'],
                      ['2x2', '2×2（4张/页）'],
                      ['1x1', '单卡独立 PNG 打包'],
                    ] as Array<[PageGridPreset, string]>
                  ).map(([id, label]) => (
                    <button
                      key={id}
                      onClick={() => setGridPreset(id)}
                      className={`px-3 py-1.5 text-xs rounded-full cursor-pointer transition-all ${
                        gridPreset === id
                          ? 'liquid-active-chip font-semibold'
                          : 'bg-black/15 border border-[var(--cf-border)] opacity-75 hover:opacity-100'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>

                <div className="flex items-center justify-between gap-2 pt-1">
                  <span className="text-[11px] opacity-70">
                    {busyText
                      ? busyText
                      : `共 ${targetCards.length} 张卡牌，自动渲染高清卡面并打包下载`}
                  </span>
                  <GlassButton
                    variant="primary"
                    size="sm"
                    disabled={!!busyText || targetCards.length === 0}
                    onClick={() =>
                      runAsync('准备渲染截图...', () =>
                        exportPagedScreenshots(
                          project,
                          targetCards,
                          gridPreset,
                          (cur, total) =>
                            setBusyText(`正在渲染第 ${cur} / ${total} 页...`)
                        )
                      )
                    }
                  >
                    {busyText ? '导出中...' : '导出图片'}
                  </GlassButton>
                </div>
              </div>
            </div>
          </GlassPanel>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
