import { useEffect, useState, type FormEvent } from 'react';
import {
  Award,
  Check,
  ChevronDown,
  ChevronUp,
  Clock,
  Cpu,
  Database,
  EyeOff,
  Mic,
  Play,
  RotateCw,
  Skull,
  Sparkles,
  Swords,
  Vote
} from 'lucide-react';
import { motion } from 'motion/react';
import type { RoomPublicSnapshot } from '@xigames/shared';
import type {
  UndercoverClientState,
  UndercoverRevealMode,
  UndercoverRoleDisplay
} from '@xigames/games';
import { SecretCard } from '../components/SecretCard';
import { UserAvatar } from '../components/UserAvatar';

interface UndercoverViewProps {
  state: UndercoverClientState;
  players: RoomPublicSnapshot['players'];
  selfPlayerId: string;
  isAdmin: boolean;
  onAction: (type: string, payload?: unknown) => void;
  onRestart: () => void;
}

function roleLabel(role: UndercoverRoleDisplay): string {
  if (role === 'undercover') return '卧底';
  if (role === 'blank') return '白板';
  if (role === 'lurker') return '潜伏阵营';
  if (role === 'unknown') return '身份隐藏';
  return '平民';
}

function revealModeBadge(mode: UndercoverRevealMode | undefined): string | null {
  if (mode === 'fog') return '迷雾 · 仅公开阵营';
  if (mode === 'blind') return '全盲 · 终局揭晓';
  return null;
}

function wordOriginBadge(origin: UndercoverClientState['wordOrigin']) {
  if (origin === 'ai') {
    return { label: 'AI 实时出词', icon: Sparkles, color: 'var(--accent-gold)' };
  }
  if (origin === 'ai-fallback') {
    return { label: '本地兜底词库', icon: Database, color: 'var(--accent-primary)' };
  }
  return { label: '精选内置词库', icon: Cpu, color: 'var(--accent-primary)' };
}

