import type { PartyAwardItem, PartySummaryResult } from '@xigames/shared';

export interface PartyPosterInput {
  title: string;
  roomTitle?: string;
  playerCount: number;
  matchCount: number;
  sessionDurationSec: number;
  totalPlayDurationSec?: number;
  awards?: PartyAwardItem[];
  summary?: PartySummaryResult | null;
  artworks?: Array<{ title: string; caption: string }>;
}

function truncateText(text: string, maxChars: number): string {
  const chars = Array.from(text.trim());
  if (chars.length <= maxChars) return chars.join('');
  return `${chars.slice(0, Math.max(1, maxChars - 1)).join('')}…`;
}

function formatDuration(sec: number): string {
  if (sec < 60) return `${sec} 秒`;
  const m = Math.round(sec / 60);
  if (m < 60) return `${m} 分钟`;
  const h = Math.floor(m / 60);
  const rem = m % 60;
  return rem > 0 ? `${h} 小时 ${rem} 分` : `${h} 小时`;
}

function wrapLines(text: string, maxCharsPerLine: number): string[] {
  const chars = Array.from(text);
  const lines: string[] = [];
  for (let i = 0; i < chars.length; i += maxCharsPerLine) {
    lines.push(chars.slice(i, i + maxCharsPerLine).join(''));
  }
  return lines;
}

/**
 * 绘制暖木风聚会战报 PNG 海报（750px 窄屏友好）。
 * 仅使用传入的经授权公开字段，长昵称自动截断，缺头像以默认图标兜底。
 */
