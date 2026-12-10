import { useEffect, useMemo, useState } from 'react';
import type {
  LoveAuctionCard,
  LoveAuctionClientState,
  LoveAuctionRarity,
  LoveAuctionSeat,
  LoveAuctionSeatId
} from '@xigames/games';
import { getLoveAuctionStyleTitle } from '@xigames/games';
import type { PlayerPublic } from '@xigames/shared';
import {
  Check,
  Coins,
  Copy,
  Download,
  Eye,
  EyeOff,
  Gavel,
  Heart,
  Lock,
  Pencil,
  Plus,
  RefreshCw,
  RotateCcw,
  Sparkles,
  Unlock,
  Users,
  X
} from 'lucide-react';
import { SplitScreenLayout } from '../components/SplitScreenLayout';

export interface LoveAuctionViewProps {
  state: LoveAuctionClientState;
  players: PlayerPublic[];
  selfPlayerId: string;
  isAdmin: boolean;
  onAction: (type: string, payload?: unknown) => Promise<boolean>;
  onRestart: () => void;
}

const RARITY_META: Record<
  LoveAuctionRarity,
  { label: string; color: string; bg: string; border: string }
> = {
  common: {
    label: '日常券',
    color: 'var(--text-secondary)',
    bg: 'var(--bg-input)',
    border: 'var(--border-subtle)'
  },
  featured: {
    label: '精选券',
    color: 'var(--accent-primary)',
    bg: 'color-mix(in srgb, var(--accent-primary) 14%, transparent)',
    border: 'color-mix(in srgb, var(--accent-primary) 40%, transparent)'
  },
  rare: {
    label: '稀缺特权',
    color: 'var(--accent-gold)',
    bg: 'color-mix(in srgb, var(--accent-gold) 16%, transparent)',
    border: 'color-mix(in srgb, var(--accent-gold) 48%, transparent)'
  }
};

function VoucherCard({
  card,
  round,
  totalRounds,
  stage,
  tiebreakBaseBids,
  isMysteryRound = false,
  compact = false
}: {
  card: LoveAuctionCard;
  round: number;
  totalRounds: number;
  stage: LoveAuctionClientState['stage'];
  tiebreakBaseBids: Record<LoveAuctionSeatId, number> | null;
  isMysteryRound?: boolean;
  compact?: boolean;
}) {
  const rarity = RARITY_META[card.rarity];
  const isSealedMystery = isMysteryRound && (stage === 'bidding' || stage === 'tiebreak');
  return (
    <div
      className={`relative overflow-hidden rounded-3xl border ${compact ? 'p-3.5' : 'p-5'}`}
      style={{
        borderColor: rarity.border,
        background:
          'linear-gradient(155deg, color-mix(in srgb, var(--accent-gold) 10%, var(--bg-surface)) 0%, var(--bg-elevated) 100%)',
        boxShadow: '0 10px 28px -12px rgba(42, 22, 14, 0.35)'
      }}
    >
      {/* 实体券面装饰虚线框 */}
      <div
        className="pointer-events-none absolute inset-2 rounded-2xl border border-dashed"
        style={{ borderColor: 'color-mix(in srgb, var(--accent-gold) 28%, transparent)' }}
      />

      <div className="relative space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <span
              className="rounded-full border px-2.5 py-0.5 text-xs"
              style={{
                borderColor: isSealedMystery ? 'var(--accent-primary)' : rarity.border,
                background: isSealedMystery
                  ? 'color-mix(in srgb, var(--accent-primary) 16%, transparent)'
                  : rarity.bg,
                color: isSealedMystery ? 'var(--accent-primary)' : rarity.color
              }}
            >
              {isSealedMystery ? '神秘暗盒' : card.isCustom ? '专属定制' : rarity.label}
            </span>
            <span
              className="rounded-full border px-2.5 py-0.5 text-xs"
              style={{
                borderColor: 'var(--border-subtle)',
                background: 'var(--bg-input)',
                color: 'var(--text-muted)'
              }}
            >
              {card.category}
            </span>
          </div>
          <span
            className="inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 font-mono text-xs tabular-nums"
            style={{
              borderColor: 'color-mix(in srgb, var(--accent-gold) 36%, var(--border-subtle))',
              background: 'color-mix(in srgb, var(--accent-gold) 12%, transparent)',
              color: 'var(--accent-gold)'
            }}
          >
            <Coins className="h-3.5 w-3.5" />
            参考估价 {card.suggestedBid}
          </span>
        </div>

        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <Heart className="h-4 w-4 shrink-0" style={{ color: 'var(--accent-secondary)' }} />
            <h3
              className={`${compact ? 'text-base' : 'text-xl'} leading-snug`}
              style={{ color: 'var(--text-primary)' }}
            >
              {card.title}
            </h3>
          </div>
          <p className="text-sm leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
            {card.subtitle}
          </p>
        </div>

        {stage === 'tiebreak' && tiebreakBaseBids && (
          <div
            className="flex items-center gap-2 rounded-2xl border px-3 py-2 text-xs"
            style={{
              borderColor: 'color-mix(in srgb, var(--accent-danger) 45%, var(--border-subtle))',
              background: 'color-mix(in srgb, var(--accent-danger) 12%, transparent)',
              color: 'var(--accent-danger)'
            }}
          >
            <Gavel className="h-4 w-4 shrink-0" />
            <span>首轮同出 {tiebreakBaseBids.top} 筹码打平，进入加注博弈轮（再次打平则流拍）</span>
          </div>
        )}

        {card.bluffHint && stage !== 'tiebreak' && (
          <div
            className="flex items-center justify-between gap-2 rounded-2xl border px-3 py-2 text-xs"
            style={{
              borderColor: 'var(--border-subtle)',
              background: 'color-mix(in srgb, var(--bg-input) 75%, transparent)',
              color: 'var(--text-muted)'
            }}
          >
            <span className="inline-flex items-center gap-1.5">
              <Sparkles className="h-3.5 w-3.5 shrink-0" style={{ color: 'var(--accent-gold)' }} />
              试探建议：{card.bluffHint}
            </span>
            <span className="shrink-0 font-mono tabular-nums">
              {round}/{totalRounds}
            </span>
          </div>
        )}
      </div>
    </div>
  );
}

