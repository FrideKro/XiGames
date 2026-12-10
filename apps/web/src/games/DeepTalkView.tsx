import { useRef, useState } from 'react';
import type { DeepTalkClientState, DeepTalkHistoryEntry, DeepTalkTier } from '@xigames/games';
import { DEEP_TALK_TIERS } from '@xigames/games';
import { ConsentUnlockGate } from '../components/ConsentUnlockGate';
import {
  Check,
  Copy,
  Download,
  Edit3,
  Flame,
  Heart,
  History,
  PenLine,
  RefreshCw,
  RotateCcw,
  SkipForward,
  Sparkles,
  Users,
  X
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';

interface DeepTalkViewProps {
  state: DeepTalkClientState;
  isAdmin: boolean;
  onAction: (type: string, payload?: unknown) => Promise<boolean> | Promise<void> | void;
  onRestart?: () => Promise<unknown> | void;
}

const TIER_VISUAL: Record<
  DeepTalkTier,
  { accent: string; softBg: string; border: string; badge: string }
> = {
  icebreak: {
    accent: '#d97706',
    softBg: 'color-mix(in srgb, #d97706 10%, var(--bg-elevated))',
    border: 'color-mix(in srgb, #d97706 38%, var(--border-subtle))',
    badge: '一档'
  },
  spark: {
    accent: '#ea580c',
    softBg: 'color-mix(in srgb, #ea580c 11%, var(--bg-elevated))',
    border: 'color-mix(in srgb, #ea580c 42%, var(--border-subtle))',
    badge: '二档'
  },
  deep: {
    accent: '#be123c',
    softBg: 'color-mix(in srgb, #be123c 11%, var(--bg-elevated))',
    border: 'color-mix(in srgb, #be123c 44%, var(--border-subtle))',
    badge: '三档'
  },
  heat: {
    accent: '#9f1239',
    softBg: 'color-mix(in srgb, #9f1239 14%, var(--bg-elevated))',
    border: 'color-mix(in srgb, #9f1239 50%, var(--border-subtle))',
    badge: '四档 · 隐藏'
  }
};

function getTierLabel(tier: DeepTalkTier): string {
  return DEEP_TALK_TIERS.find((t) => t.id === tier)?.label ?? '微醺破冰';
}

function buildRecapText(state: DeepTalkClientState): string {
  const favorites = state.history.filter((h) => h.favorited);
  const chatted = state.history.filter((h) => !h.skipped);
  const lines: string[] = [
    `【深夜篝火 · 今晚心动回顾】`,
    `参与者：${state.seats[0].name} × ${state.seats[1].name}`,
    `本晚畅聊 ${chatted.length} 题 · 心动收藏 ${favorites.length} 张`,
    ''
  ];

  const list = favorites.length > 0 ? favorites : chatted.slice(0, 8);
  if (favorites.length > 0) {
    lines.push('❤ 心动收藏问题：');
  } else {
    lines.push('🔥 本晚聊过的问题：');
  }

  list.forEach((entry, idx) => {
    lines.push(`${idx + 1}. [${getTierLabel(entry.card.tier)}] ${entry.card.prompt}`);
    entry.followups.forEach((fu) => {
      lines.push(`   ↳ 追问：${fu.question}`);
    });
  });

  return lines.join('\n');
}

function wrapCanvasText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const lines: string[] = [];
  let current = '';
  for (const ch of text) {
    const test = current + ch;
    if (ctx.measureText(test).width > maxWidth && current) {
      lines.push(current);
      current = ch;
    } else {
      current = test;
    }
  }
  if (current) lines.push(current);
  return lines;
}

