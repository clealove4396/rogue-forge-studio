import React, { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Globe,
  PanelLeft,
  PanelRight,
  Plus,
  Sparkles,
  Square,
  Trash2,
  X,
} from 'lucide-react';
import {
  type EditorPlacement,
  type ThemeId,
  useCardStore,
} from '../store/useCardStore';
import {
  clampByte,
  EffectCategory,
  hexToRgb,
  rgbToCss,
  rgbToHex,
} from '../types/card';
import { useI18n } from '../utils/i18n';
import { GlassButton, GlassPanel, IOS_SHEET, IOS_SPRING } from './LiquidGlass';

export type ConfigTab =
  | 'general'
  | 'rarities'
  | 'classes'
  | 'effects'
  | 'keywords'
  | 'forms';

interface ConfigModalProps {
  open: boolean;
  initialTab: ConfigTab;
  onClose: () => void;
  onOpenWelcome?: () => void;
}

const THEME_ITEMS: Array<{
  id: ThemeId;
  zh: string;
  en: string;
  swatch: string;
  bgPreview: string;
}> = [
  { id: 'vscode', zh: 'VS Code 深色', en: 'VS Code Dark', swatch: '#007acc', bgPreview: '#1e1e1e' },
  { id: 'purewhite', zh: '极简纯白', en: 'Pure White', swatch: '#0066b8', bgPreview: '#f5f7fa' },
  { id: 'rose', zh: '樱粉暗夜', en: 'Rose Night', swatch: '#f472b6', bgPreview: '#130c18' },
  { id: 'aurora', zh: '星海极光', en: 'Aurora Blue', swatch: '#38bdf8', bgPreview: '#0a1426' },
  { id: 'violet', zh: '暮紫霓虹', en: 'Violet Neon', swatch: '#c084fc', bgPreview: '#140c24' },
  { id: 'amber', zh: '琥珀曜金', en: 'Amber Gold', swatch: '#fbbf24', bgPreview: '#1a140a' },
  { id: 'frost', zh: '流光冰白', en: 'Frost Light', swatch: '#64748b', bgPreview: '#e8eef5' },
];