function BidControlPanel({
  seat,
  chips,
  draftAmount,
  locked,
  lockedBidDisplay,
  accentVar,
  isSplit,
  hideValue,
  onToggleHide,
  onChangeAmount,
  onLock,
  onUnlock,
  onRename,
  busy
}: {
  seat: LoveAuctionSeat;
  chips: number;
  draftAmount: number;
  locked: boolean;
  lockedBidDisplay: number | null;
  accentVar: string;
  isSplit: boolean;
  hideValue: boolean;
  onToggleHide: () => void;
  onChangeAmount: (next: number) => void;
  onLock: () => void;
  onUnlock: () => void;
  onRename?: () => void;
  busy: boolean;
}) {
  const safeAmount = Math.max(0, Math.min(chips, draftAmount));
  const stepAdjust = (delta: number) => {
    onChangeAmount(Math.max(0, Math.min(chips, safeAmount + delta)));
  };

  return (
    <div className="space-y-3">
      {/* 座位头栏：昵称 + 剩余筹码 + 盲调遮罩开关 */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <span className="text-lg">{seat.avatar}</span>
          <span className="truncate text-sm" style={{ color: 'var(--text-primary)' }}>
            {seat.name}
          </span>
          {isSplit && onRename && (
            <button
              type="button"
              onClick={onRename}
              aria-label={`修改 ${seat.name} 昵称`}
              className="flex h-7 w-7 items-center justify-center rounded-lg border transition active:scale-95"
              style={{
                borderColor: 'var(--border-subtle)',
                background: 'var(--bg-input)',
                color: 'var(--text-muted)'
              }}
            >
              <Pencil className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          {isSplit && !locked && (
            <button
              type="button"
              onClick={onToggleHide}
              className="inline-flex min-h-8 items-center gap-1 rounded-full border px-2.5 py-1 text-xs transition active:scale-95"
              style={{
                borderColor: hideValue ? accentVar : 'var(--border-subtle)',
                background: hideValue
                  ? `color-mix(in srgb, ${accentVar} 14%, transparent)`
                  : 'var(--bg-input)',
                color: hideValue ? accentVar : 'var(--text-muted)'
              }}
            >
              {hideValue ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
              {hideValue ? '暗调中' : '防偷看'}
            </button>
          )}
          <span
            className="inline-flex items-center gap-1 rounded-full border px-2.5 py-1 font-mono text-xs tabular-nums"
            style={{
              borderColor: 'color-mix(in srgb, var(--accent-gold) 40%, var(--border-subtle))',
              background: 'color-mix(in srgb, var(--accent-gold) 12%, transparent)',
              color: 'var(--accent-gold)'
            }}
          >
            <Coins className="h-3.5 w-3.5" />
            剩余 {chips}
          </span>
        </div>
      </div>

      {locked ? (
        <div
          className="flex flex-col items-center justify-center gap-2.5 rounded-2xl border px-4 py-4 text-center"
          style={{
            borderColor: `color-mix(in srgb, ${accentVar} 45%, var(--border-subtle))`,
            background: `color-mix(in srgb, ${accentVar} 10%, var(--bg-elevated))`
          }}
        >
          <div className="flex items-center gap-2 text-sm" style={{ color: accentVar }}>
            <Lock className="h-4 w-4" />
            <span>
              {lockedBidDisplay !== null
                ? `已封存暗拍出价：${lockedBidDisplay} 筹码`
                : '出价已封存加密，等待另一方锁定'}
            </span>
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={onUnlock}
            className="inline-flex min-h-9 items-center gap-1.5 rounded-xl border px-3.5 py-1.5 text-xs transition active:scale-95 disabled:opacity-40"
            style={{
              borderColor: 'var(--border-subtle)',
              background: 'var(--bg-surface)',
              color: 'var(--text-secondary)'
            }}
          >
            <Unlock className="h-3.5 w-3.5" />
            撤回重调
          </button>
        </div>
      ) : (
        <div className="space-y-3">
          {/* 当前出价展示 + 滑块 */}
          <div className="space-y-2">
            <div className="flex items-baseline justify-between gap-2">
              <span className="text-xs" style={{ color: 'var(--text-muted)' }}>
                本轮暗拍出价
              </span>
              <div className="flex items-baseline gap-1 font-mono tabular-nums">
                <span className="text-2xl" style={{ color: accentVar }}>
                  {hideValue ? '••' : safeAmount}
                </span>
                <span className="text-xs" style={{ color: 'var(--text-muted)' }}>
                  / {chips} 筹码
                </span>
              </div>
            </div>

            <input
              type="range"
              min={0}
              max={chips}
              step={1}
              value={safeAmount}
              disabled={busy || chips === 0}
              aria-label={`${seat.name} 出价滑块`}
              onChange={(e) => onChangeAmount(Number(e.target.value))}
              className="h-2.5 w-full cursor-pointer appearance-none rounded-full"
              style={{
                accentColor: accentVar,
                background: 'var(--bg-input)'
              }}
            />
          </div>

          {/* 快捷筹码加减按钮 */}
          <div className="grid grid-cols-6 gap-1.5">
            {[-10, -5, -1, 1, 5, 10].map((delta) => (
              <button
                key={delta}
                type="button"
                disabled={
                  busy || (delta < 0 && safeAmount <= 0) || (delta > 0 && safeAmount >= chips)
                }
                onClick={() => stepAdjust(delta)}
                className="min-h-9 rounded-xl border font-mono text-xs tabular-nums transition active:scale-95 disabled:opacity-35"
                style={{
                  borderColor: 'var(--border-subtle)',
                  background: 'var(--bg-elevated)',
                  color: delta > 0 ? accentVar : 'var(--text-secondary)'
                }}
              >
                {delta > 0 ? `+${delta}` : delta}
              </button>
            ))}
          </div>

          {/* 底部操作行：放弃 / 梭哈 / 封存锁定 */}
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={() => onChangeAmount(0)}
              className="min-h-11 rounded-xl border px-3 text-xs transition active:scale-95 disabled:opacity-40"
              style={{
                borderColor: 'var(--border-subtle)',
                background: 'var(--bg-input)',
                color: 'var(--text-muted)'
              }}
            >
              放弃(0)
            </button>
            <button
              type="button"
              disabled={busy || chips === 0}
              onClick={() => onChangeAmount(chips)}
              className="min-h-11 rounded-xl border px-3 text-xs transition active:scale-95 disabled:opacity-40"
              style={{
                borderColor: 'color-mix(in srgb, var(--accent-gold) 45%, var(--border-subtle))',
                background: 'color-mix(in srgb, var(--accent-gold) 12%, transparent)',
                color: 'var(--accent-gold)'
              }}
            >
              梭哈
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={onLock}
              className="flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-xl px-4 text-sm transition active:scale-[0.98] disabled:opacity-45"
              style={{
                background: accentVar,
                color: 'var(--text-inverse)'
              }}
            >
              <Lock className="h-4 w-4" />
              封存出价
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

function buildPromiseListText(state: LoveAuctionClientState): string {
  const [topSeat, bottomSeat] = state.seats;
  const lines: string[] = [
    '【心动拍卖会 · 专属约定清单】',
    `主题：${state.themeLabel} · 共 ${state.totalRounds} 轮`,
    ''
  ];

  const appendSeat = (seat: LoveAuctionSeat) => {
    const items = state.wonItems[seat.seatId];
    lines.push(
      `${seat.avatar} ${seat.name}（拍得 ${items.length} 张，剩余 ${state.chips[seat.seatId]} 筹码）：`
    );
    if (items.length === 0) {
      lines.push('  - 本场暂未拍下特权券');
    } else {
      items.forEach((item, idx) => {
        lines.push(`  ${idx + 1}. ${item.card.title}（成交价 ${item.winningBid} 筹码）`);
        lines.push(`     兑现说明：${item.card.subtitle}`);
      });
    }
    lines.push('');
  };

  appendSeat(topSeat);
  appendSeat(bottomSeat);
  lines.push('—— 由 XiGames 心动拍卖会生成，记得按约定兑现哦 ——');
  return lines.join('\n');
}

function exportPromisePosterPng(state: LoveAuctionClientState) {
  const [topSeat, bottomSeat] = state.seats;
  const width = 900;
  const topItems = state.wonItems.top;
  const bottomItems = state.wonItems.bottom;
  const totalItemRows = Math.max(1, topItems.length) + Math.max(1, bottomItems.length);
  const height = Math.max(760, 420 + totalItemRows * 92);

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  // 暖木羊皮纸背景
  const grad = ctx.createLinearGradient(0, 0, width, height);
  grad.addColorStop(0, '#fdf6ec');
  grad.addColorStop(1, '#f2dfc5');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  // 外框装饰线
  ctx.strokeStyle = '#b45309';
  ctx.lineWidth = 3;
  ctx.strokeRect(28, 28, width - 56, height - 56);
  ctx.setLineDash([8, 6]);
  ctx.strokeStyle = 'rgba(180, 83, 9, 0.35)';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(42, 42, width - 84, height - 84);
  ctx.setLineDash([]);

  // 顶部标题
  ctx.fillStyle = '#7c2d12';
  ctx.font = '400 36px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('心动拍卖会 · 专属约定清单', width / 2, 112);

  ctx.fillStyle = '#9a3412';
  ctx.font = '400 20px sans-serif';
  ctx.fillText(
    `${topSeat.name} & ${bottomSeat.name} · ${state.themeLabel} · 共 ${state.totalRounds} 轮`,
    width / 2,
    152
  );

  // 分隔线
  ctx.strokeStyle = 'rgba(180, 83, 9, 0.35)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(90, 180);
  ctx.lineTo(width - 90, 180);
  ctx.stroke();

  let cursorY = 228;
  ctx.textAlign = 'left';

  const drawSeatSection = (seat: LoveAuctionSeat, accent: string) => {
    const items = state.wonItems[seat.seatId];
    ctx.fillStyle = accent;
    ctx.font = '400 24px sans-serif';
    ctx.fillText(
      `${seat.name}  ·  拍得 ${items.length} 张特权券（剩余 ${state.chips[seat.seatId]} 筹码）`,
      76,
      cursorY
    );
    cursorY += 26;

    if (items.length === 0) {
      ctx.fillStyle = '#78716c';
      ctx.font = '400 18px sans-serif';
      ctx.fillText('本场保持克制，未拍下特权券', 92, cursorY + 18);
      cursorY += 58;
      return;
    }

    for (const item of items) {
      ctx.fillStyle = 'rgba(255, 255, 255, 0.65)';
      ctx.fillRect(76, cursorY, width - 152, 74);
      ctx.strokeStyle = 'rgba(180, 83, 9, 0.25)';
      ctx.lineWidth = 1;
      ctx.strokeRect(76, cursorY, width - 152, 74);

      ctx.fillStyle = '#431407';
      ctx.font = '400 20px sans-serif';
      ctx.fillText(`${item.card.title}`, 96, cursorY + 30);

      ctx.fillStyle = accent;
      ctx.textAlign = 'right';
      ctx.font = '400 18px sans-serif';
      ctx.fillText(`${item.winningBid} 筹码`, width - 96, cursorY + 30);

      ctx.textAlign = 'left';
      ctx.fillStyle = '#57534e';
      ctx.font = '400 15px sans-serif';
      const sub =
        item.card.subtitle.length > 38 ? `${item.card.subtitle.slice(0, 38)}…` : item.card.subtitle;
      ctx.fillText(sub, 96, cursorY + 56);

      cursorY += 86;
    }
    cursorY += 20;
  };

  drawSeatSection(topSeat, '#be123c');
  drawSeatSection(bottomSeat, '#b45309');

  // 底部落款
  ctx.textAlign = 'center';
  ctx.fillStyle = '#9a3412';
  ctx.font = '400 16px sans-serif';
  ctx.fillText('XiGames · 暖木桌游沙龙 · 记得按约定兑现每一份心动', width / 2, height - 62);

  const link = document.createElement('a');
  link.download = `心动拍卖会约定清单-${Date.now()}.png`;
  link.href = canvas.toDataURL('image/png');
  link.click();
}

export function LoveAuctionView({ state, isAdmin, onAction, onRestart }: LoveAuctionViewProps) {
  const isSplit = state.resolvedPlayMode === 'split';
  const [topSeat, bottomSeat] = state.seats;

  const [disableTopRotate, setDisableTopRotate] = useState(false);
  const [busy, setBusy] = useState(false);

  // 本地出价草稿与防偷看开关（单机分屏默认开启防偷看）
  const [drafts, setDrafts] = useState<Record<LoveAuctionSeatId, number>>({
    top: 10,
    bottom: 10
  });
  const [hideValues, setHideValues] = useState<Record<LoveAuctionSeatId, boolean>>({
    top: isSplit,
    bottom: isSplit
  });

  // 揭晓倒计时动效（0.8s 紧张敲槌感）
  const [revealTick, setRevealTick] = useState(0);

  // 自定义拍品弹窗
  const [customModalOpen, setCustomModalOpen] = useState(false);
  const [customTitle, setCustomTitle] = useState('');
  const [customSubtitle, setCustomSubtitle] = useState('');
  const [customSuggested, setCustomSuggested] = useState(25);

  // 单机修改昵称弹窗
  const [renamingSeat, setRenamingSeat] = useState<LoveAuctionSeat | null>(null);
  const [renameInput, setRenameInput] = useState('');

  // 复制清单反馈
  const [copied, setCopied] = useState(false);

  // 切轮或进入加注轮时，自动把默认草稿夹紧在剩余筹码范围内
  const tiebreakTop = state.tiebreakBaseBids?.top;
  const tiebreakBottom = state.tiebreakBaseBids?.bottom;
  useEffect(() => {
    const suggested = state.currentCard.suggestedBid;
    const baseTop = tiebreakTop ?? Math.min(suggested, state.chips.top);
    const baseBottom = tiebreakBottom ?? Math.min(suggested, state.chips.bottom);
    setDrafts({
      top: Math.max(0, Math.min(state.chips.top, baseTop)),
      bottom: Math.max(0, Math.min(state.chips.bottom, baseBottom))
    });
  }, [
    state.currentRound,
    state.stage,
    state.currentCard.id,
    state.chips.top,
    state.chips.bottom,
    tiebreakTop,
    tiebreakBottom
  ]);

  useEffect(() => {
    if (state.stage !== 'reveal' || !state.revealStartedAt) {
      setRevealTick(0);
      return;
    }
    setRevealTick(1);
    const timer = window.setTimeout(() => setRevealTick(0), 650);
    return () => window.clearTimeout(timer);
  }, [state.stage, state.revealStartedAt]);

  const runAction = async (type: string, payload?: unknown) => {
    setBusy(true);
    try {
      return await onAction(type, payload);
    } finally {
      setBusy(false);
    }
  };

  const handleLockBid = async (seatId: LoveAuctionSeatId) => {
    const amount = Math.max(0, Math.min(state.chips[seatId], Math.round(drafts[seatId])));
    await runAction('submit-bid', isSplit ? { seatId, amount } : { amount });
  };

  const handleUnlockBid = async (seatId: LoveAuctionSeatId) => {
    await runAction('unlock-bid', isSplit ? { seatId } : undefined);
  };

  const handleAddCustomCard = async () => {
    const ok = await runAction('add-custom-card', {
      title: customTitle.trim(),
      subtitle: customSubtitle.trim(),
      category: '专属约定',
      suggestedBid: customSuggested
    });
    if (ok) {
      setCustomTitle('');
      setCustomSubtitle('');
      setCustomSuggested(25);
      setCustomModalOpen(false);
    }
  };

  const handleSubmitRename = async () => {
    if (!renamingSeat) return;
    const ok = await runAction('rename-seat', {
      seatId: renamingSeat.seatId,
      name: renameInput.trim()
    });
    if (ok) {
      setRenamingSeat(null);
      setRenameInput('');
    }
  };

  const handleCopyList = async () => {
    try {
      await navigator.clipboard.writeText(buildPromiseListText(state));
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  const soldCount = useMemo(
    () => state.history.filter((h) => h.winnerSeatId !== null).length,
    [state.history]
  );

  const peakRound = useMemo(
    () =>
      state.history
        .filter((h) => h.winnerSeatId !== null)
        .reduce<LoveAuctionClientState['history'][number] | null>(
          (best, cur) => (!best || cur.winningBid > best.winningBid ? cur : best),
          null
        ),
    [state.history]
  );

  // -------------------- 终局：约定清单汇总与导出 --------------------
  if (state.stage === 'finished') {
    const passedCount = state.history.length - soldCount;
    const topSpent = state.initialChips - state.chips.top;
    const bottomSpent = state.initialChips - state.chips.bottom;

    return (
      <div className="space-y-4">
        <div
          className="cyber-card-glow rounded-3xl p-5 text-center"
          style={{
            background:
              'linear-gradient(155deg, color-mix(in srgb, var(--accent-gold) 12%, var(--bg-surface)) 0%, var(--bg-surface) 100%)'
          }}
        >
          <div
            className="mx-auto mb-2 flex h-12 w-12 items-center justify-center rounded-2xl border"
            style={{
              borderColor: 'color-mix(in srgb, var(--accent-gold) 45%, var(--border-subtle))',
              background: 'color-mix(in srgb, var(--accent-gold) 15%, transparent)',
              color: 'var(--accent-gold)'
            }}
          >
            <Gavel className="h-6 w-6" />
          </div>
          <h2 className="text-xl" style={{ color: 'var(--text-primary)' }}>
            心动拍卖会落槌收官
          </h2>
          <p className="mt-1 text-sm" style={{ color: 'var(--text-muted)' }}>
            共上架 {state.totalRounds} 张特权券 · 成交 {soldCount} 张 · 流拍 {passedCount} 张
          </p>

          {peakRound && (
            <div
              className="mt-3 inline-flex flex-wrap items-center justify-center gap-1.5 rounded-2xl border px-3.5 py-2 text-xs"
              style={{
                borderColor:
                  'color-mix(in srgb, var(--accent-secondary) 35%, var(--border-subtle))',
                background: 'color-mix(in srgb, var(--accent-secondary) 10%, transparent)',
                color: 'var(--accent-secondary)'
              }}
            >
              <Sparkles className="h-3.5 w-3.5" />
              <span>
                全场最上头拍品：《{peakRound.card.title}》（
                {peakRound.winnerSeatId === 'top' ? topSeat.name : bottomSeat.name} 以{' '}
                {peakRound.winningBid} 筹码拿下）
              </span>
            </div>
          )}

          {/* 导出与复制约定清单 */}
          <div className="mt-4 flex flex-wrap items-center justify-center gap-2.5">
            <button
              type="button"
              onClick={() => void handleCopyList()}
              className="inline-flex min-h-11 items-center gap-2 rounded-2xl border px-4 py-2 text-sm transition active:scale-95"
              style={{
                borderColor: 'var(--border-strong)',
                background: 'var(--bg-elevated)',
                color: 'var(--text-primary)'
              }}
            >
              {copied ? (
                <Check className="h-4 w-4" style={{ color: 'var(--accent-primary)' }} />
              ) : (
                <Copy className="h-4 w-4" />
              )}
              {copied ? '已复制约定清单' : '复制约定清单'}
            </button>
            <button
              type="button"
              onClick={() => exportPromisePosterPng(state)}
              className="inline-flex min-h-11 items-center gap-2 rounded-2xl px-4 py-2 text-sm transition active:scale-95"
              style={{
                background: 'var(--accent-primary)',
                color: 'var(--text-inverse)'
              }}
            >
              <Download className="h-4 w-4" />
              保存清单长图
            </button>
            {isAdmin && (
              <button
                type="button"
                onClick={onRestart}
                className="inline-flex min-h-11 items-center gap-2 rounded-2xl border px-4 py-2 text-sm transition active:scale-95"
                style={{
                  borderColor: 'var(--border-subtle)',
                  background: 'var(--bg-input)',
                  color: 'var(--text-secondary)'
                }}
              >
                <RotateCcw className="h-4 w-4" />
                再来一局
              </button>
            )}
          </div>
        </div>

        {/* 双方特权清单并排对比 */}
        <div className="grid grid-cols-1 gap-3 fold:grid-cols-2">
          {[
            { seat: topSeat, spent: topSpent, accent: 'var(--accent-secondary)' },
            { seat: bottomSeat, spent: bottomSpent, accent: 'var(--accent-primary)' }
          ].map(({ seat, spent, accent }) => {
            const items = state.wonItems[seat.seatId];
            const styleTitle = getLoveAuctionStyleTitle({
              wonCount: items.length,
              spentChips: spent,
              initialChips: state.initialChips,
              totalRounds: state.totalRounds
            });
            return (
              <section
                key={seat.seatId}
                className="cyber-card space-y-3 rounded-3xl p-4"
                style={{
                  borderColor: `color-mix(in srgb, ${accent} 32%, var(--border-subtle))`
                }}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="text-xl">{seat.avatar}</span>
                    <div>
                      <div className="text-base" style={{ color: 'var(--text-primary)' }}>
                        {seat.name}
                      </div>
                      <div className="text-xs" style={{ color: accent }}>
                        {styleTitle}
                      </div>
                    </div>
                  </div>
                  <div
                    className="text-right font-mono text-xs tabular-nums"
                    style={{ color: 'var(--text-muted)' }}
                  >
                    <div>拍得 {items.length} 张</div>
                    <div>余 {state.chips[seat.seatId]} 筹码</div>
                  </div>
                </div>

                {items.length === 0 ? (
                  <div
                    className="rounded-2xl border border-dashed px-3 py-5 text-center text-xs"
                    style={{
                      borderColor: 'var(--border-subtle)',
                      color: 'var(--text-muted)'
                    }}
                  >
                    本场稳如泰山，未拍下特权券
                  </div>
                ) : (
                  <div className="space-y-2">
                    {items.map((item) => (
                      <div
                        key={`${item.round}-${item.card.id}`}
                        className="rounded-2xl border p-3"
                        style={{
                          borderColor: 'var(--border-subtle)',
                          background: 'var(--bg-elevated)'
                        }}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <span className="text-sm" style={{ color: 'var(--text-primary)' }}>
                            {item.card.title}
                          </span>
                          <span
                            className="shrink-0 rounded-full px-2 py-0.5 font-mono text-xs tabular-nums"
                            style={{
                              background: `color-mix(in srgb, ${accent} 14%, transparent)`,
                              color: accent
                            }}
                          >
                            {item.winningBid} 筹码
                          </span>
                        </div>
                        <p
                          className="mt-1 text-xs leading-relaxed"
                          style={{ color: 'var(--text-muted)' }}
                        >
                          {item.card.subtitle}
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            );
          })}
        </div>
      </div>
    );
  }

  // -------------------- 进行中：中央工具栏 + 揭晓面板 --------------------
  const canReroll =
    state.stage === 'bidding' &&
    state.allowReroll &&
    state.rerollUsedInRound < 2 &&
    state.lockedSeatIds.length === 0;

  const revealBanner =
    state.stage === 'reveal' && state.lastRoundResult ? (
      <div
        className="space-y-3 rounded-3xl border p-4 text-center transition-all"
        style={{
          borderColor: state.lastRoundResult.winnerSeatId
            ? 'color-mix(in srgb, var(--accent-gold) 50%, var(--border-subtle))'
            : 'var(--border-strong)',
          background:
            'linear-gradient(155deg, color-mix(in srgb, var(--accent-gold) 12%, var(--bg-surface)) 0%, var(--bg-elevated) 100%)'
        }}
      >
        {revealTick > 0 ? (
          <div className="py-4 text-base" style={{ color: 'var(--accent-gold)' }}>
            落槌揭晓中...
          </div>
        ) : (
          <>
            <div
              className="flex items-center justify-center gap-2 text-base"
              style={{ color: 'var(--text-primary)' }}
            >
              <Gavel className="h-5 w-5" style={{ color: 'var(--accent-gold)' }} />
              {state.lastRoundResult.winnerSeatId ? (
                <span>
                  成交！
                  {state.lastRoundResult.winnerSeatId === 'top'
                    ? topSeat.name
                    : bottomSeat.name} 以 {state.lastRoundResult.winningBid} 筹码拿下《
                  {state.lastRoundResult.card.title}》
                </span>
              ) : state.lastRoundResult.outcome === 'passed-zero' ? (
                <span>双方均放弃竞价，本轮特权券流拍</span>
              ) : (
                <span>双方再次同价打平，本轮流拍（均不扣筹码）</span>
              )}
            </div>

            <div className="grid grid-cols-2 gap-2.5 text-sm">
              {[topSeat, bottomSeat].map((seat) => {
                const bid = state.lastRoundResult!.finalBids[seat.seatId];
                const isWinner = state.lastRoundResult!.winnerSeatId === seat.seatId;
                return (
                  <div
                    key={seat.seatId}
                    className="rounded-2xl border px-3 py-2.5"
                    style={{
                      borderColor: isWinner
                        ? 'color-mix(in srgb, var(--accent-gold) 55%, transparent)'
                        : 'var(--border-subtle)',
                      background: isWinner
                        ? 'color-mix(in srgb, var(--accent-gold) 12%, var(--bg-surface))'
                        : 'var(--bg-surface)'
                    }}
                  >
                    <div className="text-xs" style={{ color: 'var(--text-muted)' }}>
                      {seat.avatar} {seat.name}
                    </div>
                    <div
                      className="mt-0.5 font-mono text-lg tabular-nums"
                      style={{ color: isWinner ? 'var(--accent-gold)' : 'var(--text-primary)' }}
                    >
                      出价 {bid}
                    </div>
                    <div className="text-xs" style={{ color: 'var(--text-muted)' }}>
                      {isWinner ? '已扣筹码 · 收入囊中' : '保留筹码'}
                    </div>
                  </div>
                );
              })}
            </div>

            {state.lastRoundResult.tiebreakBids && (
              <div className="text-xs" style={{ color: 'var(--text-muted)' }}>
                首轮同出 {state.lastRoundResult.initialBids.top} 筹码触发加注博弈
              </div>
            )}

            <button
              type="button"
              disabled={busy}
              onClick={() => void runAction('next-round')}
              className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-2xl px-4 text-sm transition active:scale-[0.98] disabled:opacity-45"
              style={{
                background: 'var(--accent-primary)',
                color: 'var(--text-inverse)'
              }}
            >
              {state.currentRound >= state.totalRounds ? '查看双方约定清单' : '进入下一轮拍卖'}
            </button>
          </>
        )}
      </div>
    ) : null;

  const topToolbar = (
    <div className="flex flex-wrap items-center justify-between gap-2">
      <div className="flex flex-wrap items-center gap-1.5 text-xs">
        <span
          className="rounded-full border px-2.5 py-1 font-mono tabular-nums"
          style={{
            borderColor: 'var(--border-subtle)',
            background: 'var(--bg-elevated)',
            color: 'var(--text-primary)'
          }}
        >
          第 {state.currentRound} / {state.totalRounds} 轮
        </span>
        <span
          className="rounded-full border px-2.5 py-1"
          style={{
            borderColor: 'var(--border-subtle)',
            background: 'var(--bg-input)',
            color: 'var(--text-muted)'
          }}
        >
          {isSplit ? '单机分屏' : '双端暗拍'}
        </span>
        {state.customQueueCount > 0 && (
          <span
            className="rounded-full border px-2.5 py-1"
            style={{
              borderColor: 'color-mix(in srgb, var(--accent-gold) 40%, var(--border-subtle))',
              background: 'color-mix(in srgb, var(--accent-gold) 12%, transparent)',
              color: 'var(--accent-gold)'
            }}
          >
            待拍定制 {state.customQueueCount}
          </span>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-1.5">
        {isSplit && (
          <button
            type="button"
            onClick={() => setDisableTopRotate((v) => !v)}
            className="inline-flex min-h-8 items-center gap-1 rounded-full border px-2.5 py-1 text-xs transition active:scale-95"
            style={{
              borderColor: 'var(--border-subtle)',
              background: 'var(--bg-elevated)',
              color: 'var(--text-secondary)'
            }}
          >
            <Users className="h-3.5 w-3.5" />
            {disableTopRotate ? '并排模式' : '180°对向'}
          </button>
        )}
        <button
          type="button"
          disabled={busy || state.customQueueCount >= 6}
          onClick={() => setCustomModalOpen(true)}
          className="inline-flex min-h-8 items-center gap-1 rounded-full border px-2.5 py-1 text-xs transition active:scale-95 disabled:opacity-40"
          style={{
            borderColor: 'color-mix(in srgb, var(--accent-primary) 35%, var(--border-subtle))',
            background: 'color-mix(in srgb, var(--accent-primary) 10%, transparent)',
            color: 'var(--accent-primary)'
          }}
        >
          <Plus className="h-3.5 w-3.5" />
          加专属券
        </button>
        {canReroll && (
          <button
            type="button"
            disabled={busy}
            onClick={() => void runAction('reroll-card')}
            className="inline-flex min-h-8 items-center gap-1 rounded-full border px-2.5 py-1 text-xs transition active:scale-95 disabled:opacity-40"
            style={{
              borderColor: 'var(--border-subtle)',
              background: 'var(--bg-elevated)',
              color: 'var(--text-secondary)'
            }}
          >
            <RefreshCw className="h-3.5 w-3.5" />
            换拍品({2 - state.rerollUsedInRound})
          </button>
        )}
      </div>
    </div>
  );

  // 弹窗集合（自定义特权券 + 单机修改昵称）
  const modals = (
    <>
      {customModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          style={{ background: 'rgba(20, 12, 8, 0.62)' }}
        >
          <div className="cyber-card w-full max-w-md space-y-4 rounded-3xl p-5">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-base" style={{ color: 'var(--text-primary)' }}>
                添加专属定制特权券
              </h3>
              <button
                type="button"
                aria-label="关闭弹窗"
                onClick={() => setCustomModalOpen(false)}
                className="flex h-8 w-8 items-center justify-center rounded-xl border"
                style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-muted)' }}
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="text-xs leading-relaxed" style={{ color: 'var(--text-muted)' }}>
              写下你们独一无二的约会约定，将在下一轮（或点击「换拍品」时）优先上架竞拍
            </p>
            <div className="space-y-3">
              <div className="space-y-1">
                <label className="text-xs" style={{ color: 'var(--text-secondary)' }}>
                  特权券名称（2-24 字）
                </label>
                <input
                  type="text"
                  maxLength={24}
                  value={customTitle}
                  onChange={(e) => setCustomTitle(e.target.value)}
                  placeholder="例如：下次吃火锅锅底决定权"
                  className="cyber-input min-h-11 w-full rounded-xl px-3 py-2 text-sm"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs" style={{ color: 'var(--text-secondary)' }}>
                  兑现说明（2-80 字）
                </label>
                <textarea
                  rows={2}
                  maxLength={80}
                  value={customSubtitle}
                  onChange={(e) => setCustomSubtitle(e.target.value)}
                  placeholder="例如：赢家全权决定火锅店、锅底与第一份必点菜"
                  className="cyber-input w-full rounded-xl px-3 py-2 text-sm"
                />
              </div>
              <div className="flex items-center justify-between gap-3">
                <span className="text-xs" style={{ color: 'var(--text-secondary)' }}>
                  参考估价：{customSuggested} 筹码
                </span>
                <input
                  type="range"
                  min={5}
                  max={state.initialChips}
                  step={5}
                  value={customSuggested}
                  onChange={(e) => setCustomSuggested(Number(e.target.value))}
                  className="w-40"
                  style={{ accentColor: 'var(--accent-gold)' }}
                />
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setCustomModalOpen(false)}
                className="min-h-10 rounded-xl border px-4 text-sm"
                style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
              >
                取消
              </button>
              <button
                type="button"
                disabled={busy || customTitle.trim().length < 2 || customSubtitle.trim().length < 2}
                onClick={() => void handleAddCustomCard()}
                className="min-h-10 rounded-xl px-4 text-sm disabled:opacity-45"
                style={{ background: 'var(--accent-primary)', color: 'var(--text-inverse)' }}
              >
                加入拍品队列
              </button>
            </div>
          </div>
        </div>
      )}

      {renamingSeat && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          style={{ background: 'rgba(20, 12, 8, 0.62)' }}
        >
          <div className="cyber-card w-full max-w-sm space-y-4 rounded-3xl p-5">
            <h3 className="text-base" style={{ color: 'var(--text-primary)' }}>
              修改座位昵称
            </h3>
            <input
              type="text"
              maxLength={16}
              value={renameInput}
              onChange={(e) => setRenameInput(e.target.value)}
              placeholder="输入 1-16 字昵称"
              className="cyber-input min-h-11 w-full rounded-xl px-3 py-2 text-sm"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setRenamingSeat(null)}
                className="min-h-10 rounded-xl border px-4 text-sm"
                style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
              >
                取消
              </button>
              <button
                type="button"
                disabled={busy || !renameInput.trim()}
                onClick={() => void handleSubmitRename()}
                className="min-h-10 rounded-xl px-4 text-sm disabled:opacity-45"
                style={{ background: 'var(--accent-primary)', color: 'var(--text-inverse)' }}
              >
                保存
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );

  // -------------------- 单机 180° 上下分屏视图 --------------------
  if (isSplit) {
    return (
      <div className="space-y-3">
        {topToolbar}
        <SplitScreenLayout
          disableTopRotate={disableTopRotate}
          topHalf={
            <BidControlPanel
              seat={topSeat}
              chips={state.chips.top}
              draftAmount={drafts.top}
              locked={state.lockedSeatIds.includes('top')}
              lockedBidDisplay={null}
              accentVar="var(--accent-secondary)"
              isSplit
              hideValue={hideValues.top}
              onToggleHide={() => setHideValues((v) => ({ ...v, top: !v.top }))}
              onChangeAmount={(next) => setDrafts((d) => ({ ...d, top: next }))}
              onLock={() => void handleLockBid('top')}
              onUnlock={() => void handleUnlockBid('top')}
              onRename={() => {
                setRenamingSeat(topSeat);
                setRenameInput(topSeat.name);
              }}
              busy={busy || state.stage === 'reveal'}
            />
          }
          centerBar={
            state.stage === 'reveal' && revealBanner ? (
              revealBanner
            ) : (
              <VoucherCard
                card={state.currentCard}
                round={state.currentRound}
                totalRounds={state.totalRounds}
                stage={state.stage}
                tiebreakBaseBids={state.tiebreakBaseBids}
                isMysteryRound={state.isMysteryRound}
                compact
              />
            )
          }
          bottomHalf={
            <BidControlPanel
              seat={bottomSeat}
              chips={state.chips.bottom}
              draftAmount={drafts.bottom}
              locked={state.lockedSeatIds.includes('bottom')}
              lockedBidDisplay={null}
              accentVar="var(--accent-primary)"
              isSplit
              hideValue={hideValues.bottom}
              onToggleHide={() => setHideValues((v) => ({ ...v, bottom: !v.bottom }))}
              onChangeAmount={(next) => setDrafts((d) => ({ ...d, bottom: next }))}
              onLock={() => void handleLockBid('bottom')}
              onUnlock={() => void handleUnlockBid('bottom')}
              onRename={() => {
                setRenamingSeat(bottomSeat);
                setRenameInput(bottomSeat.name);
              }}
              busy={busy || state.stage === 'reveal'}
            />
          }
        />
        {modals}
      </div>
    );
  }

  // -------------------- 双端联机暗拍视图 --------------------
  const mySeatId = state.mySeatId;
  const mySeat = mySeatId ? (state.seats.find((s) => s.seatId === mySeatId) ?? null) : null;
  const partnerSeat = mySeatId ? (state.seats.find((s) => s.seatId !== mySeatId) ?? null) : null;
  const partnerLocked = partnerSeat ? state.lockedSeatIds.includes(partnerSeat.seatId) : false;

  return (
    <div className="space-y-4">
      {topToolbar}

      {/* 双人筹码与锁定状态条 */}
      <div className="grid grid-cols-2 gap-2.5">
        {[topSeat, bottomSeat].map((seat) => {
          const isMe = seat.seatId === mySeatId;
          const locked = state.lockedSeatIds.includes(seat.seatId);
          return (
            <div
              key={seat.seatId}
              className="cyber-card flex items-center justify-between gap-2 rounded-2xl px-3.5 py-2.5"
              style={{
                borderColor: isMe
                  ? 'color-mix(in srgb, var(--accent-primary) 42%, var(--border-subtle))'
                  : 'var(--border-subtle)'
              }}
            >
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 text-sm">
                  <span>{seat.avatar}</span>
                  <span className="truncate" style={{ color: 'var(--text-primary)' }}>
                    {seat.name}
                    {isMe ? '（我）' : ''}
                  </span>
                </div>
                <div className="mt-0.5 text-xs" style={{ color: 'var(--text-muted)' }}>
                  已拍 {state.wonItems[seat.seatId].length} 张 ·{' '}
                  {locked ? '已封存出价' : state.stage === 'reveal' ? '本轮已揭晓' : '思考出价中'}
                </div>
              </div>
              <div
                className="shrink-0 rounded-xl border px-2.5 py-1 font-mono text-sm tabular-nums"
                style={{
                  borderColor: 'color-mix(in srgb, var(--accent-gold) 38%, var(--border-subtle))',
                  background: 'color-mix(in srgb, var(--accent-gold) 12%, transparent)',
                  color: 'var(--accent-gold)'
                }}
              >
                {state.chips[seat.seatId]}
              </div>
            </div>
          );
        })}
      </div>

      {/* 当前拍品券面 */}
      <VoucherCard
        card={state.currentCard}
        round={state.currentRound}
        totalRounds={state.totalRounds}
        stage={state.stage}
        tiebreakBaseBids={state.tiebreakBaseBids}
        isMysteryRound={state.isMysteryRound}
      />

      {/* 揭晓区或我的暗拍控制台 */}
      {state.stage === 'reveal' && revealBanner ? (
        revealBanner
      ) : mySeat && mySeatId ? (
        <div className="cyber-card space-y-2 rounded-3xl p-4">
          {partnerSeat && (
            <div
              className="flex items-center justify-between text-xs"
              style={{ color: 'var(--text-muted)' }}
            >
              <span>
                对方状态：{partnerSeat.name}{' '}
                {partnerLocked ? '已封存暗拍出价' : '正在纠结出价，快语音试探一下'}
              </span>
            </div>
          )}
          <BidControlPanel
            seat={mySeat}
            chips={state.chips[mySeatId]}
            draftAmount={drafts[mySeatId]}
            locked={state.lockedSeatIds.includes(mySeatId)}
            lockedBidDisplay={state.myBid?.amount ?? null}
            accentVar="var(--accent-primary)"
            isSplit={false}
            hideValue={false}
            onToggleHide={() => undefined}
            onChangeAmount={(next) => setDrafts((d) => ({ ...d, [mySeatId]: next }))}
            onLock={() => void handleLockBid(mySeatId)}
            onUnlock={() => void handleUnlockBid(mySeatId)}
            busy={busy}
          />
        </div>
      ) : (
        <div
          className="cyber-card rounded-3xl p-5 text-center text-sm"
          style={{ color: 'var(--text-muted)' }}
        >
          当前为观战视角，等待双方封存暗拍出价后同步揭晓
        </div>
      )}

      {modals}
    </div>
  );
}