function exportBonfirePoster(state: DeepTalkClientState): void {
  const favorites = state.history.filter((h) => h.favorited);
  const items = (favorites.length > 0 ? favorites : state.history.filter((h) => !h.skipped)).slice(
    0,
    8
  );

  const width = 760;
  const padding = 44;
  const cardWidth = width - padding * 2;

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = 520;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  // 先使用精确字号预测量每张卡片的折行与高度，避免超宽与底部裁切
  const layouts = items.map((item) => {
    ctx.font = '20px sans-serif';
    const promptLines = wrapCanvasText(ctx, item.card.prompt, cardWidth - 44);
    let followupLine = '';
    if (item.followups[0]) {
      ctx.font = '15px sans-serif';
      const fuWrapped = wrapCanvasText(ctx, `追问：${item.followups[0].question}`, cardWidth - 44);
      followupLine =
        fuWrapped.length > 1 ? `${(fuWrapped[0] ?? '').slice(0, -1)}…` : (fuWrapped[0] ?? '');
    }
    const boxH = 56 + promptLines.length * 28 + (followupLine ? 28 : 0);
    return { item, promptLines, followupLine, boxH };
  });

  const contentHeight =
    layouts.length === 0 ? 80 : layouts.reduce((sum, layout) => sum + layout.boxH + 14, 0);
  const totalHeight = Math.max(520, 144 + contentHeight + 66);
  canvas.height = totalHeight;

  // Warm parchment background
  const grad = ctx.createLinearGradient(0, 0, width, totalHeight);
  grad.addColorStop(0, '#f9f2e7');
  grad.addColorStop(1, '#f0e1cb');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, totalHeight);

  // Subtle top accent bar
  const barGrad = ctx.createLinearGradient(0, 0, width, 0);
  barGrad.addColorStop(0, '#d97706');
  barGrad.addColorStop(0.5, '#ea580c');
  barGrad.addColorStop(1, '#be123c');
  ctx.fillStyle = barGrad;
  ctx.fillRect(0, 0, width, 10);

  ctx.fillStyle = '#3b2416';
  ctx.font = '30px sans-serif';
  ctx.fillText('深夜篝火 · 今晚心动回顾', padding, 70);

  ctx.fillStyle = '#7c5c43';
  ctx.font = '18px sans-serif';
  const chattedCount = state.history.filter((h) => !h.skipped).length;
  ctx.fillText(
    `${state.seats[0].name} × ${state.seats[1].name} · 共聊 ${chattedCount} 题 · 心动收藏 ${favorites.length} 张`,
    padding,
    106
  );

  let y = 144;
  if (layouts.length === 0) {
    ctx.fillStyle = '#7c5c43';
    ctx.font = '20px sans-serif';
    ctx.fillText('今晚的篝火才刚刚点亮，下次再把心动的问题存下来吧', padding, y + 32);
  } else {
    for (const { item, promptLines, followupLine, boxH } of layouts) {
      ctx.fillStyle = '#fffaf2';
      ctx.strokeStyle = 'rgba(146, 64, 14, 0.22)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.roundRect(padding, y, cardWidth, boxH, 16);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = TIER_VISUAL[item.card.tier].accent;
      ctx.font = '15px sans-serif';
      const prefix = item.favorited ? '❤ ' : '';
      ctx.fillText(
        `${prefix}${getTierLabel(item.card.tier)} · ${item.card.tag}`,
        padding + 22,
        y + 30
      );

      ctx.fillStyle = '#2d1b10';
      ctx.font = '20px sans-serif';
      promptLines.forEach((line, i) => {
        ctx.fillText(line, padding + 22, y + 60 + i * 28);
      });

      if (followupLine) {
        ctx.fillStyle = '#7c5c43';
        ctx.font = '15px sans-serif';
        ctx.fillText(followupLine, padding + 22, y + 62 + promptLines.length * 28);
      }

      y += boxH + 14;
    }
  }

  ctx.fillStyle = '#9a7b61';
  ctx.font = '14px sans-serif';
  ctx.fillText('XiGames · 深夜篝火三层升温卡', padding, totalHeight - 24);

  const link = document.createElement('a');
  link.download = `xigames-deep-talk-${Date.now()}.png`;
  link.href = canvas.toDataURL('image/png');
  link.click();
}