export function UndercoverView({
  state,
  players,
  selfPlayerId,
  isAdmin,
  onAction,
  onRestart
}: UndercoverViewProps) {
  const [blankGuessInput, setBlankGuessInput] = useState('');
  const [showHistory, setShowHistory] = useState(false);
  const [nowTs, setNowTs] = useState(() => Date.now());

  useEffect(() => {
    if (state.stage !== 'elimination-window' || !state.eliminationWindowEndsAt) return;
    setNowTs(Date.now());
    const id = window.setInterval(() => setNowTs(Date.now()), 250);
    return () => window.clearInterval(id);
  }, [state.stage, state.eliminationWindowEndsAt]);

  const playerMap = new Map(players.map((p) => [p.id, p]));
  const originInfo = wordOriginBadge(state.wordOrigin);
  const OriginIcon = originInfo.icon;
  const modeBadge = revealModeBadge(state.revealMode);
  const currentSpeaker = state.currentSpeakerId ? playerMap.get(state.currentSpeakerId) : undefined;
  const windowRemainingSec = state.eliminationWindowEndsAt
    ? Math.max(0, Math.ceil((state.eliminationWindowEndsAt - nowTs) / 1000))
    : 0;

  const isPkRound = Boolean(state.pkCandidates && state.pkCandidates.length >= 2);
  const candidatePool = isPkRound ? state.pkCandidates! : state.alivePlayerIds;

  const eligibleVoterCount = state.alivePlayerIds.filter((vid) =>
    candidatePool.some((cid) => cid !== vid)
  ).length;

  const handleBlankSubmit = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = blankGuessInput.trim();
    if (!trimmed) return;
    onAction('submit-blank-guess', { guess: trimmed });
    setBlankGuessInput('');
  };

  return (
    <div className="space-y-4 short-landscape:space-y-3">
      {/* 顶部状态栏 */}
      <div className="cyber-card flex flex-wrap items-center justify-between gap-2 rounded-2xl px-4 py-3 short-landscape:py-2 text-sm">
        <div className="flex flex-wrap items-center gap-2">
          <span
            className="rounded-lg px-2 py-0.5 text-xs"
            style={{
              background: 'color-mix(in srgb, var(--accent-primary) 16%, transparent)',
              color: 'var(--accent-primary)'
            }}
          >
            第 {state.round} 轮
          </span>
          <span>分类：{state.category}</span>
          {modeBadge && (
            <span
              className="inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs"
              style={{ borderColor: 'var(--border-subtle)', color: 'var(--accent-gold)' }}
            >
              <EyeOff className="h-3 w-3" />
              <span>{modeBadge}</span>
            </span>
          )}
        </div>
        <div
          className="inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs"
          style={{ borderColor: 'var(--border-subtle)', color: originInfo.color }}
        >
          <OriginIcon className="h-3 w-3" />
          <span>{originInfo.label}</span>
        </div>
      </div>

      {/* 非结束态：横屏矮视口及大屏下防窥词卡与当前阶段操作并排 */}
      {state.stage !== 'finished' && (
        <div className="grid grid-cols-1 gap-4 short-landscape:grid-cols-[minmax(200px,0.85fr)_minmax(0,1.35fr)] short-landscape:gap-3 short-landscape:items-start xl:grid-cols-[minmax(260px,0.85fr)_minmax(0,1.35fr)] xl:items-start">
          <div className="space-y-3">
            {!state.isSelfAlive && (
              <div
                className="flex items-center justify-between rounded-2xl border px-4 py-2.5 text-sm"
                style={{
                  borderColor: 'var(--accent-danger)',
                  background: 'color-mix(in srgb, var(--accent-danger) 10%, transparent)',
                  color: 'var(--accent-danger)'
                }}
              >
                <span className="inline-flex items-center gap-1.5">
                  <Skull className="h-4 w-4 shrink-0" />
                  你已被投出局（请保持沉默观战，不要剧透底牌）
                </span>
              </div>
            )}

            <SecretCard
              title={state.isSelfAlive ? '你的机密词卡' : '你的底牌词（已出局）'}
              secretText={state.myWord}
            />

            {!state.isSelfAlive && state.canSubmitEliminatedGuess && (
              <div className="cyber-card rounded-2xl p-3.5 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm" style={{ color: 'var(--accent-gold)' }}>
                    观战私密竞猜 · 第 {state.eliminatedGuessTargetRound} 轮
                  </span>
                  <span className="text-xs" style={{ color: 'var(--text-muted)' }}>
                    仅终局揭晓
                  </span>
                </div>
                <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                  在下一次正式投票前可随时修改，单列趣味分不影响胜负
                </p>

                <div className="space-y-1.5">
                  <div className="text-xs" style={{ color: 'var(--text-muted)' }}>
                    猜剩余潜伏者（卧底/白板）
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {state.alivePlayerIds.map((pid) => {
                      const p = playerMap.get(pid);
                      const picked = state.myEliminatedPrediction?.remainingUndercoverId === pid;
                      return (
                        <button
                          key={`uc-${pid}`}
                          type="button"
                          aria-pressed={picked}
                          onClick={() =>
                            onAction('submit-eliminated-prediction', {
                              remainingUndercoverId: picked ? null : pid
                            })
                          }
                          className="min-h-10 max-w-full truncate rounded-xl border px-2.5 py-1 text-xs transition"
                          style={{
                            borderColor: picked
                              ? 'var(--accent-secondary)'
                              : 'var(--border-subtle)',
                            background: picked
                              ? 'color-mix(in srgb, var(--accent-secondary) 16%, var(--bg-elevated))'
                              : 'var(--bg-elevated)'
                          }}
                        >
                          <UserAvatar
                            avatar={p?.avatar ?? '🎭'}
                            userId={p?.userId}
                            alt={p?.name ?? '玩家'}
                            inline
                            className="mr-1 h-4 w-4 rounded-full text-xs"
                          />
                          {p?.name}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <div className="text-xs" style={{ color: 'var(--text-muted)' }}>
                    猜下位出局者
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {state.alivePlayerIds.map((pid) => {
                      const p = playerMap.get(pid);
                      const picked = state.myEliminatedPrediction?.nextEliminatedId === pid;
                      return (
                        <button
                          key={`next-${pid}`}
                          type="button"
                          aria-pressed={picked}
                          onClick={() =>
                            onAction('submit-eliminated-prediction', {
                              nextEliminatedId: picked ? null : pid
                            })
                          }
                          className="min-h-10 max-w-full truncate rounded-xl border px-2.5 py-1 text-xs transition"
                          style={{
                            borderColor: picked ? 'var(--accent-primary)' : 'var(--border-subtle)',
                            background: picked
                              ? 'color-mix(in srgb, var(--accent-primary) 16%, var(--bg-elevated))'
                              : 'var(--bg-elevated)'
                          }}
                        >
                          <UserAvatar
                            avatar={p?.avatar ?? '🎭'}
                            userId={p?.userId}
                            alt={p?.name ?? '玩家'}
                            inline
                            className="mr-1 h-4 w-4 rounded-full text-xs"
                          />
                          {p?.name}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <div className="text-xs" style={{ color: 'var(--text-muted)' }}>
                    猜最终赢家阵营
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    {(
                      [
                        { id: 'civilian', label: '平民阵营' },
                        { id: 'lurker', label: '潜伏阵营' }
                      ] as const
                    ).map((opt) => {
                      const picked = state.myEliminatedPrediction?.winnerFaction === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() =>
                            onAction('submit-eliminated-prediction', {
                              winnerFaction: picked ? null : opt.id
                            })
                          }
                          className="min-h-10 rounded-xl border px-3 py-1.5 text-xs transition"
                          style={{
                            borderColor: picked ? 'var(--accent-gold)' : 'var(--border-subtle)',
                            background: picked
                              ? 'color-mix(in srgb, var(--accent-gold) 16%, var(--bg-elevated))'
                              : 'var(--bg-elevated)'
                          }}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}
          </div>

          <div className="min-w-0 space-y-4">
            {/* 阶段 1：轮流发言 */}
            {state.stage === 'speaking' && (
              <div className="cyber-card-glow rounded-3xl p-4 xs:p-5 short-landscape:rounded-2xl short-landscape:p-3.5 space-y-4 short-landscape:space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Mic className="h-4 w-4" style={{ color: 'var(--accent-primary)' }} />
                    <span className="text-base">轮流描述阶段</span>
                  </div>
                  <span className="text-xs" style={{ color: 'var(--text-muted)' }}>
                    剩余 {state.alivePlayerIds.length} 人存活
                  </span>
                </div>

                <div
                  className="rounded-2xl border p-3.5"
                  style={{ borderColor: 'var(--border-glow)', background: 'var(--bg-elevated)' }}
                >
                  <div className="text-xs" style={{ color: 'var(--text-muted)' }}>
                    当前请这位玩家用一句话描述自己的词（不能包含词里的字）
                  </div>
                  <div className="mt-1.5 flex items-center gap-2 text-lg">
                    {currentSpeaker ? (
                      <UserAvatar
                        avatar={currentSpeaker.avatar}
                        userId={currentSpeaker.userId}
                        alt={currentSpeaker.name}
                        inline
                        className="h-7 w-7 rounded-lg text-base"
                      />
                    ) : (
                      <Mic className="h-4 w-4 shrink-0" style={{ color: 'var(--accent-gold)' }} />
                    )}
                    <span className="min-w-0 break-all" style={{ color: 'var(--accent-gold)' }}>
                      {currentSpeaker?.name ?? '待指定'}
                    </span>
                  </div>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {state.speakerOrder.map((pid) => {
                    const p = playerMap.get(pid);
                    const isCurrent = pid === state.currentSpeakerId;
                    return (
                      <span
                        key={pid}
                        className="inline-flex max-w-full items-center gap-1 rounded-full border px-2.5 py-1 text-xs"
                        style={{
                          borderColor: isCurrent ? 'var(--accent-primary)' : 'var(--border-subtle)',
                          background: isCurrent
                            ? 'color-mix(in srgb, var(--accent-primary) 16%, transparent)'
                            : 'var(--bg-elevated)',
                          color: isCurrent ? 'var(--accent-primary)' : 'var(--text-muted)'
                        }}
                      >
                        <UserAvatar
                          avatar={p?.avatar ?? '🎭'}
                          userId={p?.userId}
                          alt={p?.name ?? '玩家'}
                          inline
                          className="h-4 w-4 rounded-full text-xs"
                        />
                        <span className="truncate">{p?.name}</span>
                      </span>
                    );
                  })}
                </div>

                {state.currentChallenge && (
                  <div
                    className="rounded-xl border p-3 text-sm"
                    style={{ borderColor: 'var(--accent-gold)', color: 'var(--accent-gold)' }}
                  >
                    本轮发言挑战 · {state.currentChallenge}
                    <p className="text-xs">全桌同一规则，是否符合由现场判断</p>
                    {isAdmin && (
                      <button
                        type="button"
                        className="min-h-11 underline"
                        onClick={() => onAction('change-speaking-challenge')}
                      >
                        换一张
                      </button>
                    )}
                  </div>
                )}
                {isAdmin && state.currentChallenge !== undefined && (
                  <button
                    type="button"
                    className="min-h-11 text-sm underline"
                    onClick={() =>
                      onAction('set-speaking-challenge', { enabled: !state.currentChallenge })
                    }
                  >
                    {state.currentChallenge ? '关闭发言挑战卡' : '开启发言挑战卡'}
                  </button>
                )}
                {state.canDelaySpeaker && state.currentSpeakerId === selfPlayerId && (
                  <button
                    type="button"
                    onClick={() => onAction('delay-speaker', { speakerTurn: state.speakerTurn })}
                    className="min-h-11 w-full rounded-xl border py-2 text-sm disabled:opacity-45"
                    style={{
                      borderColor: 'var(--border-subtle)',
                      background: 'var(--bg-elevated)'
                    }}
                  >
                    延后到队尾 · 首轮仅一次
                  </button>
                )}

                {isAdmin ? (
                  <div className="grid grid-cols-1 xs:grid-cols-2 gap-2.5 pt-1">
                    <button
                      type="button"
                      disabled={state.currentSpeakerId === state.speakerOrder.at(-1)}
                      onClick={() => onAction('next-speaker', { speakerTurn: state.speakerTurn })}
                      className="min-h-11 short-landscape:min-h-10 rounded-xl border py-2.5 text-sm transition active:scale-98"
                      style={{
                        borderColor: 'var(--border-subtle)',
                        background: 'var(--bg-elevated)'
                      }}
                    >
                      {state.currentSpeakerId === state.speakerOrder.at(-1)
                        ? '已是最后一位'
                        : '下一位发言'}
                    </button>
                    <button
                      type="button"
                      onClick={() => onAction('start-voting')}
                      className="flex min-h-11 short-landscape:min-h-10 items-center justify-center gap-1.5 rounded-xl py-2.5 text-sm transition active:scale-98"
                      style={{ background: 'var(--accent-primary)', color: 'var(--text-inverse)' }}
                    >
                      <Vote className="h-3.5 w-3.5" />
                      <span>发言完毕 · 发起投票</span>
                    </button>
                  </div>
                ) : (
                  <div className="text-center text-sm" style={{ color: 'var(--text-muted)' }}>
                    全部玩家描述完毕后，由房主开启同步投票
                  </div>
                )}
              </div>
            )}

            {/* 阶段 2：同步投票 / PK 投票 */}
            {state.stage === 'voting' && (
              <div className="cyber-card-glow rounded-3xl p-4 xs:p-5 short-landscape:rounded-2xl short-landscape:p-3.5 space-y-4 short-landscape:space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    {isPkRound ? (
                      <Swords className="h-4 w-4" style={{ color: 'var(--accent-secondary)' }} />
                    ) : (
                      <Vote className="h-4 w-4" style={{ color: 'var(--accent-primary)' }} />
                    )}
                    <span className="text-base">
                      {isPkRound ? '平票 PK 投票' : `第 ${state.round} 轮投票指认`}
                    </span>
                  </div>
                  <span className="font-mono text-xs" style={{ color: 'var(--accent-gold)' }}>
                    已投 {state.votedPlayerIds.length}/{eligibleVoterCount}
                  </span>
                </div>

                <div className="grid grid-cols-2 xs:grid-cols-3 short-landscape:grid-cols-2 lg:grid-cols-4 gap-2.5">
                  {candidatePool.map((cid) => {
                    const candidate = playerMap.get(cid);
                    const isSelf = cid === selfPlayerId;
                    const isPicked = state.myVoteTargetId === cid;
                    const disabled = !state.isSelfAlive || isSelf;

                    return (
                      <button
                        key={cid}
                        type="button"
                        disabled={disabled}
                        onClick={() => onAction('submit-vote', { targetPlayerId: cid })}
                        className="relative flex min-h-24 short-landscape:min-h-20 flex-col items-center justify-center rounded-2xl border p-3 transition active:scale-96 disabled:opacity-45"
                        style={{
                          borderColor: isPicked
                            ? 'var(--accent-secondary)'
                            : 'var(--border-subtle)',
                          background: isPicked
                            ? 'color-mix(in srgb, var(--accent-secondary) 16%, var(--bg-elevated))'
                            : 'var(--bg-elevated)'
                        }}
                      >
                        {isPicked && (
                          <span
                            className="absolute right-2 top-2 rounded-full p-0.5"
                            style={{
                              background: 'var(--accent-secondary)',
                              color: 'var(--text-on-danger)'
                            }}
                          >
                            <Check className="h-3 w-3" />
                          </span>
                        )}
                        <UserAvatar
                          avatar={candidate?.avatar ?? '🎭'}
                          userId={candidate?.userId}
                          alt={candidate?.name ?? '玩家'}
                          className="h-10 w-10 rounded-xl text-xl"
                        />
                        <span className="mt-1 truncate text-sm">{candidate?.name}</span>
                        <span className="mt-0.5 text-xs" style={{ color: 'var(--text-muted)' }}>
                          {!state.isSelfAlive
                            ? '仅观战'
                            : isSelf
                              ? '不能投自己'
                              : isPicked
                                ? '已投此人'
                                : '点击投票'}
                        </span>
                      </button>
                    );
                  })}
                </div>

                {isAdmin && (
                  <button
                    type="button"
                    onClick={() => onAction('finalize-voting')}
                    className="min-h-11 short-landscape:min-h-10 w-full rounded-xl border py-2.5 text-sm transition active:scale-98"
                    style={{
                      borderColor: 'var(--border-subtle)',
                      background: 'var(--bg-elevated)'
                    }}
                  >
                    立即结算当前票数（跳过未投票/掉线玩家）
                  </button>
                )}
              </div>
            )}

            {/* 阶段 3a：隐藏模式统一出局结算窗口 */}
            {state.stage === 'elimination-window' && state.lastRoundResult && (
              <motion.div
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                className="cyber-card-glow rounded-3xl p-4 xs:p-5 short-landscape:rounded-2xl short-landscape:p-3.5 space-y-4 short-landscape:space-y-3"
              >
                <RoundSummaryBlock result={state.lastRoundResult} playerMap={playerMap} />

                <div
                  className="flex items-center justify-between rounded-2xl border px-4 py-3 text-sm"
                  style={{ borderColor: 'var(--border-subtle)', background: 'var(--bg-elevated)' }}
                >
                  <span
                    className="inline-flex items-center gap-2"
                    style={{ color: 'var(--text-muted)' }}
                  >
                    <Clock className="h-4 w-4" style={{ color: 'var(--accent-gold)' }} />
                    <span>正在统一确认本轮出局结果，到期后自动推进</span>
                  </span>
                  <span className="font-mono text-sm" style={{ color: 'var(--accent-gold)' }}>
                    {windowRemainingSec}s
                  </span>
                </div>

                {state.isSelfBlankGuessing && (
                  <form onSubmit={handleBlankSubmit} className="space-y-3 pt-1">
                    <div className="text-xs" style={{ color: 'var(--accent-gold)' }}>
                      仅你可见 · 可在倒计时结束前私下猜一次平民词，猜中直接翻盘
                    </div>
                    <input
                      type="text"
                      required
                      maxLength={32}
                      value={blankGuessInput}
                      onChange={(e) => setBlankGuessInput(e.target.value)}
                      placeholder="输入你猜的平民词（例如：火锅）"
                      className="cyber-input min-h-11 short-landscape:min-h-10 w-full rounded-xl px-4 py-3 text-sm"
                    />
                    <button
                      type="submit"
                      className="min-h-11 short-landscape:min-h-10 w-full rounded-xl py-3 text-sm transition active:scale-98"
                      style={{ background: 'var(--accent-gold)', color: 'var(--text-on-gold)' }}
                    >
                      私下提交反猜
                    </button>
                  </form>
                )}

                {state.myBlankGuessSubmitted && (
                  <div
                    className="rounded-xl border px-3.5 py-2.5 text-xs"
                    style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-muted)' }}
                  >
                    已提交反猜（未命中），等待本轮统一结算完成
                  </div>
                )}
              </motion.div>
            )}

            {/* 阶段 3：单轮投票结算结果 */}
            {state.stage === 'vote-result' && state.lastRoundResult && (
              <motion.div
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                className="cyber-card-glow rounded-3xl p-4 xs:p-5 short-landscape:rounded-2xl short-landscape:p-3.5 space-y-4 short-landscape:space-y-3"
              >
                <RoundSummaryBlock result={state.lastRoundResult} playerMap={playerMap} />

                {isAdmin ? (
                  state.pkCandidates && state.pkCandidates.length >= 2 ? (
                    <button
                      type="button"
                      onClick={() => onAction('start-pk-voting')}
                      className="flex min-h-11 short-landscape:min-h-10 w-full items-center justify-center gap-2 rounded-2xl py-3 text-sm transition active:scale-98"
                      style={{
                        background: 'var(--accent-secondary)',
                        color: 'var(--text-on-danger)'
                      }}
                    >
                      <Swords className="h-4 w-4" />
                      <span>开启平票 PK 投票</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => onAction('next-round')}
                      className="flex min-h-11 short-landscape:min-h-10 w-full items-center justify-center gap-2 rounded-2xl py-3 text-sm transition active:scale-98"
                      style={{ background: 'var(--accent-primary)', color: 'var(--text-inverse)' }}
                    >
                      <Play className="h-4 w-4" />
                      <span>进入第 {state.round + 1} 轮发言</span>
                    </button>
                  )
                ) : (
                  <div className="text-center text-sm" style={{ color: 'var(--text-muted)' }}>
                    等待房主进入下一环节...
                  </div>
                )}
              </motion.div>
            )}

            {/* 阶段 4：白板猜词翻盘 */}
            {state.stage === 'blank-guess' && (
              <div className="cyber-card-glow rounded-3xl p-4 xs:p-5 short-landscape:rounded-2xl short-landscape:p-3.5 space-y-4 short-landscape:space-y-3">
                <div className="text-center">
                  <div
                    className="text-xs uppercase tracking-widest"
                    style={{ color: 'var(--accent-gold)' }}
                  >
                    白板绝地翻盘机会
                  </div>
                  <h3 className="mt-1 text-lg">
                    {playerMap.get(state.pendingBlankPlayerId ?? '')?.name ?? '白板'} 被投出！
                  </h3>
                  <p className="mt-1 text-sm" style={{ color: 'var(--text-muted)' }}>
                    若能准确说出平民词，白板将直接逆转获胜！
                  </p>
                </div>

                {state.isSelfBlankGuessing ? (
                  <form onSubmit={handleBlankSubmit} className="space-y-3">
                    <input
                      type="text"
                      required
                      maxLength={32}
                      value={blankGuessInput}
                      onChange={(e) => setBlankGuessInput(e.target.value)}
                      placeholder="输入你猜的平民词（例如：火锅）"
                      className="cyber-input min-h-11 short-landscape:min-h-10 w-full rounded-xl px-4 py-3 text-sm"
                    />
                    <button
                      type="submit"
                      className="min-h-11 short-landscape:min-h-10 w-full rounded-xl py-3 text-sm transition active:scale-98"
                      style={{ background: 'var(--accent-gold)', color: 'var(--text-on-gold)' }}
                    >
                      提交猜词冲击翻盘！
                    </button>
                  </form>
                ) : (
                  <div
                    className="rounded-2xl border border-dashed p-4 text-center text-sm"
                    style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-muted)' }}
                  >
                    正在等待白板玩家输入猜测的平民词...
                  </div>
                )}

                {isAdmin && (
                  <button
                    type="button"
                    onClick={() => onAction('skip-blank-guess')}
                    className="min-h-11 short-landscape:min-h-10 w-full rounded-xl border py-2 text-xs transition active:scale-98"
                    style={{
                      borderColor: 'var(--border-subtle)',
                      background: 'var(--bg-elevated)'
                    }}
                  >
                    跳过猜词环节
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* 阶段 5：游戏结束与复盘 */}
      {state.stage === 'finished' && state.revealedSummary && (
        <motion.div
          initial={{ opacity: 0, scale: 0.97 }}
          animate={{ opacity: 1, scale: 1 }}
          className="cyber-card-glow gilded-corner-frame rounded-3xl p-4 xs:p-5 sm:p-6 space-y-4"
        >
          <div className="tavern-wood-dock rounded-2xl px-4 py-4 text-center space-y-1.5">
            <Award className="mx-auto h-9 w-9" style={{ color: '#fbbf24' }} />
            <div className="text-xs uppercase tracking-widest" style={{ color: '#fbbf24' }}>
              本局游戏结束
            </div>
            <h2 className="text-xl" style={{ color: 'var(--text-on-wood)' }}>
              {state.revealedSummary.winReason}
            </h2>
          </div>

          <div className="grid grid-cols-1 xs:grid-cols-2 gap-3">
            <div
              className="rounded-2xl border p-3.5 text-center"
              style={{ borderColor: 'var(--border-subtle)', background: 'var(--bg-elevated)' }}
            >
              <div className="text-xs" style={{ color: 'var(--text-muted)' }}>
                平民词
              </div>
              <div className="mt-1 text-lg" style={{ color: 'var(--accent-primary)' }}>
                {state.revealedSummary.civilianWord}
              </div>
            </div>
            <div
              className="rounded-2xl border p-3.5 text-center"
              style={{ borderColor: 'var(--border-subtle)', background: 'var(--bg-elevated)' }}
            >
              <div className="text-xs" style={{ color: 'var(--text-muted)' }}>
                卧底词
              </div>
              <div className="mt-1 text-lg" style={{ color: 'var(--accent-secondary)' }}>
                {state.revealedSummary.undercoverWord}
              </div>
            </div>
          </div>

          <div className="space-y-2">
            <div className="text-xs" style={{ color: 'var(--text-muted)' }}>
              全员身份揭晓
            </div>
            <div className="grid grid-cols-1 xs:grid-cols-2 lg:grid-cols-3 gap-2">
              {players.map((p) => {
                const info = state.revealedSummary?.rolesByPlayer[p.id];
                const role = info?.role ?? 'civilian';
                return (
                  <div
                    key={p.id}
                    className="flex items-center justify-between rounded-xl border px-3 py-2 text-sm"
                    style={{
                      borderColor: 'var(--border-subtle)',
                      background: 'var(--bg-elevated)'
                    }}
                  >
                    <span className="inline-flex min-w-0 items-center gap-1.5 truncate">
                      <UserAvatar
                        avatar={p.avatar}
                        userId={p.userId}
                        alt={p.name}
                        inline
                        className="h-5 w-5 rounded-full text-xs"
                      />
                      <span className="truncate">{p.name}</span>
                    </span>
                    <span
                      className="shrink-0"
                      style={{
                        color:
                          role === 'undercover'
                            ? 'var(--accent-secondary)'
                            : role === 'blank'
                              ? 'var(--accent-gold)'
                              : 'var(--accent-success)'
                      }}
                    >
                      {roleLabel(role)}
                      {info?.word ? `(${info.word})` : ''}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          {state.revealedSummary.eliminatedGuessScores &&
            state.revealedSummary.eliminatedGuessScores.length > 0 && (
              <div
                className="space-y-2 border-t pt-3"
                style={{ borderColor: 'var(--border-subtle)' }}
              >
                <div
                  className="flex items-center justify-between text-xs"
                  style={{ color: 'var(--text-muted)' }}
                >
                  <span>出局观战竞猜 · 趣味榜</span>
                  <span>不影响正式胜负</span>
                </div>
                <div className="space-y-2">
                  {state.revealedSummary.eliminatedGuessScores.map((item) => {
                    const p = playerMap.get(item.playerId);
                    return (
                      <div
                        key={item.playerId}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3 py-2 text-sm"
                        style={{
                          borderColor: 'var(--border-subtle)',
                          background: 'var(--bg-elevated)'
                        }}
                      >
                        <span className="inline-flex min-w-0 items-center gap-1.5 truncate">
                          <UserAvatar
                            avatar={p?.avatar ?? '🎭'}
                            userId={p?.userId}
                            alt={p?.name ?? item.playerId}
                            inline
                            className="h-5 w-5 rounded-full text-xs"
                          />
                          <span className="truncate">{p?.name ?? item.playerId}</span>
                        </span>
                        <div className="flex flex-wrap items-center gap-2 text-xs">
                          {item.hits.remainingUndercover && (
                            <span style={{ color: 'var(--accent-secondary)' }}>猜中潜伏者</span>
                          )}
                          {item.hits.nextEliminatedCount > 0 && (
                            <span style={{ color: 'var(--accent-primary)' }}>
                              猜中出局 ×{item.hits.nextEliminatedCount}
                            </span>
                          )}
                          {item.hits.winnerFaction && (
                            <span style={{ color: 'var(--accent-success)' }}>猜中赢家</span>
                          )}
                          <span style={{ color: 'var(--accent-gold)' }}>{item.totalScore} 分</span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

          {state.history.length > 0 && (
            <div className="border-t pt-3" style={{ borderColor: 'var(--border-subtle)' }}>
              <button
                type="button"
                onClick={() => setShowHistory((v) => !v)}
                className="flex min-h-10 w-full items-center justify-between text-sm"
                style={{ color: 'var(--text-muted)' }}
              >
                <span>查看每轮投票记录 ({state.history.length} 轮)</span>
                {showHistory ? (
                  <ChevronUp className="h-4 w-4" />
                ) : (
                  <ChevronDown className="h-4 w-4" />
                )}
              </button>
              {showHistory && (
                <div className="mt-3 space-y-2.5">
                  {state.history.map((item, idx) => (
                    <div
                      key={idx}
                      className="rounded-xl border p-3"
                      style={{
                        borderColor: 'var(--border-subtle)',
                        background: 'var(--bg-elevated)'
                      }}
                    >
                      <RoundSummaryBlock result={item} playerMap={playerMap} compact />
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {isAdmin && (
            <button
              type="button"
              onClick={onRestart}
              className="btn-tavern btn-tavern-primary shimmer-surface min-h-12 short-landscape:min-h-11 w-full rounded-2xl py-3 text-sm"
            >
              <RotateCw className="h-4 w-4" />
              <span>再来一局（自动换新词）</span>
            </button>
          )}
        </motion.div>
      )}
    </div>
  );
}

function RoundSummaryBlock({
  result,
  playerMap
}: {
  result: NonNullable<UndercoverClientState['lastRoundResult']>;
  playerMap: Map<string, RoomPublicSnapshot['players'][number]>;
  compact?: boolean;
}) {
  const eliminated = result.eliminatedPlayerId
    ? playerMap.get(result.eliminatedPlayerId)
    : undefined;
  const displayRole = result.eliminatedDisplay ?? result.eliminatedRole;

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-1.5">
        <span className="text-sm">
          第 {result.round} 轮{result.isPk ? ' · PK 投票' : ''}结果
        </span>
        {result.eliminatedPlayerId && displayRole ? (
          <span
            className="inline-flex items-center gap-1 text-sm"
            style={{ color: 'var(--accent-secondary)' }}
          >
            {eliminated && (
              <UserAvatar
                avatar={eliminated.avatar}
                userId={eliminated.userId}
                alt={eliminated.name}
                inline
                className="h-5 w-5 rounded-full text-xs"
              />
            )}
            <span>
              {eliminated?.name} 出局（{roleLabel(displayRole)}）
            </span>
          </span>
        ) : result.eliminatedPlayerId ? (
          <span
            className="inline-flex items-center gap-1 text-sm"
            style={{ color: 'var(--accent-secondary)' }}
          >
            {eliminated && (
              <UserAvatar
                avatar={eliminated.avatar}
                userId={eliminated.userId}
                alt={eliminated.name}
                inline
                className="h-5 w-5 rounded-full text-xs"
              />
            )}
            <span>{eliminated?.name} 出局</span>
          </span>
        ) : result.tiedPlayerIds.length >= 2 ? (
          <span className="text-sm" style={{ color: 'var(--accent-gold)' }}>
            {result.tiedPlayerIds.map((id) => playerMap.get(id)?.name ?? id).join(' / ')} 平票
          </span>
        ) : (
          <span className="text-sm" style={{ color: 'var(--text-muted)' }}>
            无人出局
          </span>
        )}
      </div>

      <div className="flex flex-wrap gap-1.5">
        {Object.entries(result.tallies).map(([pid, count]) => {
          const p = playerMap.get(pid);
          return (
            <span
              key={pid}
              className="inline-flex items-center gap-1 rounded-lg border px-2 py-0.5 text-xs"
              style={{ borderColor: 'var(--border-subtle)' }}
            >
              {p && (
                <UserAvatar
                  avatar={p.avatar}
                  userId={p.userId}
                  alt={p.name}
                  inline
                  className="h-4 w-4 rounded-full text-xs"
                />
              )}
              <span>
                {p?.name}：{count} 票
              </span>
            </span>
          );
        })}
      </div>

      {Object.keys(result.votes).length > 0 && (
        <div className="text-xs leading-relaxed" style={{ color: 'var(--text-muted)' }}>
          {Object.entries(result.votes)
            .map(([vid, tid]) => {
              const vName = playerMap.get(vid)?.name ?? vid;
              const tName = playerMap.get(tid)?.name ?? tid;
              return `${vName} → ${tName}`;
            })
            .join(' · ')}
        </div>
      )}

      {result.blankGuess && (
        <div className="text-sm" style={{ color: 'var(--accent-gold)' }}>
          白板猜词「{result.blankGuess.guess}」—{' '}
          {result.blankGuess.correct ? '命中平民词！' : '未猜中'}
        </div>
      )}
    </div>
  );
}
