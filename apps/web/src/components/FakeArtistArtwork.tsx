import { useEffect, useId, useState } from 'react';
import { ChevronLeft, ChevronRight, Download, Pause, Play } from 'lucide-react';

export interface ArtworkStroke {
  id: string;
  round: number;
  turnIndex: number;
  playerId: string;
  color: string;
  width: number;
  points: Array<[number, number]>;
}

export function buildSmoothSvgPath(points: Array<[number, number]>): string {
  if (points.length === 0) return '';
  if (points.length === 1) {
    const [x, y] = points[0]!;
    return `M ${x} ${y} L ${x} ${y}`;
  }
  if (points.length === 2) {
    const [x0, y0] = points[0]!;
    const [x1, y1] = points[1]!;
    return `M ${x0} ${y0} L ${x1} ${y1}`;
  }

  let d = `M ${points[0]![0]} ${points[0]![1]}`;
  for (let i = 1; i < points.length - 1; i += 1) {
    const [cx, cy] = points[i]!;
    const [nx, ny] = points[i + 1]!;
    const mx = Math.round((cx + nx) / 2);
    const my = Math.round((cy + ny) / 2);
    d += ` Q ${cx} ${cy} ${mx} ${my}`;
  }
  const last = points[points.length - 1]!;
  d += ` L ${last[0]} ${last[1]}`;
  return d;
}

export function renderArtworkStroke(stroke: ArtworkStroke, dimmed: boolean, dashed = false) {
  const opacity = dimmed ? 0.16 : 0.96;
  if (stroke.points.length === 1) {
    const [x, y] = stroke.points[0]!;
    return (
      <circle
        key={stroke.id}
        cx={x}
        cy={y}
        r={Math.max(2, stroke.width / 2)}
        fill={stroke.color}
        opacity={opacity}
      />
    );
  }
  return (
    <path
      key={stroke.id}
      d={buildSmoothSvgPath(stroke.points)}
      fill="none"
      stroke={stroke.color}
      strokeWidth={stroke.width}
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeDasharray={dashed ? '14 10' : undefined}
      opacity={opacity}
    />
  );
}

export interface FakeArtistPosterOptions {
  strokes: ArtworkStroke[];
  secretWord: string;
  fakeWord?: string | null;
  category: string;
  fakePlayerName: string;
  winnerText: string;
  suspectStrokeNote?: string;
  legend: Array<{ name: string; color: string; isFake: boolean }>;
}

export interface BlindGalleryPosterOptions {
  artworks: Array<{
    code: string;
    authorName?: string;
    isFake?: boolean;
    strokes: Array<{ color: string; width: number; points: Array<[number, number]> }>;
  }>;
  secretWord: string;
  fakeWord?: string | null;
  category: string;
  winnerText: string;
  awards: Array<{ title: string; detail: string; winnerName?: string }>;
  showAuthors: boolean;
}

function traceRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  if (typeof ctx.roundRect === 'function') {
    ctx.roundRect(x, y, w, h, r);
    return;
  }
  const radius = Math.min(r, w / 2, h / 2);
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