export function DeepTalkView({ state, isAdmin, onAction, onRestart }: DeepTalkViewProps) {
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [showCustomModal, setShowCustomModal] = useState(false);
  const [showHeatUnlockGate, setShowHeatUnlockGate] = useState(false);
  const [customTier, setCustomTier] = useState<DeepTalkTier>(state.activeTier);
  const [customPrompt, setCustomPrompt] = useState('');
  const [customTip, setCustomTip] = useState('');

  const [showRenameModal, setShowRenameModal] = useState(false);
  const [seatName0, setSeatName0] = useState(state.seats[0].name);
  const [seatName1, setSeatName1] = useState(state.seats[1].name);

  const [showHistoryDrawer, setShowHistoryDrawer] = useState(false);
  const [recapTab, setRecapTab] = useState<'favorites' | 'all'>('favorites');
  const [copied, setCopied] = useState(false);

  const swipeStartX = useRef<number | null>(null);

  async function dispatch(type: string, payload?: unknown) {
    if (busyAction) return;
    setBusyAction(type);
    try {
      await onAction(type, payload);
    } finally {
      setBusyAction(null);
    }
  }

  async function handleCopyRecap() {
    try {
      await navigator.clipboard.writeText(buildRecapText(state));
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // ignore clipboard errors
    }
  }

  async function handleSaveNames() {
    if (busyAction) return;
    setBusyAction('rename-seat');
    try {
      const n0 = seatName0.trim();
      const n1 = seatName1.trim();
      if (n0 && n0 !== state.seats[0].name) {
        await onAction('rename-seat', { seatIndex: 0, name: n0 });
      }
      if (n1 && n1 !== state.seats[1].name) {
        await onAction('rename-seat', { seatIndex: 1, name: n1 });
      }
      setShowRenameModal(false);
    } finally {
      setBusyAction(null);
    }
  }

  async function handleAddCustomCard() {
    const clean = customPrompt.trim();
    if (clean.length < 3) return;
    await dispatch('add-custom-card', {
      tier: customTier,
      prompt: clean,
      sparkTip: customTip.trim() || undefined
    });
    setCustomPrompt('');
    setCustomTip('');
    setShowCustomModal(false);
  }

  // 局末心动收藏回顾页
  if (state.stage === 'finished') {
    const chatted = state.history.filter((h) => !h.skipped);
    const favorites = state.history.filter((h) => h.favorited);
    const displayList: DeepTalkHistoryEntry[] = recapTab === 'favorites' ? favorites : chatted;

    return (
      <div className="mx-auto max-w-2xl space-y-4">
        <div className="cyber-card-glow rounded-3xl p-5 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="space-y-1">
              <div
                className="inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs"
                style={{
                  borderColor: TIER_VISUAL.deep.border,
                  background: TIER_VISUAL.deep.softBg,
                  color: TIER_VISUAL.deep.accent
                }}
              >
                <Flame className="h-3.5 w-3.5" />
                <span>深夜篝火 · 今晚回顾</span>
              </div>
              <h2 className="text-xl sm:text-2xl" style={{ color: 'var(--text-primary)' }}>
                {state.seats[0].name} × {state.seats[1].name}
              </h2>
              <p className="text-sm" style={{ color: 'var(--text-muted)' }}>
                本晚共畅聊 {chatted.length} 题，收入心动收藏 {favorites.length} 张
              </p>
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={handleCopyRecap}
                className="inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs transition"
                style={{
                  borderColor: 'var(--border-subtle)',
                  background: 'var(--bg-elevated)',
                  color: 'var(--text-primary)'
                }}
              >
                {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                <span>{copied ? '已复制清单' : '复制回顾文本'}</span>
              </button>
              <button
                type="button"
                onClick={() => exportBonfirePoster(state)}
                className="inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs transition"
                style={{
                  borderColor: TIER_VISUAL.spark.border,
                  background: TIER_VISUAL.spark.softBg,
                  color: TIER_VISUAL.spark.accent
                }}
              >
                <Download className="h-3.5 w-3.5" />
                <span>保存纪念长图</span>
              </button>
            </div>
          </div>

          <div
            className="flex items-center gap-2 border-b pb-3"
            style={{ borderColor: 'var(--border-subtle)' }}
          >
            <button
              type="button"
              onClick={() => setRecapTab('favorites')}
              className="inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs transition"
              style={{
                background: recapTab === 'favorites' ? TIER_VISUAL.deep.softBg : 'transparent',
                color: recapTab === 'favorites' ? TIER_VISUAL.deep.accent : 'var(--text-muted)'
              }}
            >
              <Heart className="h-3.5 w-3.5" />
              <span>心动收藏 ({favorites.length})</span>
            </button>
            <button
              type="button"
              onClick={() => setRecapTab('all')}
              className="inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs transition"
              style={{
                background: recapTab === 'all' ? 'var(--bg-elevated)' : 'transparent',
                color: recapTab === 'all' ? 'var(--text-primary)' : 'var(--text-muted)'
              }}
            >
              <History className="h-3.5 w-3.5" />
              <span>全部聊过 ({chatted.length})</span>
            </button>
          </div>

          {displayList.length === 0 ? (
            <div
              className="rounded-2xl border border-dashed p-6 text-center text-sm"
              style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-muted)' }}
            >
              {recapTab === 'favorites'
                ? '今晚还没有标记心动收藏，可以切到「全部聊过」补点红心'
                : '本局尚未翻开正式题目'}
            </div>
          ) : (
            <div className="space-y-3 max-h-[52vh] overflow-y-auto pr-1">
              {displayList.map((entry) => {
                const tv = TIER_VISUAL[entry.card.tier];
                return (
                  <div
                    key={`${entry.card.id}-${entry.archivedAt}`}
                    className="rounded-2xl border p-4 space-y-2"
                    style={{
                      borderColor: 'var(--border-subtle)',
                      background: 'var(--bg-elevated)'
                    }}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs"
                        style={{ background: tv.softBg, color: tv.accent }}
                      >
                        <span>{getTierLabel(entry.card.tier)}</span>
                        <span>·</span>
                        <span>{entry.card.tag}</span>
                      </span>
                      <button
                        type="button"
                        onClick={() => dispatch('toggle-favorite', { cardId: entry.card.id })}
                        className="inline-flex items-center gap-1 rounded-full px-2 py-1 text-xs transition"
                        style={{
                          color: entry.favorited ? '#be123c' : 'var(--text-muted)'
                        }}
                      >
                        <Heart
                          className="h-3.5 w-3.5"
                          fill={entry.favorited ? 'currentColor' : 'none'}
                        />
                        <span>{entry.favorited ? '已收藏' : '收藏'}</span>
                      </button>
                    </div>
                    <p className="text-sm leading-relaxed" style={{ color: 'var(--text-primary)' }}>
                      {entry.card.prompt}
                    </p>
                    {entry.followups.length > 0 && (
                      <div className="space-y-1.5 pt-1">
                        {entry.followups.map((fu) => (
                          <div
                            key={fu.id}
                            className="rounded-xl px-3 py-2 text-xs leading-relaxed"
                            style={{
                              background: 'var(--bg-surface)',
                              color: 'var(--text-muted)'
                            }}
                          >
                            <span style={{ color: tv.accent }}>深挖追问：</span>
                            {fu.question}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {isAdmin && onRestart && (
            <div className="pt-2 flex justify-end">
              <button
                type="button"
                onClick={() => onRestart()}
                className="inline-flex items-center gap-2 rounded-2xl px-5 py-2.5 text-sm transition"
                style={{
                  background: 'var(--accent-primary)',
                  color: '#fffaf2'
                }}
              >
                <RefreshCw className="h-4 w-4" />
                <span>再点一炉篝火</span>
              </button>
            </div>
          )}
        </div>
      </div>
    );
  }

  const activeVisual = TIER_VISUAL[state.activeTier];
  const current = state.currentCard;
  const currentCardVisual = current ? TIER_VISUAL[current.card.tier] : activeVisual;
  const speakerSeat = current
    ? state.seats[current.speakerIndex]
    : state.seats[state.activeSpeakerIndex];
  const reachedTarget = state.drawnCount >= state.config.targetCards;
  const remainingTotal = state.deckCounts.icebreak + state.deckCounts.spark + state.deckCounts.deep;

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      {/* 顶部篝火状态条 */}
      <div className="cyber-card rounded-2xl px-4 py-3 flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <span
            className="inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs"
            style={{
              borderColor: 'var(--border-subtle)',
              background: 'var(--bg-elevated)',
              color: 'var(--text-primary)'
            }}
          >
            <Users className="h-3.5 w-3.5" style={{ color: 'var(--accent-gold)' }} />
            <span>{state.resolvedPlayMode === 'shared' ? '同屏共享牌桌' : '双端实时同步'}</span>
          </span>

          {state.resolvedPlayMode === 'shared' && (
            <button
              type="button"
              onClick={() => {
                setSeatName0(state.seats[0].name);
                setSeatName1(state.seats[1].name);
                setShowRenameModal(true);
              }}
              className="inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs transition"
              style={{
                borderColor: 'var(--border-subtle)',
                color: 'var(--text-muted)'
              }}
            >
              <Edit3 className="h-3 w-3" />
              <span>
                {state.seats[0].name} & {state.seats[1].name}
              </span>
            </button>
          )}

          <span className="text-xs" style={{ color: 'var(--text-muted)' }}>
            已聊 {state.drawnCount}/{state.config.targetCards} 张 · 收藏 {state.favoriteCount}
          </span>
        </div>

        <div className="flex items-center gap-2">
          {state.history.length > 0 && (
            <button
              type="button"
              onClick={() => setShowHistoryDrawer((v) => !v)}
              className="inline-flex items-center gap-1 rounded-xl border px-2.5 py-1.5 text-xs transition"
              style={{
                borderColor: 'var(--border-subtle)',
                background: showHistoryDrawer ? 'var(--bg-elevated)' : 'transparent',
                color: 'var(--text-primary)'
              }}
            >
              <History className="h-3.5 w-3.5" />
              <span>记录 ({state.history.length})</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => dispatch('finish-session')}
            disabled={busyAction !== null}
            className="inline-flex items-center gap-1 rounded-xl border px-3 py-1.5 text-xs transition"
            style={{
              borderColor: reachedTarget ? TIER_VISUAL.deep.border : 'var(--border-subtle)',
              background: reachedTarget ? TIER_VISUAL.deep.softBg : 'var(--bg-elevated)',
              color: reachedTarget ? TIER_VISUAL.deep.accent : 'var(--text-primary)'
            }}
          >
            <Flame className="h-3.5 w-3.5" />
            <span>{reachedTarget ? '收尾看收藏' : '结束回顾'}</span>
          </button>
        </div>
      </div>

      {/* 四层升温档位切换 */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
        {DEEP_TALK_TIERS.map((tier) => {
          const tv = TIER_VISUAL[tier.id];
          const isActive = state.activeTier === tier.id;
          const isLockedHeat = tier.id === 'heat' && !state.heatUnlocked;
          const count = state.deckCounts[tier.id];
          return (
            <button
              key={tier.id}
              type="button"
              onClick={() => {
                if (isLockedHeat) {
                  setShowHeatUnlockGate((v) => !v);
                  return;
                }
                dispatch('select-tier', { tier: tier.id });
              }}
              disabled={busyAction !== null}
              className="rounded-2xl border p-2.5 sm:p-3 text-left transition"
              style={{
                borderColor: isActive ? tv.border : 'var(--border-subtle)',
                background: isActive ? tv.softBg : 'var(--bg-surface)',
                boxShadow: isActive ? `0 0 0 1px ${tv.border}` : 'none'
              }}
            >
              <div className="flex items-center justify-between gap-1">
                <span
                  className="text-xs"
                  style={{ color: isActive ? tv.accent : 'var(--text-muted)' }}
                >
                  {isLockedHeat ? '四档 · 待解锁' : tv.badge}
                </span>
                <span className="text-xs" style={{ color: 'var(--text-muted)' }}>
                  余 {count}
                </span>
              </div>
              <div
                className="mt-1 text-sm truncate"
                style={{ color: isActive ? tv.accent : 'var(--text-primary)' }}
              >
                {tier.label}
              </div>
              <div
                className="mt-0.5 hidden sm:block text-xs truncate"
                style={{ color: 'var(--text-muted)' }}
              >
                {tier.subtitle}
              </div>
            </button>
          );
        })}
      </div>

      {/* 四档隐藏温度双人长按解锁门禁 */}
      {showHeatUnlockGate && !state.heatUnlocked && (
        <ConsentUnlockGate
          compact
          title="解锁四档 · 炽热越界（亲密坦白）"
          subtitle="包含两性偏好、感官细节与深夜幻想话题，确认双方都准备好后按住 2 秒解锁"
          confirmedCount={state.heatConsentIds.length}
          requiredCount={state.resolvedPlayMode === 'online' ? 2 : 1}
          selfConfirmed={
            state.mySeatIndex !== null &&
            state.heatConsentIds.includes(state.seats[state.mySeatIndex].id)
          }
          onConfirm={() => {
            void dispatch('confirm-heat-unlock');
            if (state.resolvedPlayMode === 'shared') {
              setShowHeatUnlockGate(false);
            }
          }}
        />
      )}

      {/* 中央实体翻卡舞台（支持点击翻面与左右滑动抽下张） */}
      <div
        className="relative"
        onPointerDown={(e) => {
          swipeStartX.current = e.clientX;
        }}
        onPointerUp={(e) => {
          if (swipeStartX.current === null) return;
          const deltaX = e.clientX - swipeStartX.current;
          swipeStartX.current = null;
          if (Math.abs(deltaX) > 72 && current?.flipped && !busyAction) {
            void dispatch('draw-card', { autoFlip: false });
          }
        }}
      >
        <AnimatePresence mode="wait">
          {current ? (
            <motion.div
              key={`${current.card.id}-${current.flipped ? 'open' : 'back'}`}
              initial={{ opacity: 0, rotateY: current.flipped ? -16 : 12, scale: 0.98 }}
              animate={{ opacity: 1, rotateY: 0, scale: 1 }}
              exit={{ opacity: 0, rotateY: 16, scale: 0.98 }}
              transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
              className="cyber-card-glow rounded-3xl border p-5 sm:p-7 min-h-[290px] flex flex-col justify-between gap-5"
              style={{
                borderColor: currentCardVisual.border,
                background: current.flipped
                  ? 'var(--bg-surface)'
                  : `linear-gradient(145deg, color-mix(in srgb, ${currentCardVisual.accent} 14%, var(--bg-surface)), var(--bg-elevated))`
              }}
            >
              {!current.flipped ? (
                /* 卡背：点击翻面仪式感 */
                <button
                  type="button"
                  onClick={() => dispatch('flip-card')}
                  disabled={busyAction !== null}
                  className="w-full flex-1 flex flex-col items-center justify-center text-center gap-4 py-6 cursor-pointer"
                >
                  <div
                    className="flex h-16 w-16 items-center justify-center rounded-2xl border"
                    style={{
                      borderColor: currentCardVisual.border,
                      background: currentCardVisual.softBg,
                      color: currentCardVisual.accent
                    }}
                  >
                    <Flame className="h-8 w-8" />
                  </div>
                  <div className="space-y-1.5">
                    <div
                      className="text-xs tracking-wide"
                      style={{ color: currentCardVisual.accent }}
                    >
                      {getTierLabel(current.card.tier)} · {current.card.tag}
                    </div>
                    <div className="text-lg sm:text-xl" style={{ color: 'var(--text-primary)' }}>
                      轻触翻开这张深夜问题卡
                    </div>
                    <div className="text-xs" style={{ color: 'var(--text-muted)' }}>
                      本张由「{speakerSeat.name}」先开口回答 · 双方屏幕将同步翻面
                    </div>
                  </div>
                </button>
              ) : (
                /* 卡面正面 */
                <>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className="inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs"
                        style={{
                          background: currentCardVisual.softBg,
                          color: currentCardVisual.accent
                        }}
                      >
                        <Flame className="h-3.5 w-3.5" />
                        <span>{getTierLabel(current.card.tier)}</span>
                        <span>·</span>
                        <span>{current.card.tag}</span>
                      </span>
                      {current.card.source === 'ai' && (
                        <span
                          className="rounded-full border px-2.5 py-0.5 text-xs"
                          style={{
                            borderColor: 'var(--border-subtle)',
                            color: 'var(--text-muted)'
                          }}
                        >
                          AI 定制
                        </span>
                      )}
                      {current.card.source === 'custom' && (
                        <span
                          className="rounded-full border px-2.5 py-0.5 text-xs"
                          style={{
                            borderColor: currentCardVisual.border,
                            color: currentCardVisual.accent
                          }}
                        >
                          手写卡
                        </span>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => dispatch('toggle-favorite')}
                      disabled={busyAction !== null}
                      className="inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs transition"
                      style={{
                        borderColor: current.favorited
                          ? TIER_VISUAL.deep.border
                          : 'var(--border-subtle)',
                        background: current.favorited
                          ? TIER_VISUAL.deep.softBg
                          : 'var(--bg-elevated)',
                        color: current.favorited ? '#be123c' : 'var(--text-muted)'
                      }}
                    >
                      <Heart
                        className="h-3.5 w-3.5"
                        fill={current.favorited ? 'currentColor' : 'none'}
                      />
                      <span>{current.favorited ? '已心动收藏' : '心动收藏'}</span>
                    </button>
                  </div>

                  {/* 问题正文 */}
                  <div className="space-y-3 py-2">
                    <p
                      className="text-xl sm:text-2xl leading-relaxed"
                      style={{ color: 'var(--text-primary)' }}
                    >
                      {current.card.prompt}
                    </p>
                    <p className="text-xs sm:text-sm" style={{ color: 'var(--text-muted)' }}>
                      {current.card.sparkTip}
                    </p>
                  </div>

                  {/* AI 深挖追问区 */}
                  {(current.followups.length > 0 || current.followupLoading) && (
                    <div
                      className="space-y-2 rounded-2xl border p-3.5"
                      style={{
                        borderColor: currentCardVisual.border,
                        background: currentCardVisual.softBg
                      }}
                    >
                      {current.followups.map((fu) => (
                        <div key={fu.id} className="space-y-1">
                          <div
                            className="inline-flex items-center gap-1 text-xs"
                            style={{ color: currentCardVisual.accent }}
                          >
                            <Sparkles className="h-3.5 w-3.5" />
                            <span>{fu.origin === 'ai' ? 'AI 深挖一问' : '篝火精选追问'}</span>
                          </div>
                          <p
                            className="text-sm leading-relaxed"
                            style={{ color: 'var(--text-primary)' }}
                          >
                            {fu.question}
                          </p>
                        </div>
                      ))}

                      {current.followupLoading && (
                        <div
                          className="flex items-center gap-2 text-xs animate-pulse"
                          style={{ color: currentCardVisual.accent }}
                        >
                          <Sparkles className="h-3.5 w-3.5" />
                          <span>正在沿着这个话题构思一句深挖追问…</span>
                        </div>
                      )}
                    </div>
                  )}

                  {/* 先答人与滑动提示 */}
                  <div
                    className="flex flex-wrap items-center justify-between gap-2 border-t pt-3 text-xs"
                    style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-muted)' }}
                  >
                    <div className="flex items-center gap-1.5">
                      <span>先答人：</span>
                      <span
                        className="rounded-full px-2.5 py-0.5"
                        style={{
                          background: 'var(--bg-elevated)',
                          color: 'var(--text-primary)'
                        }}
                      >
                        {speakerSeat.name}
                        {current.reversed ? '（反问接招）' : ''}
                      </span>
                    </div>
                    <span>左右轻滑卡片或点击下方抽下一张</span>
                  </div>
                </>
              )}
            </motion.div>
          ) : null}
        </AnimatePresence>
      </div>

      {/* 底部互动道具与抽卡控制栏 */}
      <div className="cyber-card rounded-2xl p-3.5 sm:p-4 space-y-3">
        <div className="grid grid-cols-3 gap-2">
          <button
            type="button"
            onClick={() => dispatch('use-skip')}
            disabled={!current?.flipped || state.tokens.skip <= 0 || busyAction !== null}
            className="flex flex-col items-center justify-center gap-1 rounded-xl border px-2 py-2.5 text-xs transition disabled:opacity-45"
            style={{
              borderColor: 'var(--border-subtle)',
              background: 'var(--bg-elevated)',
              color: 'var(--text-primary)'
            }}
          >
            <SkipForward className="h-4 w-4" style={{ color: 'var(--accent-gold)' }} />
            <span>跳过券 ({state.tokens.skip})</span>
          </button>

          <button
            type="button"
            onClick={() => dispatch('use-reverse')}
            disabled={!current?.flipped || state.tokens.reverse <= 0 || busyAction !== null}
            className="flex flex-col items-center justify-center gap-1 rounded-xl border px-2 py-2.5 text-xs transition disabled:opacity-45"
            style={{
              borderColor: 'var(--border-subtle)',
              background: 'var(--bg-elevated)',
              color: 'var(--text-primary)'
            }}
          >
            <RotateCcw className="h-4 w-4" style={{ color: '#ea580c' }} />
            <span>反问卡 ({state.tokens.reverse})</span>
          </button>

          <button
            type="button"
            onClick={() => dispatch('request-ai-followup')}
            disabled={
              !current?.flipped ||
              current.followupLoading ||
              current.followups.length >= 3 ||
              state.tokens.aiFollowup <= 0 ||
              busyAction !== null
            }
            className="flex flex-col items-center justify-center gap-1 rounded-xl border px-2 py-2.5 text-xs transition disabled:opacity-45"
            style={{
              borderColor: TIER_VISUAL.deep.border,
              background: TIER_VISUAL.deep.softBg,
              color: TIER_VISUAL.deep.accent
            }}
          >
            <Sparkles className="h-4 w-4" />
            <span>AI 深挖 ({state.tokens.aiFollowup})</span>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setCustomTier(state.activeTier);
              setShowCustomModal(true);
            }}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl border px-3.5 py-2.5 text-xs transition"
            style={{
              borderColor: 'var(--border-subtle)',
              background: 'var(--bg-elevated)',
              color: 'var(--text-primary)'
            }}
          >
            <PenLine className="h-4 w-4" />
            <span>手写问题卡</span>
          </button>

          <div
            className="inline-flex items-center gap-1 rounded-xl border p-1 text-xs"
            style={{ borderColor: 'var(--border-subtle)', background: 'var(--bg-elevated)' }}
          >
            <button
              type="button"
              onClick={() => dispatch('set-followup-tone', { tone: 'warm' })}
              className="rounded-lg px-2.5 py-1.5 transition"
              style={{
                background: state.followupTone === 'warm' ? 'var(--bg-surface)' : 'transparent',
                color: state.followupTone === 'warm' ? 'var(--text-primary)' : 'var(--text-muted)'
              }}
            >
              温柔走心
            </button>
            <button
              type="button"
              onClick={() => dispatch('set-followup-tone', { tone: 'tease' })}
              className="rounded-lg px-2.5 py-1.5 transition"
              style={{
                background:
                  state.followupTone === 'tease' ? TIER_VISUAL.heat.softBg : 'transparent',
                color:
                  state.followupTone === 'tease' ? TIER_VISUAL.heat.accent : 'var(--text-muted)'
              }}
            >
              暧昧起哄
            </button>
          </div>

          <button
            type="button"
            onClick={() =>
              current && !current.flipped
                ? dispatch('flip-card')
                : dispatch('draw-card', { autoFlip: false })
            }
            disabled={busyAction !== null}
            className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm transition disabled:opacity-50"
            style={{
              background: activeVisual.accent,
              color: '#fffaf2'
            }}
          >
            <Flame className="h-4 w-4" />
            <span>
              {current && !current.flipped
                ? '翻开这张卡片'
                : remainingTotal > 0
                  ? `抽下一张「${getTierLabel(state.activeTier)}」`
                  : '牌堆已空，进入回顾'}
            </span>
          </button>
        </div>
      </div>

      {/* 历史记录折叠区 */}
      {showHistoryDrawer && state.history.length > 0 && (
        <div className="cyber-card rounded-2xl p-4 space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-sm" style={{ color: 'var(--text-primary)' }}>
              本晚已聊记录
            </span>
            <button
              type="button"
              onClick={() => setShowHistoryDrawer(false)}
              className="text-xs"
              style={{ color: 'var(--text-muted)' }}
            >
              收起
            </button>
          </div>
          <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
            {state.history.map((entry) => (
              <div
                key={`${entry.card.id}-${entry.archivedAt}`}
                className="flex items-start justify-between gap-3 rounded-xl border px-3 py-2.5"
                style={{
                  borderColor: 'var(--border-subtle)',
                  background: 'var(--bg-elevated)'
                }}
              >
                <div className="min-w-0 space-y-0.5">
                  <div className="text-xs" style={{ color: 'var(--text-muted)' }}>
                    {getTierLabel(entry.card.tier)} · {entry.card.tag}
                    {entry.skipped ? ' · 已跳过' : ''}
                  </div>
                  <div className="text-xs leading-relaxed" style={{ color: 'var(--text-primary)' }}>
                    {entry.card.prompt}
                  </div>
                </div>
                {!entry.skipped && (
                  <button
                    type="button"
                    onClick={() => dispatch('toggle-favorite', { cardId: entry.card.id })}
                    className="shrink-0 p-1"
                    style={{ color: entry.favorited ? '#be123c' : 'var(--text-muted)' }}
                    aria-label="切换心动收藏"
                  >
                    <Heart className="h-4 w-4" fill={entry.favorited ? 'currentColor' : 'none'} />
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 手写问题卡弹窗 */}
      {showCustomModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-xs">
          <div className="cyber-card w-full max-w-md rounded-3xl p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base" style={{ color: 'var(--text-primary)' }}>
                手写一张专属问题卡
              </h3>
              <button
                type="button"
                onClick={() => setShowCustomModal(false)}
                style={{ color: 'var(--text-muted)' }}
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-3">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {DEEP_TALK_TIERS.map((t) => {
                  const selected = customTier === t.id;
                  const tv = TIER_VISUAL[t.id];
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setCustomTier(t.id)}
                      className="rounded-xl border px-2 py-2 text-xs transition"
                      style={{
                        borderColor: selected ? tv.border : 'var(--border-subtle)',
                        background: selected ? tv.softBg : 'var(--bg-elevated)',
                        color: selected ? tv.accent : 'var(--text-muted)'
                      }}
                    >
                      {t.label}
                    </button>
                  );
                })}
              </div>

              <div className="space-y-1.5">
                <label className="text-xs" style={{ color: 'var(--text-muted)' }}>
                  想问对方的问题（放入该档位牌堆顶，下张即抽）
                </label>
                <textarea
                  rows={3}
                  maxLength={100}
                  value={customPrompt}
                  onChange={(e) => setCustomPrompt(e.target.value)}
                  placeholder="例如：如果我们明天突然有一整天不用看手机，你最想和我去哪"
                  className="cyber-input w-full rounded-xl px-3 py-2.5 text-sm"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs" style={{ color: 'var(--text-muted)' }}>
                  附带一句暖场小提示（可选）
                </label>
                <input
                  type="text"
                  maxLength={40}
                  value={customTip}
                  onChange={(e) => setCustomTip(e.target.value)}
                  placeholder="例如：不许敷衍，要说具体地点"
                  className="cyber-input w-full rounded-xl px-3 py-2 text-sm"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowCustomModal(false)}
                className="rounded-xl border px-4 py-2 text-xs"
                style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-muted)' }}
              >
                取消
              </button>
              <button
                type="button"
                onClick={handleAddCustomCard}
                disabled={customPrompt.trim().length < 3 || busyAction !== null}
                className="rounded-xl px-4 py-2 text-xs disabled:opacity-45"
                style={{ background: 'var(--accent-primary)', color: '#fffaf2' }}
              >
                放进牌堆顶
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 同屏席位改名弹窗 */}
      {showRenameModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-xs">
          <div className="cyber-card w-full max-w-sm rounded-3xl p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base" style={{ color: 'var(--text-primary)' }}>
                修改同屏双方称呼
              </h3>
              <button
                type="button"
                onClick={() => setShowRenameModal(false)}
                style={{ color: 'var(--text-muted)' }}
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-3">
              <div className="space-y-1">
                <label className="text-xs" style={{ color: 'var(--text-muted)' }}>
                  席位 A
                </label>
                <input
                  type="text"
                  maxLength={16}
                  value={seatName0}
                  onChange={(e) => setSeatName0(e.target.value)}
                  className="cyber-input w-full rounded-xl px-3 py-2 text-sm"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs" style={{ color: 'var(--text-muted)' }}>
                  席位 B
                </label>
                <input
                  type="text"
                  maxLength={16}
                  value={seatName1}
                  onChange={(e) => setSeatName1(e.target.value)}
                  className="cyber-input w-full rounded-xl px-3 py-2 text-sm"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowRenameModal(false)}
                className="rounded-xl border px-4 py-2 text-xs"
                style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-muted)' }}
              >
                取消
              </button>
              <button
                type="button"
                onClick={handleSaveNames}
                className="rounded-xl px-4 py-2 text-xs"
                style={{ background: 'var(--accent-primary)', color: '#fffaf2' }}
              >
                保存称呼
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
