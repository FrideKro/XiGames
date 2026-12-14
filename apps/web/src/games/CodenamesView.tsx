import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Crown,
  Diamond,
  Eye,
  EyeOff,
  History,
  Minus,
  RotateCcw,
  Send,
  Shield,
  Shuffle,
  Skull,
  Sparkles,
  Tag,
  Timer,
  Users
} from 'lucide-react';
import { motion } from 'motion/react';
import type {
  CodenamesCardClient,
  CodenamesCardRole,
  CodenamesClientState,
  CodenamesTeam
} from '@xigames/games';
import type { PlayerPublic } from '@xigames/shared';

export interface CodenamesActionOutcome {
  ok: boolean;
  error?: string;
  code?: string;
}

interface CodenamesViewProps {
  state: CodenamesClientState;
  players: PlayerPublic[];
  selfPlayerId: string;
  isAdmin: boolean;
  onAction: (type: string, payload?: unknown) => Promise<CodenamesActionOutcome>;
  onRestart: () => void;
}

function getTeamName(team: CodenamesTeam): string {
  return team === 'red' ? '红队' : '蓝队';
}

function getRoleLabel(role: CodenamesCardRole): string {
  if (role === 'red') return '红队词';
  if (role === 'blue') return '蓝队词';
  if (role === 'assassin') return '杀手词';
  return '中立词';
}

function getRolePalette(role: CodenamesCardRole | null): {
  bg: string;
  border: string;
  text: string;
} {
  if (role === 'red') {
    return {
      bg: 'var(--cn-red-bg)',
      border: 'var(--cn-red-border)',
      text: 'var(--cn-red-text)'
    };
  }
  if (role === 'blue') {
    return {
      bg: 'var(--cn-blue-bg)',
      border: 'var(--cn-blue-border)',
      text: 'var(--cn-blue-text)'
    };
  }
  if (role === 'assassin') {
    return {
      bg: 'var(--cn-assassin-bg)',
      border: 'var(--cn-assassin-border)',
      text: 'var(--cn-assassin-text)'
    };
  }
  if (role === 'neutral') {
    return {
      bg: 'var(--cn-neutral-bg)',
      border: 'var(--cn-neutral-border)',
      text: 'var(--cn-neutral-text)'
    };
  }
  return {
    bg: 'var(--bg-elevated)',
    border: 'var(--border-subtle)',
    text: 'var(--text-primary)'
  };
}

function renderRoleBadgeIcon(role: CodenamesCardRole | null) {
  if (role === 'red') return <Diamond className="h-3 w-3 shrink-0" />;
  if (role === 'blue') return <Shield className="h-3 w-3 shrink-0" />;
  if (role === 'assassin') return <Skull className="h-3 w-3 shrink-0" />;
  if (role === 'neutral') return <Minus className="h-3 w-3 shrink-0" />;
  return null;
}

