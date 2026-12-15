import { useEffect, useState, type FormEvent } from 'react';
import {
  Check,
  ChevronDown,
  ChevronUp,
  Clock,
  Eye,
  Minus,
  Play,
  Plus,
  Radio,
  RefreshCw,
  RotateCw,
  Send,
  Sparkles,
  Trophy
} from 'lucide-react';
import type { RoomPublicSnapshot } from '@xigames/shared';
import type { WavelengthClientState } from '@xigames/games';
import { Relationships } from './wavelength/Relationships';
import { TableView } from './wavelength/TableView';
import { KnowMeRound } from './wavelength/KnowMeRound';
import { WavelengthDial, type WavelengthDialMarker } from './wavelength/WavelengthDial';

interface WavelengthViewProps {
  state: WavelengthClientState;
  players: RoomPublicSnapshot['players'];
  selfPlayerId: string;
  isAdmin: boolean;
  onAction: (type: string, payload?: unknown) => Promise<boolean>;
  onRestart: () => void;
}

export function WavelengthView({
  state,
  players,
  selfPlayerId,
  isAdmin,
  onAction,
  onRestart
}: WavelengthViewProps) {
  const [clueDraft, setClueDraft] = useState('');
  const [customTarget, setCustomTarget] = useState(50);
  const [guessValue, setGuessValue] = useState<number>(state.myGuess ?? 50);
  const [submitting, setSubmitting] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState(state.guessSeconds);
  const [showHistory, setShowHistory] = useState(false);
  const [targetMasked, setTargetMasked] = useState(false);

  const knowMe = state.targetMode === 'know_me';
  const table = state.targetMode === 'table';
  const playerMap = new Map(players.map((p) => [p.id, p]));
  const psychic = playerMap.get(state.psychicId);
  const isParticipant = state.playerOrder.includes(selfPlayerId);
  const isPsychic = selfPlayerId === state.psychicId;
  const canControlAdvance = isPsychic || isAdmin;

  useEffect(() => {
    setClueDraft('');
    setCustomTarget(state.targetValue ?? 50);
    if (state.stage === 'clue') {
      setTargetMasked(false);
    } else if (state.stage === 'guessing') {
      setTargetMasked(true);
    }
  }, [state.currentRound, state.stage, state.targetValue]);

  useEffect(() => {
    setGuessValue(state.myGuess ?? 50);
  }, [state.currentRound, state.stage, state.myGuess]);

  useEffect(() => {
    if (state.stage !== 'guessing' || typeof state.phaseEndsAt !== 'number') return;
    const endAt = state.phaseEndsAt;
    const tick = () => {
      setSecondsLeft(Math.max(0, Math.ceil((endAt - Date.now()) / 1000)));
    };
    tick();
    const timer = setInterval(tick, 500);
    return () => clearInterval(timer);
  }, [state.stage, state.phaseEndsAt]);

  const handleClueSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const trimmed = clueDraft.trim();
    const isCoupleMeter = state.targetMode === 'couple_meter';
    if ((!trimmed && !isCoupleMeter) || submitting) return;
    setSubmitting(true);
    try {
      await onAction('submit-clue', {
        clue: trimmed || state.currentSpectrum.category || '猜猜我心里的真实刻度',
        ...(isCoupleMeter ? { targetValue: customTarget } : {})
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleReroll = async () => {
    if (submitting) return;
    setSubmitting(true);
    try {
      await onAction('reroll-spectrum');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSkipClue = async () => {
    if (submitting || !isAdmin || psychic?.online !== false || state.stage !== 'clue') return;
    setSubmitting(true);
    try {
      await onAction('skip-clue');
    } finally {
      setSubmitting(false);
    }
  };

  const handleLockGuess = async () => {
    if (submitting) return;
    setSubmitting(true);
    try {
      await onAction('submit-guess', { value: guessValue });
    } finally {
      setSubmitting(false);
    }
  };

  const handleRevealNow = async () => {
    if (submitting) return;
    setSubmitting(true);
    try {
      await onAction('reveal-now');
    } finally {
      setSubmitting(false);
    }
  };

  const handleNextRound = async () => {
    if (submitting) return;
    setSubmitting(true);
    try {
      await onAction('next-round');
    } finally {
      setSubmitting(false);
    }
  };

  const adjustGuess = (delta: number) => {
    setGuessValue((prev) => Math.max(0, Math.min(100, prev + delta)));
  };

  const guesserIds = state.playerOrder.filter((id) => id !== state.psychicId);
  const lockedSet = new Set(state.lockedPlayerIds);

  const revealMarkers: WavelengthDialMarker[] =
    state.stage === 'reveal' && state.lastRoundSummary
      ? state.lastRoundSummary.guesses.map((g) => {
          const p = playerMap.get(g.playerId);
          return {
            playerId: g.playerId,
            name: p?.name ?? '玩家',
            avatar: p?.avatar ?? '🎭',
            value: g.value,
            score: g.score,
            isSelf: g.playerId === selfPlayerId
          };
        })
      : [];

  return (
    <div className="min-w-0 space-y-4 [overflow-wrap:anywhere] short-landscape:space-y-3">
      {/* 顶部轮次与状态栏 */}
      <div className="cyber-card flex flex-wrap items-center justify-between gap-2 rounded-2xl px-4 py-3 text-sm">
        <div className="flex flex-wrap items-center gap-2">
          <span
            className="rounded-lg px-2 py-0.5 text-xs"
            style={{
              background: 'color-mix(in srgb, var(--accent-primary) 16%, transparent)',
              color: 'var(--accent-primary)'
            }}
          >
            第 {state.currentRound} / {state.totalRounds} 轮
          </span>
          <span className="text-xs" style={{ color: 'var(--text-muted)' }}>
            {state.themeLabel}
          </span>
          <span
            className="inline-flex items-center gap-1 rounded-lg px-2 py-0.5 text-xs"
            style={{
              background: 'var(--bg-elevated)',
              color: 'var(--text-muted)'
            }}
          >
            <Sparkles className="h-3 w-3" />
            {table
              ? '全桌三观'
              : knowMe
                ? '你真的了解我吗'
                : state.targetMode === 'couple_meter'
                  ? '猜我对你的刻度'
                  : state.origin === 'ai'
                    ? 'AI 光谱'
                    : '经典光谱'}
          </span>
        </div>

        <div className="flex items-center gap-3 text-xs">
          {state.stage === 'guessing' && (
            <span
              className="inline-flex items-center gap-1 rounded-lg px-2 py-0.5"
              style={{
                background: 'color-mix(in srgb, var(--accent-warn) 16%, transparent)',
                color: 'var(--accent-warn)'
              }}
            >
              <Clock className="h-3.5 w-3.5" />
              {secondsLeft}s
            </span>
          )}
          {!table && (
            <span style={{ color: 'var(--text-muted)' }}>
              我的得分：
              <span style={{ color: 'var(--text-primary)' }}>
                {state.scores[selfPlayerId] ?? 0}
              </span>
            </span>
          )}
        </div>
      </div>

      {/* 心灵感应者横幅 */}
      {!table && state.stage !== 'finished' && (
        <div
          className="flex flex-wrap items-center justify-between gap-2 rounded-2xl px-4 py-2.5 text-sm"
          style={{
            background: 'var(--bg-elevated)',
            border: '1px solid var(--border-subtle)'
          }}
        >
          <div className="flex min-w-0 flex-wrap items-center gap-2">
            <Radio className="h-4 w-4" style={{ color: 'var(--accent-primary)' }} />
            <span style={{ color: 'var(--text-muted)' }}>
              {knowMe ? '本轮主角' : '本轮心灵感应者'}
            </span>
            <span style={{ color: 'var(--text-primary)' }}>
              {psychic?.avatar ?? '🎙️'} {psychic?.name ?? '出题人'}
            </span>
            {isPsychic && (
              <span
                className="rounded-md px-2 py-0.5 text-xs"
                style={{
                  background: 'color-mix(in srgb, var(--accent-primary) 16%, transparent)',
                  color: 'var(--accent-primary)'
                }}
              >
                就是你
              </span>
            )}
          </div>
          {!knowMe && state.currentSpectrum.category && (
            <span className="text-xs" style={{ color: 'var(--text-muted)' }}>
              #{state.currentSpectrum.category}
            </span>
          )}
        </div>
      )}

      {/* 阶段 1：出题阶段 */}
      {knowMe && state.stage !== 'finished' && (
        <KnowMeRound
          key={JSON.stringify([
            state.matchId,
            state.currentRound,
            state.rerollUsedInRound,
            state.stage,
            selfPlayerId,
            state.myGuess !== null
          ])}
          state={state}
          players={players}
          selfPlayerId={selfPlayerId}
          isAdmin={isAdmin}
          onAction={onAction}
        />
      )}
      {!table && !knowMe && state.stage === 'clue' && (
        <div className="cyber-card space-y-4 rounded-2xl p-4 sm:p-5">
          <WavelengthDial
            spectrum={state.currentSpectrum}
            targetValue={
              isPsychic && state.targetMode === 'couple_meter' ? customTarget : state.targetValue
            }
            showTarget={isPsychic}
            privacyToggleable={isPsychic}
            masked={targetMasked}
            onMaskedChange={setTargetMasked}
          />

          {isPsychic ? (
            <form onSubmit={handleClueSubmit} className="space-y-3">
              {state.targetMode === 'couple_meter' && !targetMasked && (
                <div
                  className="rounded-xl border p-3 space-y-2"
                  style={{
                    borderColor:
                      'color-mix(in srgb, var(--accent-primary) 34%, var(--border-subtle))',
                    background: 'var(--bg-elevated)'
                  }}
                >
                  <div className="flex items-center justify-between text-xs">
                    <span style={{ color: 'var(--accent-primary)' }}>
                      拖动设定你的真实刻度：{state.currentSpectrum.category ?? '心动刻度'}
                    </span>
                    <span className="font-mono" style={{ color: 'var(--accent-gold)' }}>
                      {customTarget} / 100
                    </span>
                  </div>
                  <input
                    type="range"
                    min={8}
                    max={92}
                    value={customTarget}
                    onChange={(e) => setCustomTarget(Number(e.target.value))}
                    className="w-full accent-orange-500"
                  />
                </div>
              )}
              <div className="text-xs" style={{ color: 'var(--text-muted)' }}>
                {state.targetMode === 'couple_meter'
                  ? '可补充一句俏皮暗示（留空则直接发送当前心动主题），让对方拨表盘猜你的真实刻度'
                  : '根据上方靶心位置，给出一个有画面感的词语或短句线索，引导大家把指针拨向靶心'}
              </div>
              <div className="flex flex-col gap-2 sm:flex-row">
                <input
                  type="text"
                  value={clueDraft}
                  onChange={(e) => setClueDraft(e.target.value)}
                  maxLength={40}
                  placeholder={
                    state.targetMode === 'couple_meter'
                      ? '可选暗示（如：今晚已经快忍不住了）'
                      : '输入线索（如：刚出炉的蛋挞、周一早八）'
                  }
                  className="cyber-input min-w-0 flex-1 rounded-xl px-3.5 py-2.5 text-sm"
                />
                <button
                  type="submit"
                  disabled={
                    submitting || (state.targetMode !== 'couple_meter' && !clueDraft.trim())
                  }
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl px-4 py-2.5 text-sm transition disabled:opacity-50"
                  style={{
                    background: 'var(--accent-primary)',
                    color: 'var(--bg-base)'
                  }}
                >
                  <Send className="h-4 w-4" />
                  发出线索
                </button>
              </div>
              {state.allowReroll && state.rerollUsedInRound < 1 && (
                <button
                  type="button"
                  onClick={handleReroll}
                  disabled={submitting}
                  className="inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs transition disabled:opacity-50"
                  style={{
                    background: 'var(--bg-elevated)',
                    border: '1px solid var(--border-subtle)',
                    color: 'var(--text-muted)'
                  }}
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  换一张光谱（本轮限 1 次）
                </button>
              )}
            </form>
          ) : (
            <div className="space-y-3">
              <div
                className="rounded-xl px-4 py-3 text-center text-sm"
                style={{
                  background: 'var(--bg-elevated)',
                  color: 'var(--text-muted)'
                }}
              >
                正在等待 {psychic?.name ?? '心灵感应者'} 观察靶心并给出脑洞线索
              </div>
              {isAdmin && psychic?.online === false && (
                <button
                  type="button"
                  onClick={handleSkipClue}
                  disabled={submitting}
                  className="min-h-11 w-full rounded-xl border px-3 py-2 text-sm disabled:opacity-50"
                  style={{ borderColor: 'var(--border-subtle)', color: 'var(--accent-primary)' }}
                >
                  出题人已离线，跳过本轮
                </button>
              )}
              {isAdmin && state.allowReroll && state.rerollUsedInRound < 1 && (
                <div className="flex justify-center">
                  <button
                    type="button"
                    onClick={handleReroll}
                    disabled={submitting}
                    className="inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs transition disabled:opacity-50"
                    style={{
                      background: 'var(--bg-elevated)',
                      border: '1px solid var(--border-subtle)',
                      color: 'var(--text-muted)'
                    }}
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    代换一张光谱（本轮限 1 次）
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* 阶段 2：猜刻度阶段 */}
      {!table && !knowMe && state.stage === 'guessing' && (
        <div className="cyber-card space-y-4 rounded-2xl p-4 sm:p-5">
          {/* 线索展示 */}
          <div
            className="rounded-2xl px-4 py-3 text-center"
            style={{
              background: 'color-mix(in srgb, var(--accent-primary) 12%, var(--bg-elevated))',
              border: '1px solid color-mix(in srgb, var(--accent-primary) 35%, transparent)'
            }}
          >
            <div className="text-xs" style={{ color: 'var(--text-muted)' }}>
              {psychic?.name ?? '心灵感应者'} 给出的线索
            </div>
            <div className="mt-1 text-lg" style={{ color: 'var(--text-primary)' }}>
              「{state.clue}」
            </div>
          </div>

          <WavelengthDial
            spectrum={state.currentSpectrum}
            targetValue={state.targetValue}
            showTarget={isPsychic}
            privacyToggleable={isPsychic}
            masked={targetMasked}
            onMaskedChange={setTargetMasked}
            interactive={isParticipant && !isPsychic}
            value={guessValue}
            onChange={setGuessValue}
          />

          {isParticipant && !isPsychic ? (
            <div className="space-y-3">
              {/* 精细微调控制 */}
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => adjustGuess(-5)}
                  className="rounded-xl px-2.5 py-2 text-xs"
                  style={{
                    background: 'var(--bg-elevated)',
                    border: '1px solid var(--border-subtle)',
                    color: 'var(--text-primary)'
                  }}
                >
                  -5
                </button>
                <button
                  type="button"
                  onClick={() => adjustGuess(-1)}
                  aria-label="减 1"
                  className="rounded-xl p-2"
                  style={{
                    background: 'var(--bg-elevated)',
                    border: '1px solid var(--border-subtle)',
                    color: 'var(--text-primary)'
                  }}
                >
                  <Minus className="h-4 w-4" />
                </button>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={guessValue}
                  onChange={(e) => setGuessValue(Number(e.target.value))}
                  className="flex-1 accent-[var(--accent-primary)]"
                />
                <button
                  type="button"
                  onClick={() => adjustGuess(1)}
                  aria-label="加 1"
                  className="rounded-xl p-2"
                  style={{
                    background: 'var(--bg-elevated)',
                    border: '1px solid var(--border-subtle)',
                    color: 'var(--text-primary)'
                  }}
                >
                  <Plus className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => adjustGuess(5)}
                  className="rounded-xl px-2.5 py-2 text-xs"
                  style={{
                    background: 'var(--bg-elevated)',
                    border: '1px solid var(--border-subtle)',
                    color: 'var(--text-primary)'
                  }}
                >
                  +5
                </button>
              </div>

              <button
                type="button"
                onClick={handleLockGuess}
                disabled={submitting}
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl px-4 py-3 text-sm transition disabled:opacity-50"
                style={{
                  background: 'var(--accent-primary)',
                  color: 'var(--bg-base)'
                }}
              >
                <Check className="h-4 w-4" />
                {state.myGuess !== null
                  ? `已锁定 ${state.myGuess}（点击更新为 ${guessValue}）`
                  : `锁定刻度 ${guessValue}`}
              </button>
            </div>
          ) : isPsychic ? (
            <div className="space-y-3">
              <div className="text-center text-xs" style={{ color: 'var(--text-muted)' }}>
                等待大家拖动表盘猜刻度（全员锁定后自动揭晓）
              </div>
            </div>
          ) : (
            <div
              className="rounded-xl px-4 py-3 text-center text-xs"
              style={{
                background: 'var(--bg-elevated)',
                color: 'var(--text-muted)'
              }}
            >
              本局观战中，待下一局开始后可参与猜刻度
            </div>
          )}

          <p className="text-center text-xs" style={{ color: 'var(--text-muted)' }}>
            全员锁定或倒计时结束自动揭晓，未提交得 0 分
          </p>
          {/* 锁定进度条 */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs">
            <div className="flex flex-wrap items-center gap-1.5">
              <span style={{ color: 'var(--text-muted)' }}>
                锁定进度 ({state.lockedPlayerIds.length}/{guesserIds.length})：
              </span>
              {guesserIds.map((pid) => {
                const p = playerMap.get(pid);
                const locked = lockedSet.has(pid);
                return (
                  <span
                    key={pid}
                    className="inline-flex items-center gap-1 rounded-lg px-2 py-0.5"
                    style={{
                      background: locked
                        ? 'color-mix(in srgb, var(--accent-primary) 16%, transparent)'
                        : 'var(--bg-elevated)',
                      color: locked ? 'var(--accent-primary)' : 'var(--text-muted)'
                    }}
                  >
                    {p?.avatar ?? '🎭'} {p?.name ?? pid}
                    {locked && <Check className="h-3 w-3" />}
                  </span>
                );
              })}
            </div>

            {canControlAdvance && (
              <button
                type="button"
                onClick={handleRevealNow}
                disabled={submitting}
                className="inline-flex items-center gap-1 rounded-xl px-3 py-1.5 text-xs transition"
                style={{
                  background: 'var(--bg-elevated)',
                  border: '1px solid var(--border-subtle)',
                  color: 'var(--text-primary)'
                }}
              >
                <Eye className="h-3.5 w-3.5" />
                提前揭晓
              </button>
            )}
          </div>
        </div>
      )}

      {/* 阶段 3：揭晓结果 */}
      {!table && !knowMe && state.stage === 'reveal' && state.lastRoundSummary && (
        <div className="cyber-card space-y-4 rounded-2xl p-4 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="text-xs" style={{ color: 'var(--text-muted)' }}>
                线索「{state.lastRoundSummary.clue}」
              </div>
              <div className="text-base" style={{ color: 'var(--text-primary)' }}>
                靶心揭晓：{state.lastRoundSummary.targetValue}
              </div>
            </div>
            <div
              className="rounded-xl px-3 py-1.5 text-xs"
              style={{
                background: 'color-mix(in srgb, var(--accent-primary) 16%, transparent)',
                color: 'var(--accent-primary)'
              }}
            >
              出题人奖励 +{state.lastRoundSummary.psychicScore} 分
            </div>
          </div>

          <WavelengthDial
            spectrum={state.lastRoundSummary.spectrum}
            targetValue={state.lastRoundSummary.targetValue}
            showTarget={true}
            markers={revealMarkers}
          />

          {/* 本轮猜测得分明细 */}
          <div className="space-y-2">
            {state.lastRoundSummary.guesses.length === 0 ? (
              <div className="text-center text-xs" style={{ color: 'var(--text-muted)' }}>
                本轮无人提交猜测
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {state.lastRoundSummary.guesses.map((g) => {
                  const p = playerMap.get(g.playerId);
                  return (
                    <div
                      key={g.playerId}
                      className="flex items-center justify-between rounded-xl px-3 py-2 text-xs"
                      style={{
                        background: 'var(--bg-elevated)',
                        border: '1px solid var(--border-subtle)'
                      }}
                    >
                      <div className="flex items-center gap-2">
                        <span>{p?.avatar ?? '🎭'}</span>
                        <span style={{ color: 'var(--text-primary)' }}>
                          {p?.name ?? g.playerId}
                        </span>
                        <span style={{ color: 'var(--text-muted)' }}>
                          猜 {g.value}（差 {g.diff}）
                        </span>
                      </div>
                      <span
                        style={{
                          color: g.score > 0 ? 'var(--accent-primary)' : 'var(--text-muted)'
                        }}
                      >
                        +{g.score} 分
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {canControlAdvance ? (
            <button
              type="button"
              onClick={handleNextRound}
              disabled={submitting}
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl px-4 py-3 text-sm transition disabled:opacity-50"
              style={{
                background: 'var(--accent-primary)',
                color: 'var(--bg-base)'
              }}
            >
              <Play className="h-4 w-4" />
              {state.currentRound >= state.totalRounds ? '查看最终排行榜' : '进入下一轮'}
            </button>
          ) : (
            <div className="text-center text-xs" style={{ color: 'var(--text-muted)' }}>
              等待 {psychic?.name ?? '心灵感应者'} 或房主
              {state.currentRound >= state.totalRounds ? '公布最终排名' : '开启下一轮'}
            </div>
          )}
        </div>
      )}

      {/* 阶段 4：最终结算 */}
      {!table && state.stage === 'finished' && state.leaderboard && (
        <div className="cyber-card space-y-4 rounded-2xl p-4 sm:p-5">
          <div className="flex items-center justify-between">
            <div
              className="flex items-center gap-2 text-base"
              style={{ color: 'var(--text-primary)' }}
            >
              <Trophy className="h-5 w-5" style={{ color: 'var(--accent-warn)' }} />
              波长总积分榜
            </div>
            {isAdmin && (
              <button
                type="button"
                onClick={onRestart}
                className="inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs transition"
                style={{
                  background: 'var(--accent-primary)',
                  color: 'var(--bg-base)'
                }}
              >
                <RotateCw className="h-3.5 w-3.5" />
                再来一局
              </button>
            )}
          </div>

          <div className="space-y-2">
            {state.leaderboard.map((item, idx) => {
              const p = playerMap.get(item.playerId);
              const isTop = idx === 0;
              return (
                <div
                  key={item.playerId}
                  className="flex items-center justify-between rounded-xl px-3.5 py-2.5 text-sm"
                  style={{
                    background: isTop
                      ? 'color-mix(in srgb, var(--accent-primary) 14%, var(--bg-elevated))'
                      : 'var(--bg-elevated)',
                    border: isTop
                      ? '1px solid color-mix(in srgb, var(--accent-primary) 45%, transparent)'
                      : '1px solid var(--border-subtle)'
                  }}
                >
                  <div className="flex items-center gap-2.5">
                    <span
                      className="w-5 text-center text-xs"
                      style={{ color: 'var(--text-muted)' }}
                    >
                      #{idx + 1}
                    </span>
                    <span>{p?.avatar ?? '🎭'}</span>
                    <span style={{ color: 'var(--text-primary)' }}>{p?.name ?? item.playerId}</span>
                    {item.bullseyeCount > 0 && (
                      <span
                        className="rounded-md px-1.5 py-0.5 text-xs"
                        style={{
                          background: 'color-mix(in srgb, var(--accent-warn) 16%, transparent)',
                          color: 'var(--accent-warn)'
                        }}
                      >
                        靶心×{item.bullseyeCount}
                      </span>
                    )}
                  </div>
                  <span style={{ color: 'var(--accent-primary)' }}>{item.score} 分</span>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* 历史轮次回顾折叠面板 */}
      {table && state.table && (
        <TableView
          key={JSON.stringify([
            state.matchId,
            state.currentRound,
            state.rerollUsedInRound,
            state.stage,
            selfPlayerId,
            state.myGuess != null,
            state.table.mySkipped,
            state.table.myAuthorGuess,
            state.table.history.at(-1)?.authors.some((a) => a.playerId === selfPlayerId)
          ])}
          state={state}
          table={state.table}
          players={players}
          selfPlayerId={selfPlayerId}
          isAdmin={isAdmin}
          onAction={onAction}
          onRestart={onRestart}
        />
      )}
      {(knowMe || table) && (
        <Relationships
          state={state}
          players={players}
          selfPlayerId={selfPlayerId}
          onAction={onAction}
        />
      )}
      {!table && state.history.length > 0 && (
        <div className="cyber-card rounded-2xl px-4 py-3">
          <button
            type="button"
            onClick={() => setShowHistory((v) => !v)}
            className="flex w-full items-center justify-between text-xs"
            style={{ color: 'var(--text-muted)' }}
          >
            <span>往期光谱回顾（{state.history.length} 轮）</span>
            {showHistory ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
          </button>

          {showHistory && (
            <div className="mt-3 space-y-2">
              {state.history.map((h) => {
                const psy = playerMap.get(h.psychicId);
                return (
                  <div
                    key={h.round}
                    className="rounded-xl px-3 py-2 text-xs"
                    style={{
                      background: 'var(--bg-elevated)',
                      border: '1px solid var(--border-subtle)'
                    }}
                  >
                    <div className="flex items-center justify-between">
                      <span style={{ color: 'var(--text-primary)' }}>
                        第 {h.round} 轮 · {h.spectrum.left} ↔ {h.spectrum.right}
                      </span>
                      <span style={{ color: 'var(--accent-primary)' }}>
                        {knowMe ? '真实刻度' : '靶心'} {h.targetValue}
                      </span>
                    </div>
                    <div className="mt-1" style={{ color: 'var(--text-muted)' }}>
                      {psy?.name ?? '出题人'}
                      {knowMe ? '' : '线索'}：「{knowMe ? h.spectrum.category : h.clue}」 · 最高命中
                      +{h.maxGuessScore} 分
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