/** 将《卧底画画》作品与复盘信息合成为暖木桌游风 PNG 海报并触发下载 */
export function downloadFakeArtistPoster(options: FakeArtistPosterOptions): boolean {
  if (typeof document === 'undefined') return false;
  const width = 1080;
  const fontFamily = '"PingFang SC", "Microsoft YaHei", "Noto Sans SC", sans-serif';
  const measureCanvas = document.createElement('canvas');
  const measureCtx = measureCanvas.getContext('2d');
  let legendRows = 1;
  if (measureCtx) {
    measureCtx.font = `24px ${fontFamily}`;
    let probeX = 84;
    for (const item of options.legend) {
      const label = item.isFake ? `${item.name}[卧底]` : item.name;
      const itemWidth = 28 + measureCtx.measureText(label).width + 24;
      if (probeX > 84 && probeX + itemWidth > width - 84) {
        probeX = 84;
        legendRows += 1;
      }
      probeX += itemWidth;
    }
  }
  const extraFooterH = Math.max(0, legendRows - 1) * 38 + (options.suspectStrokeNote ? 42 : 0);
  const height = 1360 + extraFooterH;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return false;

  // 暖木桌游风背景
  ctx.fillStyle = '#F7F1E5';
  ctx.fillRect(0, 0, width, height);

  // 外框卡片
  ctx.fillStyle = '#FFFDF9';
  ctx.strokeStyle = '#E5D8C5';
  ctx.lineWidth = 3;
  traceRoundedRect(ctx, 40, 40, width - 80, height - 80, 32);
  ctx.fill();
  ctx.stroke();

  // 顶部标题与结果
  ctx.fillStyle = '#8C6239';
  ctx.font = `28px ${fontFamily}`;
  ctx.fillText(`卧底画画 · ${options.category}`, 84, 114);

  ctx.fillStyle = '#2B2118';
  ctx.font = `44px ${fontFamily}`;
  const topicText = options.fakeWord
    ? `平民词「${options.secretWord}」 / 卧底词「${options.fakeWord}」`
    : `绘画主题「${options.secretWord}」`;
  ctx.fillText(topicText, 84, 174, width - 168);

  ctx.fillStyle = '#6E5A48';
  ctx.font = `26px ${fontFamily}`;
  ctx.fillText(`${options.winnerText} · 卧底：${options.fakePlayerName}`, 84, 222, width - 168);

  // 画布区域 (912x912)
  const boxX = 84;
  const boxY = 256;
  const boxSize = 912;

  ctx.fillStyle = '#FAF6EE';
  ctx.strokeStyle = '#DFD1BC';
  ctx.lineWidth = 2;
  traceRoundedRect(ctx, boxX, boxY, boxSize, boxSize, 24);
  ctx.fill();
  ctx.stroke();

  // 网格背景
  ctx.save();
  traceRoundedRect(ctx, boxX, boxY, boxSize, boxSize, 24);
  ctx.clip();

  ctx.strokeStyle = 'rgba(120, 95, 70, 0.08)';
  ctx.lineWidth = 1.5;
  const gridStep = boxSize / 10;
  for (let i = 1; i < 10; i += 1) {
    ctx.beginPath();
    ctx.moveTo(boxX + i * gridStep, boxY);
    ctx.lineTo(boxX + i * gridStep, boxY + boxSize);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(boxX, boxY + i * gridStep);
    ctx.lineTo(boxX + boxSize, boxY + i * gridStep);
    ctx.stroke();
  }

  // 绘制笔画
  const scale = boxSize / 1000;
  for (const stroke of options.strokes) {
    if (stroke.points.length === 0) continue;
    ctx.strokeStyle = stroke.color;
    ctx.fillStyle = stroke.color;
    ctx.lineWidth = Math.max(3, stroke.width * scale);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    if (stroke.points.length === 1) {
      const [px, py] = stroke.points[0]!;
      ctx.beginPath();
      ctx.arc(
        boxX + px * scale,
        boxY + py * scale,
        Math.max(2, (stroke.width * scale) / 2),
        0,
        Math.PI * 2
      );
      ctx.fill();
      continue;
    }

    ctx.beginPath();
    const [x0, y0] = stroke.points[0]!;
    ctx.moveTo(boxX + x0 * scale, boxY + y0 * scale);
    if (stroke.points.length === 2) {
      const [x1, y1] = stroke.points[1]!;
      ctx.lineTo(boxX + x1 * scale, boxY + y1 * scale);
    } else {
      for (let i = 1; i < stroke.points.length - 1; i += 1) {
        const [cx, cy] = stroke.points[i]!;
        const [nx, ny] = stroke.points[i + 1]!;
        const mx = (cx + nx) / 2;
        const my = (cy + ny) / 2;
        ctx.quadraticCurveTo(
          boxX + cx * scale,
          boxY + cy * scale,
          boxX + mx * scale,
          boxY + my * scale
        );
      }
      const last = stroke.points[stroke.points.length - 1]!;
      ctx.lineTo(boxX + last[0] * scale, boxY + last[1] * scale);
    }
    ctx.stroke();
  }
  ctx.restore();

  // 底部画手色卡图例
  let cursorX = 84;
  let cursorY = 1218;
  ctx.font = `24px ${fontFamily}`;
  for (const item of options.legend) {
    const label = item.isFake ? `${item.name}[卧底]` : item.name;
    const textWidth = ctx.measureText(label).width;
    const itemWidth = 28 + textWidth + 24;
    if (cursorX > 84 && cursorX + itemWidth > width - 84) {
      cursorX = 84;
      cursorY += 38;
    }
    ctx.fillStyle = item.color;
    ctx.beginPath();
    ctx.arc(cursorX + 10, cursorY - 8, 9, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = item.isFake ? '#C84B31' : '#3E3125';
    ctx.fillText(label, cursorX + 26, cursorY, width - 168);
    cursorX += itemWidth;
  }

  if (options.suspectStrokeNote) {
    cursorY += 42;
    ctx.fillStyle = '#B45309';
    ctx.font = `22px ${fontFamily}`;
    ctx.fillText(`关键笔：${options.suspectStrokeNote}`, 84, cursorY, width - 168);
  }

  // 右下角水印刷新标识
  ctx.fillStyle = '#9C8874';
  ctx.font = `22px ${fontFamily}`;
  const footer = 'XiGames · 聚会桌游';
  const footerWidth = ctx.measureText(footer).width;
  ctx.fillText(footer, width - 84 - footerWidth, height - 68);

  const link = document.createElement('a');
  link.download = `卧底画画-${options.secretWord}.png`;
  link.href = canvas.toDataURL('image/png');
  link.click();
  return true;
}

export function downloadBlindGalleryPoster(options: BlindGalleryPosterOptions): boolean {
  if (typeof document === 'undefined' || options.artworks.length === 0) return false;
  const cols = options.artworks.length <= 4 ? 2 : 3;
  const rows = Math.ceil(options.artworks.length / cols);
  const cellSize = 300;
  const gap = 28;
  const padX = 64;
  const headerH = 220;
  const awardsH = options.awards.length > 0 ? 72 + options.awards.length * 36 : 40;
  const width = padX * 2 + cols * cellSize + (cols - 1) * gap;
  const height = headerH + rows * (cellSize + 44) + (rows - 1) * gap + awardsH + 72;

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return false;

  const fontFamily =
    '"PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", -apple-system, BlinkMacSystemFont, sans-serif';

  ctx.fillStyle = '#F6F1E7';
  ctx.fillRect(0, 0, width, height);

  ctx.fillStyle = '#2B2118';
  ctx.font = `36px ${fontFamily}`;
  ctx.fillText(`卧底画画 · 同时盲画展 · ${options.secretWord}`, padX, 86, width - padX * 2);

  ctx.fillStyle = '#7A6754';
  ctx.font = `24px ${fontFamily}`;
  const sub = options.fakeWord
    ? `大类：${options.category} · 卧底词：${options.fakeWord} · ${options.winnerText}`
    : `大类：${options.category} · ${options.winnerText}`;
  ctx.fillText(sub, padX, 136, width - padX * 2);

  options.artworks.forEach((art, idx) => {
    const col = idx % cols;
    const row = Math.floor(idx / cols);
    const x = padX + col * (cellSize + gap);
    const y = headerH + row * (cellSize + 44 + gap);

    ctx.fillStyle = '#FFFFFF';
    traceRoundedRect(ctx, x, y, cellSize, cellSize, 16);
    ctx.fill();
    ctx.strokeStyle = '#DDD2C3';
    ctx.lineWidth = 2;
    ctx.stroke();

    const scale = cellSize / 1000;
    ctx.save();
    traceRoundedRect(ctx, x, y, cellSize, cellSize, 16);
    ctx.clip();
    for (const stroke of art.strokes) {
      if (stroke.points.length === 0) continue;
      ctx.strokeStyle = stroke.color;
      ctx.fillStyle = stroke.color;
      ctx.lineWidth = Math.max(2, stroke.width * scale);
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      if (stroke.points.length === 1) {
        const [px, py] = stroke.points[0]!;
        ctx.beginPath();
        ctx.arc(
          x + px * scale,
          y + py * scale,
          Math.max(2, (stroke.width * scale) / 2),
          0,
          Math.PI * 2
        );
        ctx.fill();
        continue;
      }
      ctx.beginPath();
      const [x0, y0] = stroke.points[0]!;
      ctx.moveTo(x + x0 * scale, y + y0 * scale);
      if (stroke.points.length === 2) {
        const [x1, y1] = stroke.points[1]!;
        ctx.lineTo(x + x1 * scale, y + y1 * scale);
      } else {
        for (let i = 1; i < stroke.points.length - 1; i += 1) {
          const [cx, cy] = stroke.points[i]!;
          const [nx, ny] = stroke.points[i + 1]!;
          const mx = (cx + nx) / 2;
          const my = (cy + ny) / 2;
          ctx.quadraticCurveTo(x + cx * scale, y + cy * scale, x + mx * scale, y + my * scale);
        }
        const last = stroke.points[stroke.points.length - 1]!;
        ctx.lineTo(x + last[0] * scale, y + last[1] * scale);
      }
      ctx.stroke();
    }
    ctx.restore();

    ctx.fillStyle = art.isFake && options.showAuthors ? '#C84B31' : '#3E3125';
    ctx.font = `22px ${fontFamily}`;
    const caption =
      options.showAuthors && art.authorName
        ? `${art.code} · ${art.authorName}${art.isFake ? ' [卧底]' : ''}`
        : art.code;
    ctx.fillText(caption, x + 6, y + cellSize + 30, cellSize - 12);
  });

  if (options.awards.length > 0) {
    let ay = headerH + rows * (cellSize + 44 + gap) + 20;
    ctx.fillStyle = '#8C5E2A';
    ctx.font = `24px ${fontFamily}`;
    ctx.fillText('本局趣味奖项', padX, ay, width - padX * 2);
    ay += 34;
    ctx.fillStyle = '#3E3125';
    ctx.font = `20px ${fontFamily}`;
    for (const award of options.awards) {
      const winnerPrefix = options.showAuthors && award.winnerName ? `${award.winnerName} · ` : '';
      ctx.fillText(`${award.title}：${winnerPrefix}${award.detail}`, padX, ay, width - padX * 2);
      ay += 34;
    }
  }

  ctx.fillStyle = '#9C8874';
  ctx.font = `20px ${fontFamily}`;
  const footer = 'XiGames · 聚会桌游';
  ctx.fillText(footer, width - padX - ctx.measureText(footer).width, height - 32);

  const link = document.createElement('a');
  link.download = `卧底画画-盲画展-${options.secretWord}.png`;
  link.href = canvas.toDataURL('image/png');
  link.click();
  return true;
}

interface FakeArtistArtworkProps {
  strokes: ArtworkStroke[];
  playerNames: Record<string, string>;
  posterOptions?: FakeArtistPosterOptions;
  compact?: boolean;
}

/** 可复用的《卧底画画》静态/回放画作展示组件（用于历史战报与分享页） */
export function FakeArtistArtwork({
  strokes,
  playerNames,
  posterOptions,
  compact = false
}: FakeArtistArtworkProps) {
  const gridPatternId = `fake-artist-record-grid-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const [replayCount, setReplayCount] = useState<number | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);

  useEffect(() => {
    if (!isPlaying || replayCount === null) return;
    if (replayCount >= strokes.length) {
      const doneTimer = setTimeout(() => {
        setIsPlaying(false);
      }, 800);
      return () => clearTimeout(doneTimer);
    }
    const stepTimer = setTimeout(() => {
      setReplayCount((prev) => (prev === null ? null : Math.min(strokes.length, prev + 1)));
    }, 550);
    return () => clearTimeout(stepTimer);
  }, [isPlaying, replayCount, strokes.length]);

  const visibleStrokes = replayCount !== null ? strokes.slice(0, replayCount) : strokes;
  const activeStroke =
    replayCount !== null && replayCount > 0 ? (strokes[replayCount - 1] ?? null) : null;

  const togglePlay = () => {
    if (isPlaying) {
      setIsPlaying(false);
      return;
    }
    if (replayCount === null || replayCount >= strokes.length) {
      setReplayCount(1);
    }
    setIsPlaying(true);
  };

  const stepPrev = () => {
    setIsPlaying(false);
    setReplayCount((prev) => {
      if (prev === null) return Math.max(0, strokes.length - 1);
      return Math.max(0, prev - 1);
    });
  };

  const stepNext = () => {
    setIsPlaying(false);
    setReplayCount((prev) => {
      if (prev === null) return Math.min(strokes.length, 1);
      return Math.min(strokes.length, prev + 1);
    });
  };

  if (strokes.length === 0) return null;

  return (
    <div className="space-y-2 pt-1.5">
      <div
        className={`relative mx-auto w-full ${
          compact ? 'max-w-[280px]' : 'max-w-[360px]'
        } aspect-square overflow-hidden rounded-xl border`}
        style={{
          borderColor: 'var(--border-subtle)',
          background: 'var(--bg-elevated)'
        }}
      >
        <svg viewBox="0 0 1000 1000" className="h-full w-full">
          <defs>
            <pattern id={gridPatternId} width="100" height="100" patternUnits="userSpaceOnUse">
              <path
                d="M 100 0 L 0 0 0 100"
                fill="none"
                stroke="currentColor"
                strokeOpacity="0.06"
                strokeWidth="1.5"
              />
            </pattern>
          </defs>
          <rect width="1000" height="1000" fill={`url(#${gridPatternId})`} />
          {visibleStrokes.map((stroke) => renderArtworkStroke(stroke, false))}
        </svg>

        {activeStroke && (
          <div
            className="pointer-events-none absolute top-2 left-2 inline-flex items-center gap-1.5 rounded-lg border px-2 py-1 text-xs"
            style={{
              borderColor: 'var(--border-subtle)',
              background: 'color-mix(in srgb, var(--bg-surface) 92%, transparent)',
              color: 'var(--text-primary)'
            }}
          >
            <span
              className="h-2.5 w-2.5 shrink-0 rounded-full"
              style={{ background: activeStroke.color }}
            />
            <span>
              第{activeStroke.round}轮 · 第{replayCount}/{strokes.length}笔 ·{' '}
              {playerNames[activeStroke.playerId] ?? '画手'}
            </span>
          </div>
        )}
      </div>

      <div className="flex flex-wrap items-center justify-center gap-1.5">
        <button
          type="button"
          onClick={stepPrev}
          disabled={replayCount === 0}
          className="inline-flex items-center rounded-lg border px-2 py-1 text-xs disabled:opacity-40"
          style={{
            borderColor: 'var(--border-subtle)',
            background: 'var(--bg-elevated)',
            color: 'var(--text-primary)'
          }}
          aria-label="上一笔"
        >
          <ChevronLeft className="h-3.5 w-3.5" />
        </button>

        <button
          type="button"
          onClick={togglePlay}
          className="inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs"
          style={{
            borderColor: 'var(--border-subtle)',
            background: 'var(--bg-elevated)',
            color: 'var(--accent-primary)'
          }}
        >
          {isPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
          <span>{isPlaying ? '暂停回放' : '逐笔回放'}</span>
        </button>

        <button
          type="button"
          onClick={stepNext}
          disabled={replayCount === null || replayCount >= strokes.length}
          className="inline-flex items-center rounded-lg border px-2 py-1 text-xs disabled:opacity-40"
          style={{
            borderColor: 'var(--border-subtle)',
            background: 'var(--bg-elevated)',
            color: 'var(--text-primary)'
          }}
          aria-label="下一笔"
        >
          <ChevronRight className="h-3.5 w-3.5" />
        </button>

        {posterOptions && (
          <button
            type="button"
            onClick={() => downloadFakeArtistPoster(posterOptions)}
            className="inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs"
            style={{
              borderColor: 'var(--border-subtle)',
              background: 'var(--bg-elevated)',
              color: 'var(--text-primary)'
            }}
          >
            <Download className="h-3.5 w-3.5" />
            <span>保存海报</span>
          </button>
        )}
      </div>
    </div>
  );
}