export const ConfigModal: React.FC<ConfigModalProps> = ({
  open,
  initialTab,
  onClose,
  onOpenWelcome,
}) => {
  const { lang, setLang, t } = useI18n();
  const [tab, setTab] = useState<ConfigTab>(initialTab);
  const {
    project,
    theme,
    setTheme,
    editorPlacement,
    setEditorPlacement,
    addRarity,
    updateRarity,
    deleteRarity,
    addClass,
    updateClass,
    deleteClass,
    addEffectTemplate,
    deleteEffectTemplate,
    addKeyword,
    updateKeyword,
    deleteKeyword,
    addForm,
    deleteForm,
    addJob,
    deleteJob,
    addCustomFieldDef,
    deleteCustomFieldDef,
  } = useCardStore();

  const TABS: Array<{ id: ConfigTab; label: string }> = [
    { id: 'general', label: t('通用设置', 'General') },
    { id: 'rarities', label: t('品质 RGB', 'Rarities') },
    { id: 'classes', label: t('类型与职业', 'Types & Jobs') },
    { id: 'effects', label: t('效果词段', 'Effects') },
    { id: 'keywords', label: t('关键词', 'Keywords') },
    { id: 'forms', label: t('形态与字段', 'Forms & Fields') },
  ];

  React.useEffect(() => {
    if (open) setTab(initialTab);
  }, [open, initialTab]);

  // Local form states
  const [newRarName, setNewRarName] = useState('');
  const [newRarRgb, setNewRarRgb] = useState({ r: 56, g: 189, b: 248 });

  const [newClsName, setNewClsName] = useState('');
  const [newClsEmoji, setNewClsEmoji] = useState('⚡');
  const [newClsColor, setNewClsColor] = useState('#8b5cf6');

  const [newEffLabel, setNewEffLabel] = useState('');
  const [newEffTemplate, setNewEffTemplate] = useState('造成 {n} 点穿透伤害');
  const [newEffHasVal, setNewEffHasVal] = useState(true);
  const [newEffDefault, setNewEffDefault] = useState(5);
  const [newEffColor, setNewEffColor] = useState('#38bdf8');
  const [newEffCategory, setNewEffCategory] = useState<EffectCategory>('special');
  const [newEffTag, setNewEffTag] = useState('');

  const [newKwName, setNewKwName] = useState('');
  const [newKwDesc, setNewKwDesc] = useState('');
  const [newKwColor, setNewKwColor] = useState('#38bdf8');

  const [newFormName, setNewFormName] = useState('');
  const [newJobName, setNewJobName] = useState('');
  const [newFldName, setNewFldName] = useState('');
  const [newFldType, setNewFldType] = useState<'number' | 'text'>('number');

  const PLACEMENT_OPTIONS: Array<{
    id: EditorPlacement;
    zh: string;
    en: string;
    descZh: string;
    descEn: string;
    icon: React.FC<{ className?: string }>;
  }> = [
    {
      id: 'right',
      zh: '右侧停靠',
      en: 'Dock Right',
      descZh: '点击卡牌在右侧滑出编辑栏',
      descEn: 'Slide editor panel on the right side',
      icon: PanelRight,
    },
    {
      id: 'left',
      zh: '左侧停靠',
      en: 'Dock Left',
      descZh: '点击卡牌在左侧滑出编辑栏',
      descEn: 'Slide editor panel on the left side',
      icon: PanelLeft,
    },
    {
      id: 'modal',
      zh: '居中弹窗',
      en: 'Center Modal',
      descZh: '以悬浮弹窗编辑，不挤压卡墙',
      descEn: 'Edit in a centered modal over the gallery',
      icon: Square,
    },
  ];

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/45 backdrop-blur-md"
          onClick={onClose}
        >
          <GlassPanel
            sheen={false}
            initial={{ opacity: 0, scale: 0.94, y: 18 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.94, y: 16 }}
            transition={IOS_SHEET}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-2xl max-h-[85vh] rounded-[30px] flex flex-col overflow-hidden"
          >
            {/* Header */}
            <div className="px-5 py-3.5 border-b border-[var(--cf-border)] flex items-center justify-between">
              <h3 className="text-sm font-bold">
                {t('设置与规则库', 'Settings & Rules')}
              </h3>
              <button
                onClick={onClose}
                className="p-1.5 rounded-full hover:bg-black/15 cursor-pointer opacity-75 hover:opacity-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Theme-aware Segmented Control Tabs */}
            <div className="px-5 pt-3">
              <div className="inline-flex flex-wrap p-1 rounded-2xl bg-black/15 border border-[var(--cf-border)] gap-1 w-full">
                {TABS.map((tItem) => {
                  const active = tab === tItem.id;
                  return (
                    <button
                      key={tItem.id}
                      onClick={() => setTab(tItem.id)}
                      className={`relative flex-1 min-w-[82px] py-1.5 px-2 text-xs font-medium rounded-xl cursor-pointer transition-colors ${
                        active ? 'text-white' : 'opacity-65 hover:opacity-100'
                      }`}
                    >
                      {active && (
                        <motion.span
                          layoutId="config-tab-pill"
                          transition={IOS_SPRING}
                          className="absolute inset-0 rounded-xl liquid-btn-primary shadow-sm"
                        />
                      )}
                      <span className="relative z-10">{tItem.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Tab Content */}
            <div className="flex-1 overflow-y-auto p-5 space-y-4">
              {/* 0. General Settings (Language, Theme, Card Editor Placement, Welcome) */}
              {tab === 'general' && (
                <div className="space-y-5">
                  {/* Language Switcher */}
                  <div className="space-y-2">
                    <div className="flex items-center gap-1.5 text-xs font-semibold">
                      <Globe className="w-3.5 h-3.5 text-[var(--cf-accent-1)]" />
                      {t('界面语言', 'Language')}
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      {(
                        [
                          { id: 'zh', label: '简体中文', sub: 'Chinese (Simplified)' },
                          { id: 'en', label: 'English', sub: '英语界面' },
                        ] as const
                      ).map((opt) => {
                        const active = lang === opt.id;
                        return (
                          <button
                            key={opt.id}
                            onClick={() => setLang(opt.id)}
                            className={`p-3 rounded-2xl border text-left cursor-pointer transition-all ${
                              active
                                ? 'border-[var(--cf-accent-1)] bg-[var(--cf-accent-1)]/15'
                                : 'border-[var(--cf-border)] bg-black/15 hover:bg-black/25'
                            }`}
                          >
                            <div className="text-xs font-bold">{opt.label}</div>
                            <div className="text-[11px] opacity-60 mt-0.5">
                              {opt.sub}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Card Editor Placement */}
                  <div className="space-y-2 pt-3 border-t border-[var(--cf-border)]">
                    <div className="text-xs font-semibold">
                      {t('卡牌编辑框出现方式', 'Card Editor Placement')}
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      {PLACEMENT_OPTIONS.map((opt) => {
                        const Icon = opt.icon;
                        const active = editorPlacement === opt.id;
                        return (
                          <button
                            key={opt.id}
                            onClick={() => setEditorPlacement(opt.id)}
                            className={`p-3 rounded-2xl border text-left cursor-pointer transition-all space-y-1 ${
                              active
                                ? 'border-[var(--cf-accent-1)] bg-[var(--cf-accent-1)]/15'
                                : 'border-[var(--cf-border)] bg-black/15 hover:bg-black/25'
                            }`}
                          >
                            <div className="flex items-center gap-1.5 text-xs font-bold">
                              <Icon className="w-3.5 h-3.5 text-[var(--cf-accent-1)]" />
                              {t(opt.zh, opt.en)}
                            </div>
                            <div className="text-[11px] opacity-60 leading-snug">
                              {t(opt.descZh, opt.descEn)}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Theme Picker */}
                  <div className="space-y-2 pt-3 border-t border-[var(--cf-border)]">
                    <div className="text-xs font-semibold">
                      {t('界面主题风格', 'Appearance Theme')}
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                      {THEME_ITEMS.map((item) => {
                        const active = theme === item.id;
                        return (
                          <button
                            key={item.id}
                            onClick={() => setTheme(item.id)}
                            className={`p-2.5 rounded-2xl border text-left cursor-pointer transition-all flex items-center gap-2 ${
                              active
                                ? 'border-[var(--cf-accent-1)] bg-[var(--cf-accent-1)]/15'
                                : 'border-[var(--cf-border)] bg-black/15 hover:bg-black/25'
                            }`}
                          >
                            <span
                              className="w-6 h-6 rounded-full shrink-0 border border-white/25 flex items-center justify-center"
                              style={{ background: item.bgPreview }}
                            >
                              <span
                                className="w-2.5 h-2.5 rounded-full"
                                style={{ background: item.swatch }}
                              />
                            </span>
                            <span className="text-xs font-medium truncate">
                              {t(item.zh, item.en)}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Welcome Screen shortcut */}
                  {onOpenWelcome && (
                    <div className="pt-3 border-t border-[var(--cf-border)] flex items-center justify-between gap-3">
                      <div className="text-xs opacity-70">
                        {t('全屏矩阵启动页', 'Full-screen Matrix Welcome Screen')}
                      </div>
                      <GlassButton
                        size="xs"
                        onClick={() => {
                          onClose();
                          onOpenWelcome();
                        }}
                      >
                        <Sparkles className="w-3.5 h-3.5" />
                        {t('打开启动页', 'Open Welcome')}
                      </GlassButton>
                    </div>
                  )}
                </div>
              )}

              {/* 1. Rarities with RGB */}
              {tab === 'rarities' && (
                <>
                  <div className="space-y-2">
                    {project.rarities.map((r) => (
                      <div
                        key={r.id}
                        className="p-3 rounded-2xl bg-black/15 border border-[var(--cf-border)] flex flex-wrap items-center gap-2.5"
                      >
                        <input
                          type="color"
                          value={rgbToHex(r.rgb)}
                          onChange={(e) =>
                            updateRarity(r.id, { rgb: hexToRgb(e.target.value) })
                          }
                          className="w-8 h-8 rounded-xl cursor-pointer border-0 bg-transparent shrink-0"
                        />
                        <input
                          value={r.name}
                          onChange={(e) =>
                            updateRarity(r.id, { name: e.target.value })
                          }
                          className="liquid-input w-24 px-2.5 py-1 text-xs font-semibold rounded-xl"
                        />
                        <div className="flex items-center gap-1.5 text-[11px] font-mono">
                          {(['r', 'g', 'b'] as const).map((ch) => (
                            <label key={ch} className="flex items-center gap-0.5">
                              <span className="uppercase opacity-65">{ch}</span>
                              <input
                                type="number"
                                min={0}
                                max={255}
                                value={r.rgb[ch]}
                                onChange={(e) =>
                                  updateRarity(r.id, {
                                    rgb: {
                                      ...r.rgb,
                                      [ch]: clampByte(Number(e.target.value)),
                                    },
                                  })
                                }
                                className="liquid-input w-14 px-1.5 py-1 rounded-lg text-center"
                              />
                            </label>
                          ))}
                        </div>
                        <span
                          className="px-2 py-0.5 rounded-full text-[10px] font-mono ml-auto border border-black/15"
                          style={{
                            backgroundColor: rgbToCss(r.rgb),
                            color:
                              0.299 * r.rgb.r + 0.587 * r.rgb.g + 0.114 * r.rgb.b > 155
                                ? '#0f172a'
                                : '#ffffff',
                          }}
                        >
                          {rgbToHex(r.rgb)}
                        </span>
                        <button
                          disabled={project.rarities.length <= 1}
                          onClick={() => deleteRarity(r.id)}
                          className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-500/15 disabled:opacity-25 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>

                  {/* Add Rarity */}
                  <div className="p-3 rounded-2xl bg-[var(--cf-accent-1)]/10 border border-[var(--cf-accent-1)]/25 flex flex-wrap items-center gap-2">
                    <input
                      type="color"
                      value={rgbToHex(newRarRgb)}
                      onChange={(e) => setNewRarRgb(hexToRgb(e.target.value))}
                      className="w-8 h-8 rounded-xl cursor-pointer bg-transparent"
                    />
                    <input
                      value={newRarName}
                      onChange={(e) => setNewRarName(e.target.value)}
                      placeholder={t('新品质名称（如：彩/典藏）', 'New rarity name...')}
                      className="liquid-input flex-1 min-w-[140px] px-3 py-1.5 text-xs rounded-xl"
                    />
                    <GlassButton
                      variant="primary"
                      size="xs"
                      onClick={() => {
                        if (!newRarName.trim()) return;
                        addRarity({ name: newRarName.trim(), rgb: newRarRgb });
                        setNewRarName('');
                      }}
                    >
                      <Plus className="w-3.5 h-3.5" />
                      {t('新增品质', 'Add Rarity')}
                    </GlassButton>
                  </div>
                </>
              )}

              {/* 2. Card Types & Jobs (separated cleanly) */}
              {tab === 'classes' && (
                <>
                  <div className="text-xs font-semibold">
                    {t('卡牌类型', 'Card Types')}
                  </div>
                  <div className="space-y-2">
                    {project.classes.map((c) => (
                      <div
                        key={c.id}
                        className="p-2.5 rounded-2xl bg-black/15 border border-[var(--cf-border)] flex items-center gap-2"
                      >
                        <input
                          value={c.emoji}
                          onChange={(e) =>
                            updateClass(c.id, { emoji: e.target.value })
                          }
                          className="liquid-input w-11 px-1.5 py-1 text-center text-sm rounded-xl"
                        />
                        <input
                          type="color"
                          value={c.color}
                          onChange={(e) =>
                            updateClass(c.id, { color: e.target.value })
                          }
                          className="w-7 h-7 rounded-lg cursor-pointer bg-transparent"
                        />
                        <input
                          value={c.name}
                          onChange={(e) =>
                            updateClass(c.id, { name: e.target.value })
                          }
                          className="liquid-input flex-1 px-3 py-1 text-xs font-medium rounded-xl"
                        />
                        <button
                          disabled={project.classes.length <= 1}
                          onClick={() => deleteClass(c.id)}
                          className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-500/15 disabled:opacity-25 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>

                  <div className="p-3 rounded-2xl bg-[var(--cf-accent-1)]/10 border border-[var(--cf-accent-1)]/25 flex flex-wrap items-center gap-2">
                    <input
                      value={newClsEmoji}
                      onChange={(e) => setNewClsEmoji(e.target.value)}
                      className="liquid-input w-11 px-1.5 py-1.5 text-center rounded-xl"
                    />
                    <input
                      type="color"
                      value={newClsColor}
                      onChange={(e) => setNewClsColor(e.target.value)}
                      className="w-8 h-8 rounded-lg cursor-pointer bg-transparent"
                    />
                    <input
                      value={newClsName}
                      onChange={(e) => setNewClsName(e.target.value)}
                      placeholder={t('新增卡牌类型名称...', 'New card type name...')}
                      className="liquid-input flex-1 min-w-[140px] px-3 py-1.5 text-xs rounded-xl"
                    />
                    <GlassButton
                      variant="primary"
                      size="xs"
                      onClick={() => {
                        if (!newClsName.trim()) return;
                        addClass({
                          name: newClsName.trim(),
                          emoji: newClsEmoji || '✦',
                          color: newClsColor,
                        });
                        setNewClsName('');
                      }}
                    >
                      <Plus className="w-3.5 h-3.5" />
                      {t('新增类型', 'Add Type')}
                    </GlassButton>
                  </div>

                  {/* Jobs section */}
                  <div className="space-y-2 pt-3 border-t border-[var(--cf-border)]">
                    <div className="text-xs font-semibold">
                      {t('职业列表（独立于卡牌类型）', 'Character Jobs (Independent from Type)')}
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {(project.jobs ?? []).map((j) => (
                        <span
                          key={j}
                          className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs bg-[var(--cf-accent-1)]/15 text-[var(--cf-accent-1)] border border-[var(--cf-accent-1)]/30 font-medium"
                        >
                          {j}
                          <button
                            type="button"
                            onClick={() => deleteJob(j)}
                            className="hover:text-rose-500 cursor-pointer"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </span>
                      ))}
                    </div>
                    <div className="flex gap-2">
                      <input
                        value={newJobName}
                        onChange={(e) => setNewJobName(e.target.value)}
                        placeholder={t('新增职业（如：骑士、法师、游侠）...', 'New job name...')}
                        className="liquid-input flex-1 px-3 py-1.5 text-xs rounded-xl"
                      />
                      <GlassButton
                        variant="primary"
                        size="xs"
                        onClick={() => {
                          if (!newJobName.trim()) return;
                          addJob(newJobName.trim());
                          setNewJobName('');
                        }}
                      >
                        <Plus className="w-3.5 h-3.5" />
                        {t('添加职业', 'Add Job')}
                      </GlassButton>
                    </div>
                  </div>
                </>
              )}

              {/* 3. Custom Special Effect Templates */}
              {tab === 'effects' && (
                <>
                  <div className="p-3 rounded-2xl bg-[var(--cf-accent-1)]/10 border border-[var(--cf-accent-1)]/25 space-y-2">
                    <div className="text-xs font-semibold">
                      {t(
                        '新增特殊效果词段（用 {n} 代表可调数值）',
                        'Add Effect Segment (use {n} for numeric value)'
                      )}
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                      <input
                        value={newEffLabel}
                        onChange={(e) => setNewEffLabel(e.target.value)}
                        placeholder={t('按钮简称（如：穿透）', 'Label (e.g. Pierce)')}
                        className="liquid-input px-2.5 py-1.5 text-xs rounded-xl"
                      />
                      <input
                        value={newEffTemplate}
                        onChange={(e) => setNewEffTemplate(e.target.value)}
                        placeholder={t('模板如：造成 {n} 点穿透伤害', 'Template: Deal {n} piercing dmg')}
                        className="liquid-input sm:col-span-2 px-2.5 py-1.5 text-xs rounded-xl"
                      />
                      <input
                        value={newEffTag}
                        onChange={(e) => setNewEffTag(e.target.value)}
                        placeholder={t('自动附带Tag(可选)', 'Auto Tag (optional)')}
                        className="liquid-input px-2.5 py-1.5 text-xs rounded-xl"
                      />
                    </div>
                    <div className="flex flex-wrap items-center gap-3 text-xs">
                      <label className="inline-flex items-center gap-1.5 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={newEffHasVal}
                          onChange={(e) => setNewEffHasVal(e.target.checked)}
                        />
                        {t('带数值 {n}', 'Has value {n}')}
                      </label>
                      {newEffHasVal && (
                        <label className="inline-flex items-center gap-1">
                          {t('默认值', 'Default')}
                          <input
                            type="number"
                            value={newEffDefault}
                            onChange={(e) =>
                              setNewEffDefault(Number(e.target.value) || 0)
                            }
                            className="liquid-input w-14 px-1.5 py-0.5 rounded-lg text-center"
                          />
                        </label>
                      )}
                      <select
                        value={newEffCategory}
                        onChange={(e) =>
                          setNewEffCategory(e.target.value as EffectCategory)
                        }
                        className="liquid-input px-2 py-1 rounded-lg text-xs"
                      >
                        <option value="offense">{t('进攻', 'Offense')}</option>
                        <option value="defense">{t('防御', 'Defense')}</option>
                        <option value="support">{t('辅助', 'Support')}</option>
                        <option value="special">{t('特殊', 'Special')}</option>
                      </select>
                      <input
                        type="color"
                        value={newEffColor}
                        onChange={(e) => setNewEffColor(e.target.value)}
                        className="w-7 h-7 rounded cursor-pointer bg-transparent"
                      />
                      <GlassButton
                        variant="primary"
                        size="xs"
                        className="ml-auto"
                        onClick={() => {
                          if (!newEffLabel.trim() || !newEffTemplate.trim()) return;
                          addEffectTemplate({
                            label: newEffLabel.trim(),
                            template: newEffTemplate.trim(),
                            hasValue: newEffHasVal,
                            defaultValue: newEffDefault,
                            color: newEffColor,
                            category: newEffCategory,
                            autoTag: newEffTag.trim() || undefined,
                          });
                          setNewEffLabel('');
                          setNewEffTag('');
                        }}
                      >
                        <Plus className="w-3.5 h-3.5" />
                        {t('添加到词段栏', 'Add Segment')}
                      </GlassButton>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {project.effectTemplates.map((tpl) => (
                      <div
                        key={tpl.id}
                        className="p-2.5 rounded-2xl bg-black/15 border border-[var(--cf-border)] flex items-center justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span
                              className="w-2.5 h-2.5 rounded-full shrink-0"
                              style={{ backgroundColor: tpl.color }}
                            />
                            <span className="text-xs font-semibold truncate">
                              {tpl.label}
                            </span>
                            {tpl.autoTag && (
                              <span className="text-[10px] px-1.5 rounded-full bg-black/15 border border-[var(--cf-border)]">
                                #{tpl.autoTag}
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] opacity-65 truncate mt-0.5">
                            {tpl.template}
                          </div>
                        </div>
                        <button
                          onClick={() => deleteEffectTemplate(tpl.id)}
                          className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-500/15 cursor-pointer shrink-0"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                </>
              )}

              {/* 4. Keywords */}
              {tab === 'keywords' && (
                <>
                  <div className="p-3 rounded-2xl bg-[var(--cf-accent-1)]/10 border border-[var(--cf-accent-1)]/25 flex flex-wrap gap-2">
                    <input
                      type="color"
                      value={newKwColor}
                      onChange={(e) => setNewKwColor(e.target.value)}
                      className="w-8 h-8 rounded-lg cursor-pointer bg-transparent"
                    />
                    <input
                      value={newKwName}
                      onChange={(e) => setNewKwName(e.target.value)}
                      placeholder={t('关键词名称（如：保留、易伤）', 'Keyword name...')}
                      className="liquid-input w-36 px-2.5 py-1.5 text-xs rounded-xl"
                    />
                    <input
                      value={newKwDesc}
                      onChange={(e) => setNewKwDesc(e.target.value)}
                      placeholder={t('关键词说明...', 'Description...')}
                      className="liquid-input flex-1 min-w-[160px] px-2.5 py-1.5 text-xs rounded-xl"
                    />
                    <GlassButton
                      variant="primary"
                      size="xs"
                      onClick={() => {
                        if (!newKwName.trim()) return;
                        addKeyword({
                          name: newKwName.trim(),
                          description: newKwDesc.trim(),
                          color: newKwColor,
                        });
                        setNewKwName('');
                        setNewKwDesc('');
                      }}
                    >
                      <Plus className="w-3.5 h-3.5" />
                      {t('添加', 'Add')}
                    </GlassButton>
                  </div>

                  <div className="space-y-2">
                    {project.keywords.map((kw) => (
                      <div
                        key={kw.id}
                        className="p-2.5 rounded-2xl bg-black/15 border border-[var(--cf-border)] flex items-center gap-2"
                      >
                        <input
                          type="color"
                          value={kw.color}
                          onChange={(e) =>
                            updateKeyword(kw.id, { color: e.target.value })
                          }
                          className="w-7 h-7 rounded cursor-pointer bg-transparent shrink-0"
                        />
                        <input
                          value={kw.name}
                          onChange={(e) =>
                            updateKeyword(kw.id, { name: e.target.value })
                          }
                          className="liquid-input w-28 px-2 py-1 text-xs font-semibold rounded-xl"
                        />
                        <input
                          value={kw.description}
                          onChange={(e) =>
                            updateKeyword(kw.id, { description: e.target.value })
                          }
                          className="liquid-input flex-1 px-2.5 py-1 text-xs rounded-xl"
                        />
                        <button
                          onClick={() => deleteKeyword(kw.id)}
                          className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-500/15 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                </>
              )}

              {/* 5. Forms & Custom Fields */}
              {tab === 'forms' && (
                <div className="space-y-5">
                  <div className="space-y-2">
                    <div className="text-xs font-semibold">
                      {t(
                        '卡牌形态列表（支持多形态变体）',
                        'Card Forms (Multi-variant support)'
                      )}
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {project.forms.map((f) => (
                        <span
                          key={f}
                          className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs bg-[var(--cf-accent-1)]/18 text-[var(--cf-accent-1)] border border-[var(--cf-accent-1)]/35 font-medium"
                        >
                          {f}
                          {project.forms.length > 1 && (
                            <button
                              onClick={() => deleteForm(f)}
                              className="hover:text-rose-500 cursor-pointer"
                            >
                              <X className="w-3 h-3" />
                            </button>
                          )}
                        </span>
                      ))}
                    </div>
                    <div className="flex gap-2">
                      <input
                        value={newFormName}
                        onChange={(e) => setNewFormName(e.target.value)}
                        placeholder={t('新增形态名称（如：觉醒、过载）...', 'New form name...')}
                        className="liquid-input flex-1 px-3 py-1.5 text-xs rounded-xl"
                      />
                      <GlassButton
                        variant="primary"
                        size="xs"
                        onClick={() => {
                          if (!newFormName.trim()) return;
                          addForm(newFormName.trim());
                          setNewFormName('');
                        }}
                      >
                        <Plus className="w-3.5 h-3.5" />
                        {t('添加形态', 'Add Form')}
                      </GlassButton>
                    </div>
                  </div>

                  <div className="space-y-2 pt-3 border-t border-[var(--cf-border)]">
                    <div className="text-xs font-semibold">
                      {t(
                        '自定义扩展字段（同步出现在编辑面板与 MD / Excel 导表中）',
                        'Custom Fields (Synced to editor & MD / Excel exports)'
                      )}
                    </div>
                    <div className="flex gap-2">
                      <input
                        value={newFldName}
                        onChange={(e) => setNewFldName(e.target.value)}
                        placeholder={t('字段名称（如：冷却回合、耐久度）', 'Field name (e.g. Cooldown)')}
                        className="liquid-input flex-1 px-3 py-1.5 text-xs rounded-xl"
                      />
                      <select
                        value={newFldType}
                        onChange={(e) =>
                          setNewFldType(e.target.value as 'number' | 'text')
                        }
                        className="liquid-input px-2.5 py-1.5 text-xs rounded-xl"
                      >
                        <option value="number">{t('数值', 'Number')}</option>
                        <option value="text">{t('文本', 'Text')}</option>
                      </select>
                      <GlassButton
                        variant="primary"
                        size="xs"
                        onClick={() => {
                          if (!newFldName.trim()) return;
                          addCustomFieldDef({
                            name: newFldName.trim(),
                            type: newFldType,
                            defaultValue: newFldType === 'number' ? 0 : '',
                            color: '#38bdf8',
                          });
                          setNewFldName('');
                        }}
                      >
                        <Plus className="w-3.5 h-3.5" />
                        {t('添加字段', 'Add Field')}
                      </GlassButton>
                    </div>

                    <div className="space-y-1.5">
                      {project.customFieldDefs.map((fld) => (
                        <div
                          key={fld.id}
                          className="p-2 rounded-xl bg-black/15 border border-[var(--cf-border)] flex items-center justify-between text-xs"
                        >
                          <span>
                            <strong>{fld.name}</strong>{' '}
                            <span className="opacity-60">
                              ({fld.type === 'number' ? t('数值', 'Number') : t('文本', 'Text')})
                            </span>
                          </span>
                          <button
                            onClick={() => deleteCustomFieldDef(fld.id)}
                            className="p-1 text-rose-500 hover:bg-rose-500/15 rounded-lg cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ))}
                      {project.customFieldDefs.length === 0 && (
                        <p className="text-[11px] opacity-55">
                          {t(
                            '暂无自定义扩展字段（费用/攻击/格挡/治疗已内置）',
                            'No custom fields yet (Cost / Attack / Block / Heal are built-in)'
                          )}
                        </p>
                      )}
                    </div>
                  </div>
                </div>
              )}
            </div>
          </GlassPanel>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