export function renderPartyPosterDataUrl(input: PartyPosterInput): string | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  const width = 750;
  const unlockedAwards = (input.awards ?? []).filter((a) => a.holders.length > 0);
  const artworks = input.artworks ?? [];
  const summaryLines = (input.summary?.paragraphs ?? [])
    .flatMap((p) => wrapLines(p, 26))
    .slice(0, 6);

  const height =
    280 +
    (summaryLines.length > 0 ? 70 + summaryLines.length * 32 : 0) +
    (unlockedAwards.length > 0 ? 70 + unlockedAwards.length * 76 : 0) +
    (artworks.length > 0 ? 70 + artworks.length * 52 : 0) +
    70;

  canvas.width = width;
  canvas.height = Math.max(460, height);
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  // 暖木酒馆羊皮纸背景与双层鎏金画框
  ctx.fillStyle = '#EDE3D3';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.fillStyle = '#FAF4EA';
  ctx.fillRect(28, 28, width - 56, canvas.height - 56);
  ctx.strokeStyle = 'rgba(116, 76, 42, 0.34)';
  ctx.lineWidth = 2;
  ctx.strokeRect(28, 28, width - 56, canvas.height - 56);

  ctx.strokeStyle = 'rgba(184, 98, 10, 0.35)';
  ctx.lineWidth = 1;
  ctx.strokeRect(38, 38, width - 76, canvas.height - 76);

  // 四角鎏金折角装饰线
  ctx.strokeStyle = '#B8620A';
  ctx.lineWidth = 2.5;
  const c = 18;
  const x1 = 44;
  const y1 = 44;
  const x2 = width - 44;
  const y2 = canvas.height - 44;
  ctx.beginPath();
  ctx.moveTo(x1, y1 + c);
  ctx.lineTo(x1, y1);
  ctx.lineTo(x1 + c, y1);
  ctx.moveTo(x2 - c, y1);
  ctx.lineTo(x2, y1);
  ctx.lineTo(x2, y1 + c);
  ctx.moveTo(x1, y2 - c);
  ctx.lineTo(x1, y2);
  ctx.lineTo(x1 + c, y2);
  ctx.moveTo(x2 - c, y2);
  ctx.lineTo(x2, y2);
  ctx.lineTo(x2, y2 - c);
  ctx.stroke();

  let y = 84;
  // 深胡桃木烫金眉题铭牌（自适应文本宽度，保持左右 14px 对称内边距）
  const eyebrowText = '嘻游宝盒 · 今晚聚会战报';
  ctx.font = '400 18px "Noto Sans SC", system-ui, sans-serif';
  const measuredEyebrowWidth =
    typeof ctx.measureText === 'function' ? ctx.measureText(eyebrowText).width : 198;
  ctx.fillStyle = '#2A1A11';
  ctx.fillRect(56, y - 26, Math.ceil(measuredEyebrowWidth) + 28, 34);
  ctx.fillStyle = '#FBBF24';
  ctx.fillText(eyebrowText, 70, y - 3);

  y += 46;
  ctx.fillStyle = '#2C221A';
  ctx.font = '400 34px "Noto Sans SC", system-ui, sans-serif';
  ctx.fillText(truncateText(input.title || '今晚聚会', 18), 56, y);

  y += 38;
  ctx.fillStyle = '#756658';
  ctx.font = '400 20px "Noto Sans SC", system-ui, sans-serif';
  const statsLine = `${input.playerCount} 人参与 · ${input.matchCount} 局有效结算 · 聚会 ${formatDuration(input.sessionDurationSec)}`;
  ctx.fillText(statsLine, 56, y);

  y += 28;
  ctx.strokeStyle = '#DFD2C0';
  ctx.beginPath();
  ctx.moveTo(56, y);
  ctx.lineTo(width - 56, y);
  ctx.stroke();

  if (summaryLines.length > 0) {
    y += 42;
    ctx.fillStyle = '#C4573A';
    ctx.font = '400 22px "Noto Sans SC", system-ui, sans-serif';
    ctx.fillText(input.summary?.source === 'ai' ? 'AI 聚会总结' : '本场总结', 56, y);
    y += 34;
    ctx.fillStyle = '#3E3127';
    ctx.font = '400 20px "Noto Sans SC", system-ui, sans-serif';
    for (const line of summaryLines) {
      ctx.fillText(line, 56, y);
      y += 32;
    }
  }

  if (unlockedAwards.length > 0) {
    y += 34;
    ctx.fillStyle = '#C4943E';
    ctx.font = '400 22px "Noto Sans SC", system-ui, sans-serif';
    ctx.fillText('本场趣味称号', 56, y);
    y += 24;

    for (const award of unlockedAwards) {
      y += 42;
      ctx.fillStyle = '#2C221A';
      ctx.font = '400 22px "Noto Sans SC", system-ui, sans-serif';
      const holderNames = award.holders
        .map((h) => `${h.avatar || '🦊'} ${truncateText(h.nickname || '玩家', 8)}`)
        .join('、');
      ctx.fillText(`${award.emoji} ${award.title}：${truncateText(holderNames, 20)}`, 56, y);
      y += 28;
      ctx.fillStyle = '#756658';
      ctx.font = '400 18px "Noto Sans SC", system-ui, sans-serif';
      ctx.fillText(truncateText(award.metricLabel, 32), 78, y);
    }
  }

  if (artworks.length > 0) {
    y += 38;
    ctx.fillStyle = '#4B7F52';
    ctx.font = '400 22px "Noto Sans SC", system-ui, sans-serif';
    ctx.fillText('经允许展示的作品回放', 56, y);
    y += 16;
    for (const art of artworks) {
      y += 38;
      ctx.fillStyle = '#3E3127';
      ctx.font = '400 19px "Noto Sans SC", system-ui, sans-serif';
      ctx.fillText(`🎨 ${truncateText(`${art.title} · ${art.caption}`, 30)}`, 56, y);
    }
  }

  ctx.fillStyle = '#9B8A79';
  ctx.font = '400 16px "Noto Sans SC", system-ui, sans-serif';
  ctx.fillText('由 XiGames 聚会战报生成 · 仅包含已授权公开统计', 56, canvas.height - 48);

  return canvas.toDataURL('image/png');
}

export function downloadPartyPoster(input: PartyPosterInput): boolean {
  const dataUrl = renderPartyPosterDataUrl(input);
  if (!dataUrl || typeof document === 'undefined') return false;
  const link = document.createElement('a');
  const safeName = (input.title || 'party-report').replace(/[\\/:*?"<>|\s]+/g, '-').slice(0, 32);
  link.href = dataUrl;
  link.download = `${safeName}-战报海报.png`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  return true;
}
