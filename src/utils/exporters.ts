import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import ExcelJS from 'exceljs';
import JSZip from 'jszip';
import {
  BackpackItemCategory,
  CardItem,
  countShapeCells,
  EnemyTier,
  IntentType,
  ProjectData,
  RelicTier,
  renderCardDescription,
  renderSegmentsText,
  rgbToHex,
  shapeToAscii,
} from '../types/card';
import { convertProjectToLegacy } from './legacyCompat';
import { CARD_H, CARD_W, SvgCardCanvas } from '../components/SvgCardCanvas';

const BP_CAT_CN: Record<BackpackItemCategory, string> = {
  consumable: '消耗品',
  weapon: '武器',
  equipment: '装备',
  material: '素材',
  key: '关键道具',
  relic: '遗物',
};

const ENEMY_TIER_CN: Record<EnemyTier, string> = {
  normal: '普通',
  elite: '精英',
  boss: '首领',
};

const INTENT_TYPE_CN: Record<IntentType, string> = {
  attack: '攻击',
  defend: '格挡',
  buff: '强化',
  debuff: '减益',
  summon: '召唤',
  special: '特殊',
};

const RELIC_TIER_CN: Record<RelicTier, string> = {
  starter: '初始',
  common: '普通',
  uncommon: '罕见',
  rare: '稀有',
  boss: '首领',
  event: '事件',
  shop: '商店',
};

function mdCell(text: string | undefined): string {
  return (text ?? '')
    .replace(/\r?\n/g, '<br/>')
    .replace(/\|/g, '\\|');
}

export function triggerDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

/** 1. JSON Export (CardForge Native or Legacy Compatible) */
export function exportProjectJson(
  project: ProjectData,
  cards: CardItem[],
  mode: 'native' | 'legacy'
) {
  const safeName = (project.projectName || 'rogue-forge').replace(/[\\/:*?"<>|]/g, '_');
  if (mode === 'legacy') {
    const payload = convertProjectToLegacy(project, cards);
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: 'application/json;charset=utf-8',
    });
    triggerDownload(blob, `${safeName}_compat.json`);
  } else {
    const payload: ProjectData = { ...project, cards };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: 'application/json;charset=utf-8',
    });
    triggerDownload(blob, `${safeName}_project.json`);
  }
}