export function CodenamesView({
  state,
  players,
  selfPlayerId,
  isAdmin,
  onAction,
  onRestart
}: CodenamesViewProps) {
  const [selectedCardIndex, setSelectedCardIndex] = useState<number | null>(null);
  const [hideKeyMask, setHideKeyMask] = useState(false);
  const [clueWord, setClueWord] = useState('');
  const [clueCount, setClueCount] = useState<number>(2);
  const [clueUnlimited, setClueUnlimited] = useState(false);
  const [submittingClue, setSubmittingClue] = useState(false);
  const [skippingTurn, setSkippingTurn] = useState(false);
  const [rejectedClue, setRejectedClue] = useState<{
    word: string;
    count: number;
    unlimited: boolean;
    reason: string;
  } | null>(null);
  const [showHistory, setShowHistory] = useState(true);
  const [nowTs, setNowTs] = useState(() => Date.now());
  const [flashCardIndex, setFlashCardIndex] = useState<number | null>(null);
  const lastSeenSeqRef = useRef<number>(state.lastReveal?.seq ?? 0);
  const clueInputRef = useRef<HTMLInputElement | null>(null);

  const playerMap = useMemo(() => new Map(players.map((p) => [p.id, p])), [players]);

  const redMembers = useMemo(
    () => players.filter((p) => state.teams[p.id] === 'red'),
    [players, state.teams]
  );
  const blueMembers = useMemo(
    () => players.filter((p) => state.teams[p.id] === 'blue'),
    [players, state.teams]
  );

  const isCurrentSpymaster =
    state.stage !== 'setup' &&
    state.stage !== 'ended' &&
    state.spymasters[state.currentTeam] === selfPlayerId;
  const isCurrentOperative =
    state.stage === 'guess' && state.selfTeam === state.currentTeam && !isCurrentSpymaster;

  useEffect(() => {
    if (!state.turnEndsAt || (state.stage !== 'clue' && state.stage !== 'guess')) {
      return;
    }
    setNowTs(Date.now());
    const timer = window.setInterval(() => {
      setNowTs(Date.now());
    }, 500);
    return () => window.clearInterval(timer);
  }, [state.turnEndsAt, state.stage]);

  useEffect(() => {
    setSelectedCardIndex(null);
    setRejectedClue(null);
    setClueWord('');
    if (state.stage === 'ended') {
      setHideKeyMask(false);
      setClueCount(2);
      setClueUnlimited(false);
      setFlashCardIndex(null);
    }
  }, [state.stage, state.currentTeam, state.turnNumber]);

  useEffect(() => {
    const seq = state.lastReveal?.seq ?? 0;
    if (seq > lastSeenSeqRef.current && state.lastReveal) {
      lastSeenSeqRef.current = seq;
      setFlashCardIndex(state.lastReveal.cardIndex);
      const timer = window.setTimeout(() => {
        setFlashCardIndex(null);
      }, 1500);
      return () => window.clearTimeout(timer);
    }
    lastSeenSeqRef.current = seq;
    return undefined;
  }, [state.lastReveal]);

  const remainingSec =
    state.turnEndsAt && (state.stage === 'clue' || state.stage === 'guess')
      ? Math.max(0, Math.ceil((state.turnEndsAt - nowTs) / 1000))
      : null;

  const selectedCard: CodenamesCardClient | null =
    selectedCardIndex !== null ? (state.cards[selectedCardIndex] ?? null) : null;

  const canLockTeams =
    redMembers.length >= 2 &&
    blueMembers.length >= 2 &&
    Boolean(state.spymasters.red) &&
    Boolean(state.spymasters.blue) &&
    state.teams[state.spymasters.red] === 'red' &&
    state.teams[state.spymasters.blue] === 'blue';

  const handleSubmitClue = async (force = false) => {
    const targetWord = force && rejectedClue ? rejectedClue.word : clueWord.trim();
    const targetCount = force && rejectedClue ? rejectedClue.count : clueCount;
    const targetUnlimited = force && rejectedClue ? rejectedClue.unlimited : clueUnlimited;

    if (!targetWord || submittingClue || skippingTurn) return;
    setSubmittingClue(true);
    try {
      const res = await onAction('submit-clue', {
        word: targetWord,
        count: targetUnlimited ? 0 : targetCount,
        unlimited: targetUnlimited,
        force
      });
      if (res.ok) {
        setClueWord('');
        setRejectedClue(null);
      } else if (res.code === 'CLUE_REJECTED') {
        setRejectedClue({
          word: targetWord,
          count: targetCount,
          unlimited: targetUnlimited,
          reason: res.error ?? '线索词未通过 AI 规则检验'
        });
      }
    } finally {
      setSubmittingClue(false);
    }
  };

  const handleRevealSelected = async () => {
    if (!selectedCard || selectedCard.revealed) return;
    const idx = selectedCard.index;
    const res = await onAction('reveal-card', { cardIndex: idx });
    if (res.ok) {
      setSelectedCardIndex(null);
    }
  };

  // -------------------- Setup Stage --------------------
  if (state.stage === 'setup') {
    return (
      <div className="space-y-4">
        <div className="cyber-card rounded-3xl p-4 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="flex items-center gap-2 text-base">
                <Users className="h-4 w-4" style={{ color: 'var(--accent-primary)' }} />
                <span>行动代号 · 分队与选队长</span>
              </div>
              <p className="mt-1 text-xs" style={{ color: 'var(--text-muted)' }}>
                本阶段底色密钥图已加密隐藏，锁定阵容开局后仅两位队长可见密钥
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span
                className="rounded-full border px-2.5 py-1"
                style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-muted)' }}
              >
                主题：{state.themeLabel}
              </span>
              <span
                className="inline-flex items-center gap-1 rounded-full border px-2.5 py-1"
                style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-muted)' }}
              >
                <Sparkles className="h-3 w-3" style={{ color: 'var(--accent-gold)' }} />
                {state.origin === 'ai'
                  ? 'AI 生成词板'
                  : state.origin === 'builtin'
                    ? '内置词库'
                    : 'AI 降级本地词库'}
              </span>
            </div>
          </div>

          <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
            {(['red', 'blue'] as const).map((team) => {
              const members = team === 'red' ? redMembers : blueMembers;
              const palette = getRolePalette(team);
              const spymasterId = state.spymasters[team];
              const isSelfInTeam = state.selfTeam === team;
              const isSelfSpymaster = spymasterId === selfPlayerId;
              const isStarting = state.startingTeam === team;

              return (
                <div
                  key={team}
                  className="rounded-2xl border p-3.5"
                  style={{
                    borderColor: palette.border,
                    background: palette.bg
                  }}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div
                      className="flex items-center gap-1.5 text-base"
                      style={{ color: palette.text }}
                    >
                      {renderRoleBadgeIcon(team)}
                      <span>{getTeamName(team)}</span>
                      <span className="text-xs">({members.length} 人)</span>
                    </div>
                    {isStarting && (
                      <span
                        className="rounded-full border px-2 py-0.5 text-xs"
                        style={{
                          borderColor: palette.border,
                          background: 'var(--bg-surface)',
                          color: palette.text
                        }}
                      >
                        9 词先手
                      </span>
                    )}
                  </div>

                  <div className="mt-2.5 space-y-1.5">
                    {members.length === 0 ? (
                      <div
                        className="rounded-xl px-3 py-2 text-xs"
                        style={{ background: 'var(--bg-surface)', color: 'var(--text-muted)' }}
                      >
                        暂无成员，点击下方加入
                      </div>
                    ) : (
                      members.map((member) => {
                        const isLeader = member.id === spymasterId;
                        return (
                          <div
                            key={member.id}
                            className="flex items-center justify-between gap-2 rounded-xl border px-3 py-2 text-sm"
                            style={{
                              borderColor: isLeader ? palette.border : 'var(--border-subtle)',
                              background: 'var(--bg-surface)'
                            }}
                          >
                            <div className="flex min-w-0 items-center gap-2">
                              <span className="text-base">{member.avatar}</span>
                              <span className="truncate">{member.name}</span>
                              {member.id === selfPlayerId && (
                                <span
                                  className="rounded px-1.5 py-0.5 text-xs"
                                  style={{
                                    background: 'var(--surface-highlight)',
                                    color: 'var(--text-muted)'
                                  }}
                                >
                                  我
                                </span>
                              )}
                            </div>
                            <div className="flex shrink-0 items-center gap-1.5">
                              {isLeader ? (
                                <span
                                  className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs"
                                  style={{ background: palette.bg, color: palette.text }}
                                >
                                  <Crown className="h-3 w-3" />
                                  队长
                                </span>
                              ) : (
                                <>
                                  <span className="text-xs" style={{ color: 'var(--text-muted)' }}>
                                    队员
                                  </span>
                                  {isAdmin && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        void onAction('admin-assign', {
                                          playerId: member.id,
                                          team,
                                          asSpymaster: true
                                        })
                                      }
                                      className="rounded-lg border px-2 py-0.5 text-xs transition active:scale-95"
                                      style={{
                                        borderColor: 'var(--border-subtle)',
                                        background: 'var(--bg-elevated)'
                                      }}
                                    >
                                      设为队长
                                    </button>
                                  )}
                                </>
                              )}
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>

                  <div className="mt-3 flex flex-wrap gap-2">
                    {!isSelfInTeam && (
                      <button
                        type="button"
                        onClick={() => void onAction('join-team', { team })}
                        className="flex min-h-10 flex-1 items-center justify-center rounded-xl border px-3 py-2 text-xs transition active:scale-98"
                        style={{
                          borderColor: palette.border,
                          background: 'var(--bg-surface)',
                          color: palette.text
                        }}
                      >
                        加入{getTeamName(team)}
                      </button>
                    )}
                    {!isSelfSpymaster && (
                      <button
                        type="button"
                        onClick={() => void onAction('claim-spymaster', { team })}
                        className="flex min-h-10 flex-1 items-center justify-center gap-1 rounded-xl border px-3 py-2 text-xs transition active:scale-98"
                        style={{
                          borderColor: palette.border,
                          background: 'var(--bg-elevated)',
                          color: 'var(--text-primary)'
                        }}
                      >
                        <Crown className="h-3.5 w-3.5" style={{ color: 'var(--accent-gold)' }} />
                        {isSelfInTeam ? '我当队长' : `加入并任${getTeamName(team)}队长`}
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {isAdmin ? (
            <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <div
                className="text-xs"
                style={{ color: canLockTeams ? 'var(--accent-success)' : 'var(--accent-gold)' }}
              >
                {canLockTeams
                  ? '阵容满足条件（每队至少 2 人且各有 1 名队长），可以开局'
                  : '请确保红蓝两队每队至少 2 人且各有 1 名队长'}
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => void onAction('randomize-teams')}
                  className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl border px-4 py-2 text-sm transition active:scale-98"
                  style={{ borderColor: 'var(--border-subtle)', background: 'var(--bg-elevated)' }}
                >
                  <Shuffle className="h-4 w-4" />
                  一键随机分队
                </button>
                <button
                  type="button"
                  disabled={!canLockTeams}
                  onClick={() => void onAction('lock-teams')}
                  className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl px-5 py-2 text-sm transition active:scale-98 disabled:opacity-45"
                  style={{ background: 'var(--accent-primary)', color: 'var(--text-inverse)' }}
                >
                  <Check className="h-4 w-4" />
                  锁定阵容并开局
                </button>
              </div>
            </div>
          ) : (
            <div className="mt-4 text-center text-xs" style={{ color: 'var(--text-muted)' }}>
              等待房主确认阵容后即可开始对局
            </div>
          )}
        </div>
      </div>
    );
  }

  const redPalette = getRolePalette('red');
  const bluePalette = getRolePalette('blue');
  const activeTurnPalette = getRolePalette(state.currentTeam);
  const currentSpymasterPlayer = playerMap.get(state.spymasters[state.currentTeam]);
  const showSecretColors = state.stage === 'ended' || (state.canSeeKey && !hideKeyMask);

  const handleSkipTurn = async () => {
    if (!isAdmin || state.stage !== 'clue' || skippingTurn || submittingClue) return;
    setSkippingTurn(true);
    try {
      await onAction('force-skip-turn');
    } finally {
      setSkippingTurn(false);
    }
  };

  return (
    <div className="space-y-3.5">
      {/* 顶部计分与回合指示 */}
      <div className="cyber-card rounded-3xl p-3.5 sm:p-4">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex items-center gap-2">
            <div
              className="flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-sm"
              style={{
                borderColor:
                  state.currentTeam === 'red' && state.stage !== 'ended'
                    ? redPalette.border
                    : 'var(--border-subtle)',
                background: redPalette.bg,
                color: redPalette.text
              }}
            >
              {renderRoleBadgeIcon('red')}
              <span>红队剩 {state.remaining.red}</span>
            </div>
            <div
              className="flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-sm"
              style={{
                borderColor:
                  state.currentTeam === 'blue' && state.stage !== 'ended'
                    ? bluePalette.border
                    : 'var(--border-subtle)',
                background: bluePalette.bg,
                color: bluePalette.text
              }}
            >
              {renderRoleBadgeIcon('blue')}
              <span>蓝队剩 {state.remaining.blue}</span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {remainingSec !== null && (
              <span
                className="inline-flex items-center gap-1 rounded-full border px-2.5 py-1 font-mono text-xs"
                style={{
                  borderColor: remainingSec <= 15 ? 'var(--accent-danger)' : 'var(--border-subtle)',
                  color: remainingSec <= 15 ? 'var(--accent-danger)' : 'var(--text-primary)'
                }}
              >
                <Timer className="h-3.5 w-3.5" />
                {remainingSec}s
              </span>
            )}
            {state.canSeeKey && state.stage !== 'ended' && (
              <button
                type="button"
                onClick={() => setHideKeyMask((v) => !v)}
                className="inline-flex min-h-9 items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs transition active:scale-98"
                style={{
                  borderColor: hideKeyMask ? 'var(--accent-gold)' : 'var(--border-subtle)',
                  background: 'var(--bg-elevated)',
                  color: hideKeyMask ? 'var(--accent-gold)' : 'var(--text-primary)'
                }}
              >
                {hideKeyMask ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
                {hideKeyMask ? '显示密钥底色' : '隐藏密钥防窥'}
              </button>
            )}
          </div>
        </div>

        {/* 回合状态条 / 终局横幅 */}
        {state.stage === 'ended' && state.winner ? (
          <div
            className="mt-3 rounded-2xl border p-3.5"
            style={{
              borderColor: getRolePalette(state.winner).border,
              background: getRolePalette(state.winner).bg
            }}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div
                  className="flex items-center gap-2 text-base"
                  style={{ color: getRolePalette(state.winner).text }}
                >
                  {renderRoleBadgeIcon(state.winner)}
                  <span>{getTeamName(state.winner)}获胜</span>
                </div>
                {state.winReason && (
                  <p className="mt-1 text-xs" style={{ color: 'var(--text-primary)' }}>
                    {state.winReason}
                  </p>
                )}
              </div>
              {isAdmin && (
                <button
                  type="button"
                  onClick={onRestart}
                  className="inline-flex min-h-10 items-center gap-1.5 rounded-xl px-4 py-2 text-sm transition active:scale-98"
                  style={{ background: 'var(--accent-primary)', color: 'var(--text-inverse)' }}
                >
                  <RotateCcw className="h-4 w-4" />
                  再来一局
                </button>
              )}
            </div>
          </div>
        ) : (
          <div
            className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-2xl border px-3.5 py-2.5 text-sm"
            style={{
              borderColor: activeTurnPalette.border,
              background: 'var(--bg-elevated)'
            }}
          >
            <div className="flex flex-wrap items-center gap-2">
              <span
                className="inline-flex items-center gap-1 rounded-lg px-2 py-0.5 text-xs"
                style={{ background: activeTurnPalette.bg, color: activeTurnPalette.text }}
              >
                {renderRoleBadgeIcon(state.currentTeam)}第 {state.turnNumber} 轮 ·{' '}
                {getTeamName(state.currentTeam)}
              </span>
              {state.stage === 'clue' ? (
                <span>
                  {isCurrentSpymaster
                    ? '轮到你作为队长给出 1 个线索词和关联词数'
                    : `等待队长 ${currentSpymasterPlayer?.name ?? ''} 思考线索`}
                </span>
              ) : (
                <span>
                  {isCurrentOperative
                    ? '轮到你们猜词！先点选词语，再确认翻开'
                    : `正在由${getTeamName(state.currentTeam)}队员破译线索`}
                </span>
              )}
            </div>

            {isAdmin && state.stage === 'clue' && (
              <button
                type="button"
                disabled={skippingTurn || submittingClue}
                onClick={handleSkipTurn}
                className="min-h-10 rounded-xl border px-3 py-1 text-xs transition active:scale-95 disabled:opacity-50"
                style={{ borderColor: 'var(--border-subtle)', background: 'var(--bg-surface)' }}
              >
                强制跳过本回合
              </button>
            )}
            <span className="text-xs" style={{ color: 'var(--text-muted)' }}>
              你的身份：
              {state.selfTeam ? getTeamName(state.selfTeam) : '旁观'}
              {state.selfRole === 'spymaster'
                ? '队长（持密钥）'
                : state.selfRole === 'operative'
                  ? '队员'
                  : ''}
            </span>
          </div>
        )}

        {/* 当前线索展示 */}
        {state.stage === 'guess' && state.activeClue && (
          <div
            className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-2xl border px-4 py-3"
            style={{
              borderColor: activeTurnPalette.border,
              background: activeTurnPalette.bg
            }}
          >
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="text-xs" style={{ color: 'var(--text-muted)' }}>
                本轮线索
              </span>
              <span className="text-lg tracking-wide" style={{ color: activeTurnPalette.text }}>
                「{state.activeClue.word}」
              </span>
              <span
                className="rounded-lg border px-2.5 py-0.5 font-mono text-sm"
                style={{
                  borderColor: activeTurnPalette.border,
                  background: 'var(--bg-surface)',
                  color: activeTurnPalette.text
                }}
              >
                {state.activeClue.unlimited ? '∞' : state.activeClue.count}
              </span>
            </div>
            <div
              className="flex items-center gap-2 text-xs"
              style={{ color: 'var(--text-primary)' }}
            >
              <span>
                已猜 {state.activeClue.guessesMade} 次 ·{' '}
                {state.activeClue.guessesRemaining === null
                  ? '不限次（随时可结束回合）'
                  : `还可猜 ${state.activeClue.guessesRemaining} 次`}
              </span>
              {(isCurrentOperative || isAdmin) && (
                <button
                  type="button"
                  onClick={() => void onAction('end-turn')}
                  className="min-h-9 rounded-xl border px-3 py-1 text-xs transition active:scale-95"
                  style={{
                    borderColor: 'var(--border-strong)',
                    background: 'var(--bg-surface)',
                    color: 'var(--text-primary)'
                  }}
                >
                  结束回合
                </button>
              )}
            </div>
          </div>
        )}
      </div>

      {/* 队长出线索面板 */}
      {state.stage === 'clue' && isCurrentSpymaster && (
        <div className="cyber-card-glow rounded-3xl p-4">
          <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-sm">
              <Crown className="h-4 w-4" style={{ color: 'var(--accent-gold)' }} />
              <span>发出本回合线索</span>
            </div>
            <span className="text-xs" style={{ color: 'var(--text-muted)' }}>
              {state.config.clueCheckMode === 'ai'
                ? '已开启 AI+字面合规检验'
                : state.config.clueCheckMode === 'local'
                  ? '已开启本地字面防泄露检验'
                  : '自由出词模式'}
            </span>
          </div>

          <div className="flex flex-col gap-2.5 sm:flex-row">
            <input
              ref={clueInputRef}
              type="text"
              maxLength={12}
              value={clueWord}
              onChange={(e) => {
                setClueWord(e.target.value);
                if (rejectedClue) setRejectedClue(null);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  void handleSubmitClue(false);
                }
              }}
              placeholder="输入 1 个线索词（1-12 字，勿含空格）"
              className="cyber-input flex-1 rounded-xl px-3.5 py-2.5 text-sm"
            />
            <button
              type="button"
              disabled={submittingClue || skippingTurn || !clueWord.trim()}
              onClick={() => void handleSubmitClue(false)}
              className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl px-5 py-2.5 text-sm transition active:scale-98 disabled:opacity-45"
              style={{ background: 'var(--accent-primary)', color: 'var(--text-inverse)' }}
            >
              <Send className="h-4 w-4" />
              {submittingClue ? '检验中...' : '发送线索'}
            </button>
          </div>

          <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
            <span className="mr-1 text-xs" style={{ color: 'var(--text-muted)' }}>
              关联词数：
            </span>
            {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((num) => {
              const active = !clueUnlimited && clueCount === num;
              return (
                <button
                  key={num}
                  type="button"
                  onClick={() => {
                    setClueUnlimited(false);
                    setClueCount(num);
                  }}
                  className="flex h-8 min-w-8 items-center justify-center rounded-lg border px-2 font-mono text-xs transition active:scale-95"
                  style={{
                    borderColor: active ? 'var(--accent-primary)' : 'var(--border-subtle)',
                    background: active ? 'var(--accent-primary)' : 'var(--bg-elevated)',
                    color: active ? 'var(--text-inverse)' : 'var(--text-primary)'
                  }}
                >
                  {num}
                </button>
              );
            })}
            <button
              type="button"
              onClick={() => {
                setClueUnlimited(true);
                setClueCount(0);
              }}
              className="flex h-8 items-center justify-center rounded-lg border px-2.5 font-mono text-xs transition active:scale-95"
              style={{
                borderColor: clueUnlimited ? 'var(--accent-gold)' : 'var(--border-subtle)',
                background: clueUnlimited ? 'var(--accent-gold)' : 'var(--bg-elevated)',
                color: clueUnlimited ? 'var(--text-on-gold)' : 'var(--text-primary)'
              }}
            >
              0 / ∞
            </button>
          </div>

          {rejectedClue && (
            <div
              className="mt-3 rounded-2xl border p-3 text-xs"
              style={{
                borderColor: 'var(--accent-danger)',
                background: 'var(--bg-elevated)'
              }}
            >
              <div className="flex items-start gap-2" style={{ color: 'var(--accent-danger)' }}>
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                <div>
                  <div>
                    线索「{rejectedClue.word}」未通过检验：{rejectedClue.reason}
                  </div>
                  <div className="mt-2 flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setRejectedClue(null);
                        clueInputRef.current?.focus();
                      }}
                      className="rounded-lg border px-3 py-1.5 text-xs transition active:scale-95"
                      style={{
                        borderColor: 'var(--border-subtle)',
                        background: 'var(--bg-surface)',
                        color: 'var(--text-primary)'
                      }}
                    >
                      修改线索词
                    </button>
                    <button
                      type="button"
                      disabled={submittingClue || skippingTurn}
                      onClick={() => void handleSubmitClue(true)}
                      className="rounded-lg border px-3 py-1.5 text-xs transition active:scale-95 disabled:opacity-50"
                      style={{
                        borderColor: 'var(--accent-gold)',
                        background: 'var(--bg-surface)',
                        color: 'var(--accent-gold)'
                      }}
                    >
                      确认合规，强制提交
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* 5×5 共享词板 */}
      <div className="cyber-card rounded-3xl p-2.5 sm:p-4">
        <div className="grid grid-cols-5 gap-1.5 sm:gap-2.5">
          {state.cards.map((card) => {
            const visibleRole = card.revealed || showSecretColors ? card.role : null;
            const palette = getRolePalette(visibleRole);
            const isSelected = selectedCardIndex === card.index && !card.revealed;
            const isFlashing = flashCardIndex === card.index;
            const canSelect = isCurrentOperative && !card.revealed;

            return (
              <motion.button
                key={card.index}
                type="button"
                disabled={!canSelect}
                animate={isFlashing ? { scale: [1, 1.07, 1] } : undefined}
                transition={{ duration: 0.45 }}
                onClick={() => {
                  if (!canSelect) return;
                  setSelectedCardIndex((prev) => (prev === card.index ? null : card.index));
                }}
                className="relative flex min-h-16 flex-col items-center justify-between rounded-xl border p-1.5 text-center transition sm:min-h-20 sm:rounded-2xl sm:p-2.5 disabled:cursor-default"
                style={{
                  borderColor: isSelected
                    ? 'var(--accent-gold)'
                    : isFlashing
                      ? 'var(--accent-primary)'
                      : palette.border,
                  borderWidth: isSelected ? '2px' : '1px',
                  background: palette.bg,
                  color: palette.text,
                  opacity: card.revealed && state.stage !== 'ended' ? 0.72 : 1,
                  boxShadow: isSelected ? '0 0 0 2px var(--accent-gold)' : undefined
                }}
              >
                <div className="flex w-full items-center justify-between gap-1 text-xs">
                  <span style={{ color: visibleRole ? palette.text : 'var(--text-muted)' }}>
                    {renderRoleBadgeIcon(visibleRole) ?? <span className="opacity-40">·</span>}
                  </span>
                  {card.revealed && (
                    <span className="text-xs" aria-label="已翻开">
                      ✓
                    </span>
                  )}
                </div>

                <div className="my-auto w-full break-all px-0.5 text-xs leading-tight sm:text-sm">
                  {card.word}
                </div>

                <div className="flex min-h-4 w-full items-center justify-center gap-0.5 overflow-hidden">
                  {card.marks.slice(0, 3).map((markId) => {
                    const p = playerMap.get(markId);
                    return (
                      <span key={markId} className="text-xs" title={p?.name}>
                        {p?.avatar ?? '•'}
                      </span>
                    );
                  })}
                  {card.marks.length > 3 && (
                    <span className="text-xs">+{card.marks.length - 3}</span>
                  )}
                </div>
              </motion.button>
            );
          })}
        </div>

        {/* 队员选词防误触二次确认栏 */}
        {isCurrentOperative && selectedCard && !selectedCard.revealed && (
          <div
            className="mt-3 flex flex-col gap-2 rounded-2xl border p-3 sm:flex-row sm:items-center sm:justify-between"
            style={{
              borderColor: 'var(--accent-gold)',
              background: 'var(--bg-elevated)'
            }}
          >
            <div className="flex items-center gap-2 text-sm">
              <Tag className="h-4 w-4 shrink-0" style={{ color: 'var(--accent-gold)' }} />
              <span>已选中词语：「{selectedCard.word}」</span>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => void onAction('toggle-mark', { cardIndex: selectedCard.index })}
                className="min-h-10 flex-1 rounded-xl border px-3.5 py-2 text-xs transition active:scale-95 sm:flex-none"
                style={{
                  borderColor: 'var(--border-subtle)',
                  background: 'var(--bg-surface)',
                  color: 'var(--text-primary)'
                }}
              >
                {selectedCard.marks.includes(selfPlayerId) ? '取消我的意向' : '标记意向'}
              </button>
              <button
                type="button"
                onClick={() => void handleRevealSelected()}
                className="min-h-10 flex-1 rounded-xl px-4 py-2 text-xs transition active:scale-95 sm:flex-none"
                style={{
                  background: 'var(--accent-primary)',
                  color: 'var(--text-inverse)'
                }}
              >
                确认翻开
              </button>
              <button
                type="button"
                onClick={() => setSelectedCardIndex(null)}
                className="min-h-10 rounded-xl border px-3 py-2 text-xs transition active:scale-95"
                style={{
                  borderColor: 'var(--border-subtle)',
                  background: 'var(--bg-surface)',
                  color: 'var(--text-muted)'
                }}
              >
                取消
              </button>
            </div>
          </div>
        )}

        {/* 图例说明 */}
        {(state.canSeeKey || state.stage === 'ended') && (
          <div
            className="mt-2.5 flex flex-wrap items-center justify-between gap-2 px-1 text-xs"
            style={{ color: 'var(--text-muted)' }}
          >
            <div className="flex flex-wrap items-center gap-3">
              <span className="inline-flex items-center gap-1" style={{ color: redPalette.text }}>
                {renderRoleBadgeIcon('red')} 红队
              </span>
              <span className="inline-flex items-center gap-1" style={{ color: bluePalette.text }}>
                {renderRoleBadgeIcon('blue')} 蓝队
              </span>
              <span
                className="inline-flex items-center gap-1"
                style={{ color: getRolePalette('neutral').text }}
              >
                {renderRoleBadgeIcon('neutral')} 中立
              </span>
              <span
                className="inline-flex items-center gap-1"
                style={{ color: 'var(--accent-gold)' }}
              >
                {renderRoleBadgeIcon('assassin')} 杀手
              </span>
            </div>
            <span>主题：{state.themeLabel}</span>
          </div>
        )}
      </div>

      {/* 历史线索与阵营成员 */}
      <div className="grid grid-cols-1 gap-3.5 lg:grid-cols-2">
        <div className="cyber-card rounded-3xl p-4">
          <button
            type="button"
            onClick={() => setShowHistory((v) => !v)}
            className="flex w-full items-center justify-between text-sm"
          >
            <span className="flex items-center gap-1.5">
              <History className="h-4 w-4" style={{ color: 'var(--accent-primary)' }} />
              <span>线索与翻牌记录 ({state.clueHistory.length})</span>
            </span>
            <span className="text-xs" style={{ color: 'var(--text-muted)' }}>
              {showHistory ? '收起' : '展开'}
            </span>
          </button>

          {showHistory && (
            <div className="mt-3 max-h-64 space-y-2 overflow-y-auto pr-1">
              {state.clueHistory.length === 0 ? (
                <div className="text-xs" style={{ color: 'var(--text-muted)' }}>
                  暂无已发出的线索
                </div>
              ) : (
                [...state.clueHistory].reverse().map((item) => {
                  const tp = getRolePalette(item.team);
                  return (
                    <div
                      key={item.id}
                      className="rounded-2xl border px-3 py-2 text-xs"
                      style={{
                        borderColor: 'var(--border-subtle)',
                        background: 'var(--bg-elevated)'
                      }}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5">
                          <span
                            className="rounded px-1.5 py-0.5"
                            style={{ background: tp.bg, color: tp.text }}
                          >
                            {getTeamName(item.team)}
                          </span>
                          <span>
                            「{item.word}」 · {item.unlimited ? '∞' : item.count}
                          </span>
                        </div>
                        <span style={{ color: 'var(--text-muted)' }}>
                          第 {item.round} 轮 · {playerMap.get(item.spymasterId)?.name ?? '队长'}
                        </span>
                      </div>
                      {item.guesses.length > 0 && (
                        <div className="mt-1.5 flex flex-wrap gap-1.5">
                          {item.guesses.map((g, idx) => {
                            const gp = getRolePalette(g.role);
                            return (
                              <span
                                key={`${item.id}-${idx}`}
                                className="inline-flex items-center gap-1 rounded-lg border px-2 py-0.5"
                                style={{
                                  borderColor: gp.border,
                                  background: gp.bg,
                                  color: gp.text
                                }}
                              >
                                {g.word}（{getRoleLabel(g.role)}）
                              </span>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          )}
        </div>

        <div className="cyber-card rounded-3xl p-4">
          <div className="mb-3 flex items-center gap-1.5 text-sm">
            <Users className="h-4 w-4" style={{ color: 'var(--accent-primary)' }} />
            <span>阵营名单</span>
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            {(['red', 'blue'] as const).map((team) => {
              const members = team === 'red' ? redMembers : blueMembers;
              const tp = getRolePalette(team);
              return (
                <div
                  key={team}
                  className="rounded-2xl border p-2.5"
                  style={{ borderColor: tp.border, background: tp.bg }}
                >
                  <div
                    className="mb-1.5 flex items-center gap-1 text-xs"
                    style={{ color: tp.text }}
                  >
                    {renderRoleBadgeIcon(team)}
                    <span>{getTeamName(team)}</span>
                  </div>
                  <div className="space-y-1">
                    {members.map((m) => {
                      const isLeader = state.spymasters[team] === m.id;
                      return (
                        <div
                          key={m.id}
                          className="flex items-center justify-between gap-1 rounded-lg px-2 py-1 text-xs"
                          style={{ background: 'var(--bg-surface)' }}
                        >
                          <span className="truncate">
                            {m.avatar} {m.name}
                          </span>
                          {isLeader && (
                            <Crown
                              className="h-3 w-3 shrink-0"
                              style={{ color: 'var(--accent-gold)' }}
                            />
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