/** 2. Markdown Export */
export function exportProjectMarkdown(project: ProjectData, cards: CardItem[]) {
  const classMap = new Map(project.classes.map((c) => [c.id, c]));
  const rarityMap = new Map(project.rarities.map((r) => [r.id, r]));
  const safeName = (project.projectName || 'rogue-forge').replace(/[\\/:*?"<>|]/g, '_');

  const lines: string[] = [];
  lines.push(`# ${project.projectName}`);
  lines.push('');
  lines.push(`> 导出时间：${new Date().toLocaleString()} · 共 ${cards.length} 张卡牌`);
  lines.push('');

  // Summary Table
  lines.push('## 卡牌总览表');
  lines.push('');
  const customHeaders = project.customFieldDefs.map((f) => f.name);
  lines.push(
    `| 名称 | 类型 | 职业 | 品质 (RGB) | 费用 | 攻击 | 格挡 | 治疗 | Tags | 效果描述 |${
      customHeaders.length ? ` ${customHeaders.join(' | ')} |` : ''
    }`
  );
  lines.push(
    `| --- | --- | --- | --- | :---: | :---: | :---: | :---: | --- | --- |${
      customHeaders.length ? customHeaders.map(() => ' --- |').join('') : ''
    }`
  );

  for (const card of cards) {
    const cls = mdCell(classMap.get(card.classId)?.name ?? '-');
    const job = mdCell(card.job?.trim() || '-');
    const rar = rarityMap.get(card.rarityId);
    const rarStr = rar
      ? `${mdCell(rar.name)} \`rgb(${rar.rgb.r},${rar.rgb.g},${rar.rgb.b})\``
      : '-';
    const desc = mdCell(renderCardDescription(card, project.effectTemplates));
    const tags = card.tags.map((t) => `\`#${mdCell(t)}\``).join(' ') || '-';
    const customVals = project.customFieldDefs.map((f) =>
      mdCell(String(card.customFields[f.id] ?? ''))
    );
    const costStr =
      !Number.isFinite(card.cost) || card.cost < 0 ? '—' : String(card.cost);

    lines.push(
      `| **${mdCell(card.name)}** | ${cls} | ${job} | ${rarStr} | ${costStr} | ${card.attack ?? '-'} | ${
        card.block ?? '-'
      } | ${card.heal ?? '-'} | ${tags} | ${desc} |${
        customVals.length ? ` ${customVals.join(' | ')} |` : ''
      }`
    );
  }

  // Multi-form details if any card has variants
  const multiFormCards = cards.filter((c) => c.variants && c.variants.length > 1);
  if (multiFormCards.length > 0) {
    lines.push('');
    lines.push('## 多形态详情');
    lines.push('');
    for (const card of multiFormCards) {
      lines.push(`### ${card.name}`);
      for (const v of card.variants ?? []) {
        const text =
          v.segments && v.segments.length > 0
            ? renderSegmentsText(v.segments, project.effectTemplates)
            : v.text;
        lines.push(`- **${v.label}**：${text.replace(/\r?\n/g, ' / ')}`);
      }
      lines.push('');
    }
  }

  // Keywords Glossary
  if (project.keywords.length > 0) {
    lines.push('');
    lines.push('## 关键词词典');
    lines.push('');
    for (const kw of project.keywords) {
      lines.push(`- **${kw.name}**：${kw.description}`);
    }
  }

  // Events
  const events = project.events ?? [];
  if (events.length > 0) {
    const enemyNameMap = new Map(
      (project.enemies ?? []).map((en) => [en.id, en.name])
    );
    lines.push('');
    lines.push('## 事件与奇遇');
    lines.push('');
    for (const evt of events) {
      const stageTitleMap = new Map(
        evt.stages.map((s, i) => [s.id, s.title || `Step ${i + 1}`])
      );
      lines.push(`### ${evt.title}（${evt.category === 'chain' ? '多阶段连锁' : '单阶段'} · ${evt.act}）`);
      if (evt.background) lines.push(`> ${evt.background}`);
      for (const stg of evt.stages) {
        lines.push(`- **${stg.title}**${stg.triggerCondition ? `（条件：${stg.triggerCondition}）` : ''}：${stg.description}`);
        for (const ch of stg.choices) {
          const nextTitle = ch.nextStageId
            ? stageTitleMap.get(ch.nextStageId)
            : undefined;
          const battleEnemy = ch.battleEnemyId
            ? enemyNameMap.get(ch.battleEnemyId)
            : undefined;
          const parts = [
            ch.condition ? `条件:${ch.condition}` : '',
            ch.cost ? `代价:${ch.cost}` : '',
            ch.reward ? `收益:${ch.reward}` : '',
            nextTitle ? `后续节点:→ ${nextTitle}` : '',
            battleEnemy ? `战斗敌人:${battleEnemy}` : '',
            ch.flagSet ? `标记:${ch.flagSet}` : '',
          ].filter(Boolean);
          lines.push(`  - [${ch.label}] ${parts.join(' | ')}`);
        }
      }
      lines.push('');
    }
  }

  // Backpack Items (including Relics)
  const bpItems = project.backpackItems ?? [];
  const cardNameMap = new Map(project.cards.map((c) => [c.id, c.name]));
  if (bpItems.length > 0) {
    lines.push('');
    lines.push('## 物品与遗物');
    lines.push('');
    lines.push('| 名称 | 分类 | 触发/品阶 | 绑定卡牌 | 占格形状 | 格数 | 价格 | 效果 | 描述 |');
    lines.push('| --- | --- | --- | --- | --- | :---: | :---: | --- | --- |');
    for (const item of bpItems) {
      const triggerOrTier = [
        item.relicTier ? RELIC_TIER_CN[item.relicTier] ?? item.relicTier : '',
        item.trigger ?? '',
      ]
        .filter(Boolean)
        .join(' / ');
      const linkedText = (item.linkedCards ?? [])
        .map((lc) => {
          const name = cardNameMap.get(lc.cardId);
          return name ? `${name}×${lc.count}` : null;
        })
        .filter(Boolean)
        .join('、');
      lines.push(
        `| **${mdCell(item.name)}** | ${BP_CAT_CN[item.category] ?? item.category} | ${mdCell(triggerOrTier || '-')} | ${mdCell(linkedText || '-')} | \`${shapeToAscii(item.shape)}\` | ${countShapeCells(item.shape)} | ${item.price} | ${mdCell(item.effectText)} | ${mdCell(item.description)} |`
      );
    }
  }

  // Enemies
  const enemies = project.enemies ?? [];
  if (enemies.length > 0) {
    lines.push('');
    lines.push('## 敌人图鉴');
    lines.push('');
    for (const en of enemies) {
      lines.push(`### ${en.name}（${ENEMY_TIER_CN[en.tier] ?? en.tier} · ${en.act} · HP ${en.hpMin}~${en.hpMax}）`);
      if (en.passives) lines.push(`- 被动：${en.passives}`);
      for (const intent of en.intents) {
        lines.push(
          `- 意图 [${intent.name}] (${INTENT_TYPE_CN[intent.type] ?? intent.type}${intent.value ? ` ${intent.value}` : ''}${intent.hits && intent.hits > 1 ? `×${intent.hits}` : ''}${intent.patternNote ? ` · ${intent.patternNote}` : ''})：${intent.description}`
        );
      }
      if (en.drops) lines.push(`- 掉落：${en.drops}`);
      lines.push('');
    }
  }

  // Relics
  const relics = project.relics ?? [];
  if (relics.length > 0) {
    lines.push('');
    lines.push('## 遗物图鉴');
    lines.push('');
    lines.push('| 名称 | 品质 | 触发时机 | 效果 | 风味文案 |');
    lines.push('| --- | --- | --- | --- | --- |');
    for (const rel of relics) {
      lines.push(
        `| **${mdCell(rel.name)}** | ${RELIC_TIER_CN[rel.tier] ?? rel.tier} | ${mdCell(rel.trigger)} | ${mdCell(rel.effect)} | ${mdCell(rel.flavor)} |`
      );
    }
  }

  const blob = new Blob([lines.join('\n')], {
    type: 'text/markdown;charset=utf-8',
  });
  triggerDownload(blob, `${safeName}.md`);
}

/** 3. Excel (.xlsx) Export via ExcelJS (MIT) with Rarity RGB cell fills! */
export async function exportProjectExcel(project: ProjectData, cards: CardItem[]) {
  const classMap = new Map(project.classes.map((c) => [c.id, c]));
  const rarityMap = new Map(project.rarities.map((r) => [r.id, r]));
  const safeName = (project.projectName || 'rogue-forge').replace(/[\\/:*?"<>|]/g, '_');

  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'RogueForge Studio';
  workbook.created = new Date();

  const sheet = workbook.addWorksheet('卡牌总表', {
    views: [{ state: 'frozen', ySplit: 1 }],
  });

  const baseColumns: Partial<ExcelJS.Column>[] = [
    { header: 'ID', key: 'id', width: 16 },
    { header: '卡牌名称', key: 'name', width: 20 },
    { header: '卡牌类型', key: 'className', width: 12 },
    { header: '职业', key: 'job', width: 12 },
    { header: '品质', key: 'rarityName', width: 12 },
    { header: '品质RGB', key: 'rarityRgb', width: 16 },
    { header: '费用', key: 'cost', width: 8 },
    { header: '攻击', key: 'attack', width: 8 },
    { header: '格挡', key: 'block', width: 8 },
    { header: '治疗', key: 'heal', width: 8 },
    { header: 'Tags', key: 'tags', width: 22 },
    { header: '当前描述', key: 'description', width: 42 },
    { header: '全部形态文案', key: 'variants', width: 46 },
  ];

  for (const fld of project.customFieldDefs) {
    baseColumns.push({ header: fld.name, key: `cf_${fld.id}`, width: 14 });
  }

  sheet.columns = baseColumns;

  // Style Header Row
  const headerRow = sheet.getRow(1);
  headerRow.height = 24;
  headerRow.font = { bold: true, color: { argb: 'FFFFFFFF' }, size: 11 };
  headerRow.fill = {
    type: 'pattern',
    pattern: 'solid',
    fgColor: { argb: 'FF0F172A' },
  };
  headerRow.alignment = { vertical: 'middle', horizontal: 'center' };

  for (const card of cards) {
    const cls = classMap.get(card.classId);
    const rar = rarityMap.get(card.rarityId);
    const rarHex = rar ? rgbToHex(rar.rgb).replace('#', '') : '94A3B8';

    const variantSummary =
      card.variants && card.variants.length > 0
        ? card.variants
            .map((v) => {
              const t =
                v.segments && v.segments.length > 0
                  ? renderSegmentsText(v.segments, project.effectTemplates)
                  : v.text;
              return `[${v.label}] ${t}`;
            })
            .join('\n')
        : renderCardDescription(card, project.effectTemplates);

    const rowData: Record<string, string | number> = {
      id: card.id,
      name: card.name,
      className: cls?.name ?? '',
      job: card.job ?? '',
      rarityName: rar?.name ?? '',
      rarityRgb: rar ? `rgb(${rar.rgb.r},${rar.rgb.g},${rar.rgb.b})` : '',
      cost: !Number.isFinite(card.cost) || card.cost < 0 ? '—' : card.cost,
      attack: card.attack ?? '',
      block: card.block ?? '',
      heal: card.heal ?? '',
      tags: card.tags.join(', '),
      description: renderCardDescription(card, project.effectTemplates),
      variants: variantSummary,
    };

    for (const fld of project.customFieldDefs) {
      rowData[`cf_${fld.id}`] = card.customFields[fld.id] ?? '';
    }

    const row = sheet.addRow(rowData);
    row.alignment = { vertical: 'middle', wrapText: true };

    // Apply actual Rarity RGB fill to the rarity cell!
    const rarityCell = row.getCell('rarityName');
    rarityCell.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: `FF${rarHex}` },
    };
    const lum = rar
      ? 0.299 * rar.rgb.r + 0.587 * rar.rgb.g + 0.114 * rar.rgb.b
      : 160;
    rarityCell.font = {
      bold: true,
      color: { argb: lum > 155 ? 'FF0F172A' : 'FFFFFFFF' },
    };
    rarityCell.alignment = { vertical: 'middle', horizontal: 'center' };
  }

  // Second sheet: Keywords Glossary
  if (project.keywords.length > 0) {
    const kwSheet = workbook.addWorksheet('关键词词典');
    kwSheet.columns = [
      { header: '关键词', key: 'name', width: 18 },
      { header: '说明', key: 'desc', width: 54 },
    ];
    const kwHeader = kwSheet.getRow(1);
    kwHeader.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    kwHeader.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: 'FF0F172A' },
    };
    for (const kw of project.keywords) {
      kwSheet.addRow({ name: kw.name, desc: kw.description });
    }
  }

  // Events Sheet
  const events = project.events ?? [];
  if (events.length > 0) {
    const enemyNameMap = new Map(
      (project.enemies ?? []).map((en) => [en.id, en.name])
    );
    const evtSheet = workbook.addWorksheet('事件与奇遇');
    evtSheet.columns = [
      { header: '事件标题', key: 'title', width: 20 },
      { header: '类型', key: 'category', width: 12 },
      { header: '章节', key: 'act', width: 12 },
      { header: '节点/阶段', key: 'stage', width: 20 },
      { header: '选项', key: 'choice', width: 18 },
      { header: '流向/连线', key: 'target', width: 20 },
      { header: '条件', key: 'condition', width: 18 },
      { header: '代价', key: 'cost', width: 20 },
      { header: '收益/结算', key: 'reward', width: 28 },
      { header: '标记', key: 'flag', width: 16 },
    ];
    const h = evtSheet.getRow(1);
    h.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    h.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0F172A' } };
    for (const evt of events) {
      const stageTitleMap = new Map(
        evt.stages.map((s, i) => [s.id, s.title || `Step ${i + 1}`])
      );
      for (const stg of evt.stages) {
        if (stg.choices.length === 0) {
          evtSheet.addRow({
            title: evt.title,
            category: evt.category === 'chain' ? '多阶段连锁' : '单阶段',
            act: evt.act,
            stage: stg.title,
            choice: '（无选项）',
            target: '',
            condition: stg.triggerCondition ?? '',
            cost: '',
            reward: stg.description,
            flag: '',
          });
        } else {
          for (const ch of stg.choices) {
            const targetStr = ch.nextStageId
              ? `→ ${stageTitleMap.get(ch.nextStageId) ?? ch.nextStageId}`
              : ch.battleEnemyId
                ? `战斗: ${enemyNameMap.get(ch.battleEnemyId) ?? ch.battleEnemyId}`
                : '';
            evtSheet.addRow({
              title: evt.title,
              category: evt.category === 'chain' ? '多阶段连锁' : '单阶段',
              act: evt.act,
              stage: stg.title,
              choice: ch.label,
              target: targetStr,
              condition: ch.condition ?? '',
              cost: ch.cost ?? '',
              reward: ch.reward ?? '',
              flag: ch.flagSet ?? '',
            });
          }
        }
      }
    }
  }

  // Backpack Items Sheet (including Relics)
  const bpItems = project.backpackItems ?? [];
  if (bpItems.length > 0) {
    const cardNameMap = new Map(project.cards.map((c) => [c.id, c.name]));
    const bpSheet = workbook.addWorksheet('物品与遗物');
    bpSheet.columns = [
      { header: '名称', key: 'name', width: 18 },
      { header: '分类', key: 'category', width: 12 },
      { header: '遗物来源', key: 'relicTier', width: 12 },
      { header: '触发时机', key: 'trigger', width: 16 },
      { header: '绑定卡牌', key: 'linkedCards', width: 28 },
      { header: '占格形状', key: 'shape', width: 20 },
      { header: '占格数', key: 'cells', width: 10 },
      { header: '价格', key: 'price', width: 10 },
      { header: '实际效果', key: 'effect', width: 38 },
      { header: '背景描述', key: 'desc', width: 32 },
    ];
    const h = bpSheet.getRow(1);
    h.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    h.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0F172A' } };
    for (const item of bpItems) {
      const linkedText = (item.linkedCards ?? [])
        .map((lc) => {
          const name = cardNameMap.get(lc.cardId);
          return name ? `${name}×${lc.count}` : null;
        })
        .filter(Boolean)
        .join('、');
      bpSheet.addRow({
        name: item.name,
        category: BP_CAT_CN[item.category] ?? item.category,
        relicTier: item.relicTier ? RELIC_TIER_CN[item.relicTier] ?? item.relicTier : '',
        trigger: item.trigger ?? '',
        linkedCards: linkedText,
        shape: shapeToAscii(item.shape),
        cells: countShapeCells(item.shape),
        price: item.price,
        effect: item.effectText,
        desc: item.description,
      });
    }
  }

  // Enemies Sheet
  const enemies = project.enemies ?? [];
  if (enemies.length > 0) {
    const enSheet = workbook.addWorksheet('敌人图鉴');
    enSheet.columns = [
      { header: '名称', key: 'name', width: 18 },
      { header: '定位', key: 'tier', width: 10 },
      { header: '章节', key: 'act', width: 12 },
      { header: '血量范围', key: 'hp', width: 14 },
      { header: '被动特性', key: 'passives', width: 32 },
      { header: '意图行动序列', key: 'intents', width: 48 },
      { header: '掉落', key: 'drops', width: 26 },
    ];
    const h = enSheet.getRow(1);
    h.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    h.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0F172A' } };
    for (const en of enemies) {
      enSheet.addRow({
        name: en.name,
        tier: ENEMY_TIER_CN[en.tier] ?? en.tier,
        act: en.act,
        hp: `${en.hpMin}~${en.hpMax}`,
        passives: en.passives,
        intents: en.intents
          .map(
            (i) =>
              `[${i.name}] ${INTENT_TYPE_CN[i.type] ?? i.type}${i.value ? ` ${i.value}` : ''}${i.hits && i.hits > 1 ? `×${i.hits}` : ''}${i.patternNote ? ` (${i.patternNote})` : ''} - ${i.description}`
          )
          .join('\n'),
        drops: en.drops,
      });
    }
  }

  // Relics Sheet
  const relics = project.relics ?? [];
  if (relics.length > 0) {
    const relSheet = workbook.addWorksheet('遗物图鉴');
    relSheet.columns = [
      { header: '名称', key: 'name', width: 18 },
      { header: '品质', key: 'tier', width: 12 },
      { header: '触发时机', key: 'trigger', width: 16 },
      { header: '遗物效果', key: 'effect', width: 40 },
      { header: '风味文案', key: 'flavor', width: 34 },
    ];
    const h = relSheet.getRow(1);
    h.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    h.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0F172A' } };
    for (const rel of relics) {
      relSheet.addRow({
        name: rel.name,
        tier: RELIC_TIER_CN[rel.tier] ?? rel.tier,
        trigger: rel.trigger,
        effect: rel.effect,
        flavor: rel.flavor,
      });
    }
  }

  const buffer = await workbook.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  triggerDownload(blob, `${safeName}.xlsx`);
}

/** 4. Pure SVG -> HiDPI Image / Canvas Renderer */
async function renderCardToImage(
  card: CardItem,
  project: ProjectData
): Promise<HTMLImageElement> {
  const rawMarkup = renderToStaticMarkup(
    React.createElement(SvgCardCanvas, {
      card,
      layout: project.layout,
      classes: project.classes,
      rarities: project.rarities,
      effectTemplates: project.effectTemplates,
      editableLayout: false,
    })
  );

  // Ensure explicit width/height on serialized SVG for cross-browser Image rendering
  const markup = rawMarkup.replace(
    '<svg ',
    `<svg width="${CARD_W}" height="${CARD_H}" `
  );

  const svgBlob = new Blob([markup], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(svgBlob);

  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = (err) => {
      URL.revokeObjectURL(url);
      reject(err);
    };
    img.src = url;
  });
}

export async function exportSingleCardPng(
  card: CardItem,
  project: ProjectData,
  scale = 2
) {
  const img = await renderCardToImage(card, project);
  const canvas = document.createElement('canvas');
  canvas.width = CARD_W * scale;
  canvas.height = CARD_H * scale;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

  const blob = await new Promise<Blob | null>((res) =>
    canvas.toBlob(res, 'image/png')
  );
  if (!blob) return;
  const safeName = (card.name || card.id).replace(/[\\/:*?"<>|]/g, '_');
  triggerDownload(blob, `${safeName}.png`);
}

export type PageGridPreset = '3x3' | '2x4' | '2x2' | '1x1';

export async function exportPagedScreenshots(
  project: ProjectData,
  cards: CardItem[],
  preset: PageGridPreset,
  onProgress?: (current: number, total: number) => void
) {
  if (cards.length === 0) return;
  const safeProject = (project.projectName || 'card-forge').replace(
    /[\\/:*?"<>|]/g,
    '_'
  );

  // Individual card PNGs packed into a ZIP
  if (preset === '1x1') {
    const zip = new JSZip();
    const scale = 2;
    for (let i = 0; i < cards.length; i++) {
      const card = cards[i];
      onProgress?.(i + 1, cards.length);
      const img = await renderCardToImage(card, project);
      const canvas = document.createElement('canvas');
      canvas.width = CARD_W * scale;
      canvas.height = CARD_H * scale;
      const ctx = canvas.getContext('2d');
      ctx?.drawImage(img, 0, 0, canvas.width, canvas.height);
      const blob = await new Promise<Blob | null>((res) =>
        canvas.toBlob(res, 'image/png')
      );
      if (blob) {
        const idxStr = String(i + 1).padStart(2, '0');
        const safeCard = (card.name || card.id).replace(/[\\/:*?"<>|]/g, '_');
        zip.file(`${idxStr}_${safeCard}.png`, blob);
      }
    }
    const zipBlob = await zip.generateAsync({ type: 'blob' });
    triggerDownload(zipBlob, `${safeProject}_cards_png.zip`);
    return;
  }

  // Multi-card paged contact sheets (e.g. 3x3 = 9 cards per page)
  const [cols, rows] =
    preset === '3x3' ? [3, 3] : preset === '2x4' ? [4, 2] : [2, 2];
  const perPage = cols * rows;
  const totalPages = Math.ceil(cards.length / perPage);
  const scale = 1.6;
  const gap = Math.round(22 * scale);
  const pad = Math.round(36 * scale);
  const headerH = Math.round(44 * scale);

  const cardW = Math.round(CARD_W * scale);
  const cardH = Math.round(CARD_H * scale);
  const sheetW = pad * 2 + cols * cardW + (cols - 1) * gap;
  const sheetH = pad * 2 + headerH + rows * cardH + (rows - 1) * gap;

  const pageBlobs: Array<{ name: string; blob: Blob }> = [];

  for (let p = 0; p < totalPages; p++) {
    onProgress?.(p + 1, totalPages);
    const slice = cards.slice(p * perPage, (p + 1) * perPage);
    const canvas = document.createElement('canvas');
    canvas.width = sheetW;
    canvas.height = sheetH;
    const ctx = canvas.getContext('2d');
    if (!ctx) continue;

    // Luminous soft dark gradient page backdrop
    const grad = ctx.createLinearGradient(0, 0, sheetW, sheetH);
    grad.addColorStop(0, '#0b1120');
    grad.addColorStop(0.5, '#111827');
    grad.addColorStop(1, '#090d16');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, sheetW, sheetH);

    // Page header
    ctx.fillStyle = 'rgba(248, 250, 252, 0.85)';
    ctx.font = `600 ${Math.round(18 * scale)}px -apple-system, BlinkMacSystemFont, "PingFang SC", "Microsoft YaHei", sans-serif`;
    ctx.fillText(
      `${project.projectName}  ·  第 ${p + 1} / ${totalPages} 页  (${slice.length} 张)`,
      pad,
      pad + Math.round(22 * scale)
    );

    for (let i = 0; i < slice.length; i++) {
      const col = i % cols;
      const row = Math.floor(i / cols);
      const x = pad + col * (cardW + gap);
      const y = pad + headerH + row * (cardH + gap);
      const img = await renderCardToImage(slice[i], project);
      ctx.drawImage(img, x, y, cardW, cardH);
    }

    const blob = await new Promise<Blob | null>((res) =>
      canvas.toBlob(res, 'image/png')
    );
    if (blob) {
      pageBlobs.push({
        name: `page_${String(p + 1).padStart(2, '0')}.png`,
        blob,
      });
    }
  }

  if (pageBlobs.length === 1) {
    triggerDownload(pageBlobs[0].blob, `${safeProject}_page_01.png`);
  } else {
    const zip = new JSZip();
    for (const item of pageBlobs) {
      zip.file(item.name, item.blob);
    }
    const zipBlob = await zip.generateAsync({ type: 'blob' });
    triggerDownload(zipBlob, `${safeProject}_pages_${preset}.zip`);
  }
}
