import { useCallback, useEffect, useMemo, useRef, useState, type PointerEvent } from 'react';
import {
  ArrowRight,
  Award,
  BookOpen,
  Check,
  ChevronDown,
  ChevronUp,
  Eye,
  EyeOff,
  HelpCircle,
  Moon,
  Play,
  RefreshCw,
  RotateCw,
  Shield,
  ShieldAlert,
  Shuffle,
  Skull,
  Sparkles,
  Sun,
  Users,
  Volume2,
  Vote
} from 'lucide-react';
import { motion } from 'motion/react';
import type { RoomPublicSnapshot } from '@xigames/shared';
import { UserAvatar } from '../components/UserAvatar';
import {
  ONUW_NIGHT_ORDER,
  ONUW_ROLE_META,
  type OneNightWerewolfClientState,
  type OnuwNightStepRole,
  type OnuwRole,
  type OnuwTeam
} from '@xigames/games';
import { ModalSheet } from '../components/ModalSheet';
import { SecretCard } from '../components/SecretCard';
import { preloadVoiceUrls } from '../lib/audioEngine';
import { useAudioStore } from '../stores/audioStore';
import { OnuwDiscussionCountdown, OnuwNightCountdown } from './onuw/OnuwCountdownBar';
import { getOnuwPreloadUrls, ONUW_ROLE_WAKE_CLIPS, ONUW_VOICE_CLIPS } from './onuw/onuwVoice';

interface OneNightWerewolfViewProps {
  state: OneNightWerewolfClientState;
  players: RoomPublicSnapshot['players'];
  selfPlayerId: string;
  isAdmin: boolean;
  onAction: (type: string, payload?: unknown) => void;
  onRestart: () => void;
}

const CENTER_INDICES = [0, 1, 2] as const;

function teamColor(team: OnuwTeam): string {
  if (team === 'werewolf') return 'var(--accent-danger)';
  if (team === 'tanner') return 'var(--accent-gold)';
  return 'var(--accent-primary)';
}

function teamLabel(team: OnuwTeam): string {
  if (team === 'werewolf') return '狼人阵营';
  if (team === 'tanner') return '独立皮匠';
  return '好人阵营';
}

function RoleBadge({ role }: { role: OnuwRole }) {
  const meta = ONUW_ROLE_META[role];
  const color = teamColor(meta.team);
  return (
    <span
      className="inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs"
      style={{
        borderColor: `color-mix(in srgb, ${color} 42%, transparent)`,
        background: `color-mix(in srgb, ${color} 13%, transparent)`,
        color
      }}
    >
      <span>{meta.name}</span>
    </span>
  );
}

export function OneNightWerewolfView({
  state,
  players,
  selfPlayerId,
  isAdmin,
  onAction,
  onRestart
}: OneNightWerewolfViewProps) {
  const [guideOpen, setGuideOpen] = useState(false);
  const [peekingInsights, setPeekingInsights] = useState(false);

  // 夜晚操作本地选择态
  const [seerMode, setSeerMode] = useState<'player' | 'center'>('player');
  const [selectedCenterIndices, setSelectedCenterIndices] = useState<number[]>([]);
  const [selectedTroublemakerIds, setSelectedTroublemakerIds] = useState<string[]>([]);

  // 投票两步确认态
  const [voteDraftId, setVoteDraftId] = useState<string | null>(null);

  // 复盘折叠态与夜晚逐步回放
  const [showTimeline, setShowTimeline] = useState(false);
  const [replayStepIdx, setReplayStepIdx] = useState(0);

  const uniqueDeckRoles = useMemo(() => Array.from(new Set(state.deckRoles)), [state.deckRoles]);

  const formatClaimLabel = (
    claim: OneNightWerewolfClientState['claimsByPlayer'][string] | undefined
  ) => {
    if (!claim) return '未宣称';
    if (claim === 'refuse') return '自称：拒绝透露';
    return `自称：${ONUW_ROLE_META[claim]?.name ?? claim}`;
  };

  // 语音法官状态与播报去重
  const audioEnabled = useAudioStore((s) => s.enabled);
  const voiceEnabled = useAudioStore((s) => s.voiceEnabled);
  const enableAudio = useAudioStore((s) => s.enableAudio);
  const setVoiceEnabled = useAudioStore((s) => s.setVoiceEnabled);
  const prevStageRef = useRef<OneNightWerewolfClientState['stage'] | null>(null);
  const prevNightStepKeyRef = useRef<string | null>(null);

  // 预热本局可能用到的语音包，避免入夜首句网络延迟
  const activeNightRoles = useMemo<OnuwNightStepRole[]>(() => {
    if (state.nightProgress.steps.length > 0) {
      return state.nightProgress.steps;
    }
    const deckSet = new Set<OnuwRole>(state.deckRoles);
    return ONUW_NIGHT_ORDER.filter((role) => deckSet.has(role));
  }, [state.deckRoles, state.nightProgress.steps]);

  useEffect(() => {
    if (!audioEnabled || !voiceEnabled) return;
    preloadVoiceUrls(getOnuwPreloadUrls(activeNightRoles));
  }, [audioEnabled, voiceEnabled, activeNightRoles]);

  // 卸载时中止未播完的语音
  useEffect(() => {
    return () => {
      useAudioStore.getState().stopVoice();
    };
  }, []);

  // 驱动语音法官与阶段氛围音效
  useEffect(() => {
    const store = useAudioStore.getState();
    const prevStage = prevStageRef.current;
    const stepRole = state.nightProgress.currentStepRole;
    const stepKey =
      state.stage === 'night' && stepRole
        ? `${state.nightProgress.currentStepIndex}:${stepRole}`
        : null;

    if (prevStage === null) {
      prevStageRef.current = state.stage;
      prevNightStepKeyRef.current = stepKey;
      return;
    }

    if (prevStage !== state.stage) {
      prevStageRef.current = state.stage;
      prevNightStepKeyRef.current = stepKey;

      if (state.stage === 'night') {
        store.playSfx('night-fall');
        const wakeClip = stepRole ? ONUW_ROLE_WAKE_CLIPS[stepRole] : null;
        store.speak(
          wakeClip ? [ONUW_VOICE_CLIPS.nightStart, wakeClip] : [ONUW_VOICE_CLIPS.nightStart],
          260
        );
      } else if (state.stage === 'discussion') {
        store.playSfx('day-break');
        store.speak([ONUW_VOICE_CLIPS.dayBreak]);
      } else if (state.stage === 'voting') {
        store.playSfx('vote-start');
        store.speak([ONUW_VOICE_CLIPS.votingStart]);
      } else if (state.stage === 'finished') {
        store.playSfx('reveal');
        store.speak([ONUW_VOICE_CLIPS.revealResult]);
      }
      return;
    }

    if (state.stage === 'night' && stepKey && stepKey !== prevNightStepKeyRef.current) {
      prevNightStepKeyRef.current = stepKey;
      store.playSfx('step-chime');
      if (stepRole) {
        const wakeClip = ONUW_ROLE_WAKE_CLIPS[stepRole];
        store.speak([ONUW_VOICE_CLIPS.nightClose, wakeClip], 240);
      }
    }
  }, [state.stage, state.nightProgress.currentStepIndex, state.nightProgress.currentStepRole]);

  const handleEnableJudgeVoice = useCallback(() => {
    enableAudio({ playConfirmSfx: false });
    if (!voiceEnabled) {
      setVoiceEnabled(true);
    }
    preloadVoiceUrls(getOnuwPreloadUrls(activeNightRoles));
    const store = useAudioStore.getState();
    store.playSfx('step-chime');
    store.speak([ONUW_VOICE_CLIPS.testVoice]);
  }, [enableAudio, voiceEnabled, setVoiceEnabled, activeNightRoles]);

  const handleReplayCurrentNightPrompt = useCallback(() => {
    const role = state.nightProgress.currentStepRole;
    if (!role) return;
    const store = useAudioStore.getState();
    if (!store.enabled) {
      store.enableAudio({ playConfirmSfx: false });
    }
    if (!store.voiceEnabled) {
      store.setVoiceEnabled(true);
    }
    store.speak([ONUW_ROLE_WAKE_CLIPS[role]]);
  }, [state.nightProgress.currentStepRole]);

  // 夜晚步骤切换时重置暂存选区
  useEffect(() => {
    setSelectedCenterIndices([]);
    setSelectedTroublemakerIds([]);
    setSeerMode('player');
  }, [state.nightProgress.currentStepIndex, state.stage]);

  // 阶段切换时重置草稿与结算回放状态
  useEffect(() => {
    if (state.stage !== 'voting') {
      setVoteDraftId(null);
    }
    if (state.stage !== 'finished') {
      setReplayStepIdx(0);
      setShowTimeline(false);
    }
  }, [state.stage]);

  const playerMap = useMemo(() => new Map(players.map((p) => [p.id, p])), [players]);
  const otherPlayers = useMemo(
    () => players.filter((p) => p.id !== selfPlayerId),
    [players, selfPlayerId]
  );

  // 牌池聚合计数（用于公开展示 N+3 牌池）
  const deckCounts = useMemo(() => {
    const map = new Map<OnuwRole, number>();
    for (const r of state.deckRoles) {
      map.set(r, (map.get(r) ?? 0) + 1);
    }
    return Array.from(map.entries());
  }, [state.deckRoles]);

  const myInitialMeta = state.myInitialRole ? ONUW_ROLE_META[state.myInitialRole] : null;

  const handleInsightPointerDown = (e: PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture?.(e.pointerId);
    setPeekingInsights(true);
    try {
      navigator.vibrate?.(10);
    } catch {
      // 忽略震动权限限制
    }
  };

  const handleInsightPointerRelease = (e: PointerEvent<HTMLDivElement>) => {
    if (e.currentTarget.hasPointerCapture?.(e.pointerId)) {
      e.currentTarget.releasePointerCapture?.(e.pointerId);
    }
    setPeekingInsights(false);
  };

  const stageLabel =
    state.stage === 'role-reveal'
      ? '分发初始底牌'
      : state.stage === 'night'
        ? '夜晚行动阶段'
        : state.stage === 'discussion'
          ? '白天自由讨论'
          : state.stage === 'voting'
            ? '同步公投处决'
            : '真相揭晓复盘';

  const presetLabel =
    state.config.preset === 'chaos'
      ? '混乱博弈'
      : state.config.preset === 'mindgame'
        ? '高阶读心'
        : '经典均衡';

  const renderDeckChips = () => (
    <div className="flex flex-wrap gap-1.5">
      {deckCounts.map(([role, count]) => {
        const meta = ONUW_ROLE_META[role];
        const color = teamColor(meta.team);
        return (
          <span
            key={role}
            className="inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs"
            style={{
              borderColor: `color-mix(in srgb, ${color} 35%, var(--border-subtle))`,
              background: `color-mix(in srgb, ${color} 10%, var(--bg-elevated))`,
              color: 'var(--text-primary)'
            }}
          >
            <span style={{ color }}>{meta.name}</span>
            {count > 1 && <span style={{ color: 'var(--text-muted)' }}>×{count}</span>}
          </span>
        );
      })}
    </div>
  );

  const renderPrivateInsightCard = () => (
    <div
      onPointerDown={handleInsightPointerDown}
      onPointerUp={handleInsightPointerRelease}
      onPointerCancel={handleInsightPointerRelease}
      onLostPointerCapture={() => setPeekingInsights(false)}
      onContextMenu={(e) => e.preventDefault()}
      className="cyber-card relative select-none overflow-hidden rounded-2xl border p-4 transition touch-none cursor-pointer"
      style={{
        borderColor: peekingInsights ? 'var(--accent-primary)' : 'var(--border-subtle)'
      }}
    >
      <div className="mb-2 flex items-center justify-between gap-2 text-xs">
        <span
          className="inline-flex items-center gap-1.5"
          style={{ color: 'var(--accent-primary)' }}
        >
          {peekingInsights ? <Eye className="h-4 w-4" /> : <EyeOff className="h-4 w-4" />}
          <span>{peekingInsights ? '正在查看夜晚情报（松手隐藏）' : '我的夜晚情报备忘'}</span>
        </span>
        <span style={{ color: 'var(--text-muted)' }}>
          {state.myNightInsights.length > 0 ? `${state.myNightInsights.length} 条记录` : '整夜熟睡'}
        </span>
      </div>

      {peekingInsights ? (
        <div className="space-y-2 pt-1">
          {state.myNightInsights.length === 0 ? (
            <div
              className="rounded-xl border border-dashed px-3 py-3 text-center text-sm"
              style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-muted)' }}
            >
              你的初始身份整夜安睡，未触发主动或被动情报
            </div>
          ) : (
            state.myNightInsights.map((item) => (
              <div
                key={item.id}
                className="rounded-xl border px-3 py-2.5 text-sm"
                style={{ borderColor: 'var(--border-subtle)', background: 'var(--bg-elevated)' }}
              >
                <div className="text-xs" style={{ color: 'var(--accent-gold)' }}>
                  {item.title}
                </div>
                <div className="mt-1 leading-relaxed" style={{ color: 'var(--text-primary)' }}>
                  {item.detail}
                </div>
                {item.revealedRoles && item.revealedRoles.length > 0 && (
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {item.revealedRoles.map((rev, idx) => (
                      <span
                        key={idx}
                        className="inline-flex items-center gap-1 rounded-lg border px-2 py-0.5 text-xs"
                        style={{
                          borderColor: 'var(--border-subtle)',
                          background: 'var(--bg-surface)'
                        }}
                      >
                        <span style={{ color: 'var(--text-muted)' }}>{rev.label}:</span>
                        <span style={{ color: teamColor(ONUW_ROLE_META[rev.role].team) }}>
                          {ONUW_ROLE_META[rev.role].name}
                        </span>
                      </span>
                    ))}
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      ) : (
        <div
          className="rounded-xl border border-dashed px-4 py-3 text-center text-sm"
          style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-muted)' }}
        >
          [ 夜晚情报已加密遮罩 · 按住不放查看 ]
        </div>
      )}
    </div>
  );

  const renderNightActionPanel = () => {
    const { currentStepRole, isMyTurn, hasActedThisStep, canUseLoneWolfPeek } = state.nightProgress;

    if (!currentStepRole) return null;
    const stepMeta = ONUW_ROLE_META[currentStepRole];

    if (!isMyTurn) {
      return (
        <div
          className="rounded-2xl border border-dashed p-5 text-center space-y-2.5"
          style={{ borderColor: 'var(--border-subtle)', background: 'var(--bg-elevated)' }}
        >
          <div
            className="mx-auto flex h-11 w-11 items-center justify-center rounded-full"
            style={{
              background: 'color-mix(in srgb, var(--accent-primary) 14%, transparent)',
              color: 'var(--accent-primary)'
            }}
          >
            <Moon className="h-5 w-5" />
          </div>
          <div className="text-base" style={{ color: 'var(--text-primary)' }}>
            天黑请闭眼 · 当前正在唤醒【{stepMeta.name}】
          </div>
          <div className="text-xs leading-relaxed" style={{ color: 'var(--text-muted)' }}>
            请保持手机屏幕自然放置，静候倒计时推进到下一步
          </div>
        </div>
      );
    }

    if (hasActedThisStep) {
      const latestInsight = state.myNightInsights[state.myNightInsights.length - 1];
      return (
        <div
          className="rounded-2xl border p-4 space-y-3"
          style={{
            borderColor: 'var(--accent-success)',
            background: 'color-mix(in srgb, var(--accent-success) 9%, var(--bg-elevated))'
          }}
        >
          <div
            className="flex items-center gap-2 text-base"
            style={{ color: 'var(--accent-success)' }}
          >
            <Check className="h-4 w-4" />
            <span>你的夜晚行动已完成</span>
          </div>
          {latestInsight && (
            <div
              className="rounded-xl border p-3 text-sm"
              style={{ borderColor: 'var(--border-subtle)', background: 'var(--bg-surface)' }}
            >
              <div className="text-xs" style={{ color: 'var(--accent-gold)' }}>
                {latestInsight.title}
              </div>
              <div className="mt-1">{latestInsight.detail}</div>
            </div>
          )}
          <div className="text-xs" style={{ color: 'var(--text-muted)' }}>
            为防止通过操作耗时暴露身份，请等待本步倒计时统一结束
          </div>
        </div>
      );
    }

    // 被动视野角色（多狼/爪牙/守夜人/失眠者）以及不允许独狼看牌的单狼
    const isPassiveStep =
      currentStepRole === 'minion' ||
      currentStepRole === 'mason' ||
      currentStepRole === 'insomniac' ||
      (currentStepRole === 'werewolf' && !canUseLoneWolfPeek);

    if (isPassiveStep) {
      const latestInsight = state.myNightInsights[state.myNightInsights.length - 1];
      return (
        <div
          className="rounded-2xl border p-4 space-y-3"
          style={{ borderColor: 'var(--border-glow)', background: 'var(--bg-elevated)' }}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-base" style={{ color: 'var(--accent-gold)' }}>
              【{stepMeta.name}】醒来确认情报
            </span>
            <RoleBadge role={currentStepRole} />
          </div>
          {latestInsight ? (
            <div
              className="rounded-xl border p-3.5 text-sm space-y-2"
              style={{ borderColor: 'var(--border-subtle)', background: 'var(--bg-surface)' }}
            >
              <div className="text-xs" style={{ color: 'var(--accent-primary)' }}>
                {latestInsight.title}
              </div>
              <div className="leading-relaxed">{latestInsight.detail}</div>
              {latestInsight.revealedRoles && latestInsight.revealedRoles.length > 0 && (
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {latestInsight.revealedRoles.map((rev, idx) => (
                    <span
                      key={idx}
                      className="inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs"
                      style={{ borderColor: 'var(--border-subtle)' }}
                    >
                      <span style={{ color: 'var(--text-muted)' }}>{rev.label}：</span>
                      <span style={{ color: teamColor(ONUW_ROLE_META[rev.role].team) }}>
                        {ONUW_ROLE_META[rev.role].name}
                      </span>
                    </span>
                  ))}
                </div>
              )}
            </div>
          ) : (
            <div className="text-sm" style={{ color: 'var(--text-muted)' }}>
              {stepMeta.nightPrompt}
            </div>
          )}
          <div className="text-xs" style={{ color: 'var(--text-muted)' }}>
            记住情报后请静候倒计时结束，自动进入下一角色回合
          </div>
        </div>
      );
    }

    // 独狼偷看 1 张中央底牌
    if (currentStepRole === 'werewolf' && canUseLoneWolfPeek) {
      return (
        <div
          className="rounded-2xl border p-4 space-y-3"
          style={{ borderColor: 'var(--accent-danger)', background: 'var(--bg-elevated)' }}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-base" style={{ color: 'var(--accent-danger)' }}>
              独狼福利：偷看 1 张中央底牌
            </span>
            <RoleBadge role="werewolf" />
          </div>
          <div className="text-xs leading-relaxed" style={{ color: 'var(--text-muted)' }}>
            场上没有其他初始狼人，你可以点击任意 1 张中央底牌确认不在场上的身份（便于天亮悍跳）
          </div>
          <div className="grid grid-cols-3 gap-2">
            {CENTER_INDICES.map((idx) => (
              <button
                key={idx}
                type="button"
                onClick={() =>
                  onAction('night-action', {
                    kind: 'werewolf-peek-center',
                    centerIndex: idx
                  })
                }
                className="flex min-h-14 flex-col items-center justify-center rounded-xl border p-2 text-sm transition active:scale-95"
                style={{
                  borderColor: 'var(--border-strong)',
                  background: 'var(--bg-surface)'
                }}
              >
                <Eye className="mb-1 h-4 w-4" style={{ color: 'var(--accent-danger)' }} />
                <span>底牌 {idx + 1}</span>
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={() => onAction('night-action', { kind: 'skip' })}
            className="w-full min-h-10 rounded-xl border text-xs transition active:scale-98"
            style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-muted)' }}
          >
            放弃查看（跳过）
          </button>
        </div>
      );
    }

    // 预言家：查 1 名玩家 或 查 2 张中央底牌
    if (currentStepRole === 'seer') {
      return (
        <div
          className="rounded-2xl border p-4 space-y-3"
          style={{ borderColor: 'var(--accent-primary)', background: 'var(--bg-elevated)' }}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-base" style={{ color: 'var(--accent-primary)' }}>
              预言家醒来 · 选择查验目标
            </span>
            <RoleBadge role="seer" />
          </div>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => {
                setSeerMode('player');
                setSelectedCenterIndices([]);
              }}
              className="min-h-10 rounded-xl border px-3 text-xs transition"
              style={{
                borderColor:
                  seerMode === 'player' ? 'var(--accent-primary)' : 'var(--border-subtle)',
                background:
                  seerMode === 'player'
                    ? 'color-mix(in srgb, var(--accent-primary) 15%, var(--bg-surface))'
                    : 'var(--bg-surface)',
                color: seerMode === 'player' ? 'var(--accent-primary)' : 'var(--text-muted)'
              }}
            >
              查验 1 名玩家
            </button>
            <button
              type="button"
              onClick={() => setSeerMode('center')}
              className="min-h-10 rounded-xl border px-3 text-xs transition"
              style={{
                borderColor:
                  seerMode === 'center' ? 'var(--accent-primary)' : 'var(--border-subtle)',
                background:
                  seerMode === 'center'
                    ? 'color-mix(in srgb, var(--accent-primary) 15%, var(--bg-surface))'
                    : 'var(--bg-surface)',
                color: seerMode === 'center' ? 'var(--accent-primary)' : 'var(--text-muted)'
              }}
            >
              查验 2 张中央底牌
            </button>
          </div>

          {seerMode === 'player' ? (
            <div className="grid grid-cols-2 gap-2">
              {otherPlayers.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() =>
                    onAction('night-action', {
                      kind: 'seer-peek-player',
                      targetPlayerId: p.id
                    })
                  }
                  className="flex min-h-12 items-center gap-2 rounded-xl border px-3 py-2 text-left text-sm transition active:scale-95"
                  style={{ borderColor: 'var(--border-subtle)', background: 'var(--bg-surface)' }}
                >
                  <UserAvatar
                    avatar={p.avatar}
                    userId={p.userId}
                    alt={p.name}
                    inline
                    className="h-5 w-5 rounded-full text-xs"
                  />
                  <span className="truncate">{p.name}</span>
                </button>
              ))}
            </div>
          ) : (
            <div className="space-y-2.5">
              <div className="grid grid-cols-3 gap-2">
                {CENTER_INDICES.map((idx) => {
                  const active = selectedCenterIndices.includes(idx);
                  return (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => {
                        setSelectedCenterIndices((prev) => {
                          if (prev.includes(idx)) return prev.filter((x) => x !== idx);
                          if (prev.length >= 2) return [prev[1]!, idx];
                          return [...prev, idx];
                        });
                      }}
                      className="flex min-h-14 flex-col items-center justify-center rounded-xl border p-2 text-sm transition active:scale-95"
                      style={{
                        borderColor: active ? 'var(--accent-primary)' : 'var(--border-subtle)',
                        background: active
                          ? 'color-mix(in srgb, var(--accent-primary) 15%, var(--bg-surface))'
                          : 'var(--bg-surface)'
                      }}
                    >
                      <span>底牌 {idx + 1}</span>
                      {active && (
                        <span className="text-xs" style={{ color: 'var(--accent-primary)' }}>
                          已选
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
              <button
                type="button"
                disabled={selectedCenterIndices.length !== 2}
                onClick={() => {
                  if (selectedCenterIndices.length !== 2) return;
                  onAction('night-action', {
                    kind: 'seer-peek-center',
                    centerIndices: [selectedCenterIndices[0]!, selectedCenterIndices[1]!]
                  });
                }}
                className="w-full min-h-11 rounded-xl text-sm transition active:scale-98 disabled:opacity-40"
                style={{ background: 'var(--accent-primary)', color: 'var(--text-inverse)' }}
              >
                确认查验这 2 张底牌
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={() => onAction('night-action', { kind: 'skip' })}
            className="w-full min-h-10 rounded-xl border text-xs transition active:scale-98"
            style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-muted)' }}
          >
            跳过查验
          </button>
        </div>
      );
    }

    // 强盗：选择 1 名其他玩家交换并查看新身份
    if (currentStepRole === 'robber') {
      return (
        <div
          className="rounded-2xl border p-4 space-y-3"
          style={{ borderColor: 'var(--accent-primary)', background: 'var(--bg-elevated)' }}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-base" style={{ color: 'var(--accent-primary)' }}>
              强盗醒来 · 偷换身份牌
            </span>
            <RoleBadge role="robber" />
          </div>
          <div className="text-xs leading-relaxed" style={{ color: 'var(--text-muted)' }}>
            点击 1
            名玩家与其交换底牌，你会立刻看到换来的新身份（如果换到狼人或皮匠，天亮后按新身份结算）
          </div>
          <div className="grid grid-cols-2 gap-2">
            {otherPlayers.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() =>
                  onAction('night-action', {
                    kind: 'robber-swap',
                    targetPlayerId: p.id
                  })
                }
                className="flex min-h-12 items-center gap-2 rounded-xl border px-3 py-2 text-left text-sm transition active:scale-95"
                style={{ borderColor: 'var(--border-subtle)', background: 'var(--bg-surface)' }}
              >
                <UserAvatar
                  avatar={p.avatar}
                  userId={p.userId}
                  alt={p.name}
                  inline
                  className="h-5 w-5 rounded-full text-xs"
                />
                <span className="truncate">{p.name}</span>
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={() => onAction('night-action', { kind: 'skip' })}
            className="w-full min-h-10 rounded-xl border text-xs transition active:scale-98"
            style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-muted)' }}
          >
            不换牌（跳过）
          </button>
        </div>
      );
    }

    // 捣蛋鬼：选择 2 名其他玩家互换底牌
    if (currentStepRole === 'troublemaker') {
      return (
        <div
          className="rounded-2xl border p-4 space-y-3"
          style={{ borderColor: 'var(--accent-primary)', background: 'var(--bg-elevated)' }}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-base" style={{ color: 'var(--accent-primary)' }}>
              捣蛋鬼醒来 · 秘密互换两人
            </span>
            <RoleBadge role="troublemaker" />
          </div>
          <div className="text-xs leading-relaxed" style={{ color: 'var(--text-muted)' }}>
            点选 2 名其他玩家秘密交换他们的底牌（已选 {selectedTroublemakerIds.length}/2）
          </div>
          <div className="grid grid-cols-2 gap-2">
            {otherPlayers.map((p) => {
              const active = selectedTroublemakerIds.includes(p.id);
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => {
                    setSelectedTroublemakerIds((prev) => {
                      if (prev.includes(p.id)) return prev.filter((id) => id !== p.id);
                      if (prev.length >= 2) return [prev[1]!, p.id];
                      return [...prev, p.id];
                    });
                  }}
                  className="flex min-h-12 items-center justify-between gap-2 rounded-xl border px-3 py-2 text-left text-sm transition active:scale-95"
                  style={{
                    borderColor: active ? 'var(--accent-primary)' : 'var(--border-subtle)',
                    background: active
                      ? 'color-mix(in srgb, var(--accent-primary) 15%, var(--bg-surface))'
                      : 'var(--bg-surface)'
                  }}
                >
                  <span className="flex min-w-0 items-center gap-2">
                    <UserAvatar
                      avatar={p.avatar}
                      userId={p.userId}
                      alt={p.name}
                      inline
                      className="h-5 w-5 rounded-full text-xs"
                    />
                    <span className="truncate">{p.name}</span>
                  </span>
                  {active && (
                    <Check
                      className="h-4 w-4 shrink-0"
                      style={{ color: 'var(--accent-primary)' }}
                    />
                  )}
                </button>
              );
            })}
          </div>
          <button
            type="button"
            disabled={selectedTroublemakerIds.length !== 2}
            onClick={() => {
              if (selectedTroublemakerIds.length !== 2) return;
              onAction('night-action', {
                kind: 'troublemaker-swap',
                targetPlayerIds: [selectedTroublemakerIds[0]!, selectedTroublemakerIds[1]!]
              });
            }}
            className="w-full min-h-11 rounded-xl text-sm transition active:scale-98 disabled:opacity-40"
            style={{ background: 'var(--accent-primary)', color: 'var(--text-inverse)' }}
          >
            确认互换这 2 位玩家底牌
          </button>
          <button
            type="button"
            onClick={() => onAction('night-action', { kind: 'skip' })}
            className="w-full min-h-10 rounded-xl border text-xs transition active:scale-98"
            style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-muted)' }}
          >
            保持原样（跳过）
          </button>
        </div>
      );
    }

    // 酒鬼：必须盲选 1 张中央底牌互换（不可跳过）
    if (currentStepRole === 'drunk') {
      return (
        <div
          className="rounded-2xl border p-4 space-y-3"
          style={{ borderColor: 'var(--accent-gold)', background: 'var(--bg-elevated)' }}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-base" style={{ color: 'var(--accent-gold)' }}>
              酒鬼醒来 · 必须盲换中央底牌
            </span>
            <RoleBadge role="drunk" />
          </div>
          <div className="text-xs leading-relaxed" style={{ color: 'var(--text-muted)' }}>
            你必须选择 1 张中央底牌与自己交换且不知新牌内容（若倒计时结束未选，系统将随机代你换 1
            张）
          </div>
          <div className="grid grid-cols-3 gap-2">
            {CENTER_INDICES.map((idx) => (
              <button
                key={idx}
                type="button"
                onClick={() =>
                  onAction('night-action', {
                    kind: 'drunk-swap-center',
                    centerIndex: idx
                  })
                }
                className="flex min-h-14 flex-col items-center justify-center rounded-xl border p-2 text-sm transition active:scale-95"
                style={{
                  borderColor: 'var(--border-strong)',
                  background: 'var(--bg-surface)'
                }}
              >
                <Shuffle className="mb-1 h-4 w-4" style={{ color: 'var(--accent-gold)' }} />
                <span>底牌 {idx + 1}</span>
              </button>
            ))}
          </div>
        </div>
      );
    }

    return null;
  };

  const summary = state.revealedSummary;

  return (
    <div className="space-y-4 short-landscape:space-y-3">
      {/* 顶部状态栏 */}
      <div className="cyber-card flex flex-wrap items-center justify-between gap-2 rounded-2xl px-4 py-3 short-landscape:py-2 text-sm">
        <div className="flex flex-wrap items-center gap-2">
          <span
            className="inline-flex items-center gap-1 rounded-lg px-2.5 py-0.5 text-xs"
            style={{
              background: 'color-mix(in srgb, var(--accent-primary) 16%, transparent)',
              color: 'var(--accent-primary)'
            }}
          >
            {state.stage === 'night' ? (
              <Moon className="h-3.5 w-3.5" />
            ) : state.stage === 'finished' ? (
              <Award className="h-3.5 w-3.5" />
            ) : (
              <Sun className="h-3.5 w-3.5" />
            )}
            <span>{stageLabel}</span>
          </span>
          <span className="text-xs" style={{ color: 'var(--text-muted)' }}>
            {presetLabel} · {players.length} 人 + 3 张中央底牌
          </span>
        </div>

        <button
          type="button"
          onClick={() => setGuideOpen(true)}
          className="inline-flex min-h-8 items-center gap-1 rounded-full border px-3 py-1 text-xs transition active:scale-95"
          style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
        >
          <HelpCircle className="h-3.5 w-3.5" style={{ color: 'var(--accent-primary)' }} />
          <span>角色与牌池速查</span>
        </button>
      </div>

      {/* 非结束态布局：左侧防窥底牌 + 右侧阶段主交互 */}
      {state.stage !== 'finished' && (
        <div className="grid grid-cols-1 gap-4 short-landscape:grid-cols-[minmax(210px,0.85fr)_minmax(0,1.35fr)] short-landscape:gap-3 short-landscape:items-start xl:grid-cols-[minmax(270px,0.85fr)_minmax(0,1.35fr)] xl:items-start">
          <div className="space-y-3">
            <SecretCard
              title="你的初始底牌（可能已被换走）"
              secretText={myInitialMeta ? myInitialMeta.name : null}
              emptyPlaceholder="等待发牌"
              secretSubtitle={myInitialMeta ? `阵营：${teamLabel(myInitialMeta.team)}` : undefined}
            />

            {(state.stage === 'discussion' || state.stage === 'voting') &&
              renderPrivateInsightCard()}
          </div>

          <div className="min-w-0 space-y-4">
            {/* 阶段 1：确认初始身份 */}
            {state.stage === 'role-reveal' && (
              <div className="cyber-card-glow rounded-3xl p-4 xs:p-5 short-landscape:rounded-2xl short-landscape:p-3.5 space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-base">
                    <Shield className="h-4 w-4" style={{ color: 'var(--accent-primary)' }} />
                    <span>请先长按左侧底牌记住初始身份</span>
                  </div>
                  <span className="text-xs" style={{ color: 'var(--text-muted)' }}>
                    已就绪 {state.readyForNightIds.length}/{players.length}
                  </span>
                </div>

                <div className="space-y-2">
                  <div className="text-xs" style={{ color: 'var(--text-muted)' }}>
                    本局公开牌池（其中随机 3 张面朝下置于桌面中央底牌区）
                  </div>
                  {renderDeckChips()}
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {players.map((p) => {
                    const ready = state.readyForNightIds.includes(p.id);
                    return (
                      <span
                        key={p.id}
                        className="inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs"
                        style={{
                          borderColor: ready ? 'var(--accent-success)' : 'var(--border-subtle)',
                          background: ready
                            ? 'color-mix(in srgb, var(--accent-success) 13%, transparent)'
                            : 'var(--bg-elevated)',
                          color: ready ? 'var(--accent-success)' : 'var(--text-muted)'
                        }}
                      >
                        <UserAvatar
                          avatar={p.avatar}
                          userId={p.userId}
                          alt={p.name}
                          inline
                          className="h-4 w-4 rounded-full text-xs"
                        />
                        <span>{p.name}</span>
                        {ready && <Check className="h-3 w-3" />}
                      </span>
                    );
                  })}
                </div>

                {/* 语音法官引导条：优先引导房主开启公放，避免多端同时发声 */}
                {isAdmin && !audioEnabled && (
                  <div
                    className="flex flex-wrap items-center justify-between gap-2.5 rounded-2xl border px-3.5 py-2.5"
                    style={{
                      borderColor: 'var(--accent-gold)',
                      background: 'color-mix(in srgb, var(--accent-gold) 12%, var(--bg-elevated))'
                    }}
                  >
                    <div className="flex min-w-0 items-center gap-2 text-xs">
                      <Volume2
                        className="h-4 w-4 shrink-0"
                        style={{ color: 'var(--accent-gold)' }}
                      />
                      <span className="leading-relaxed" style={{ color: 'var(--text-primary)' }}>
                        建议由本机作为公放端开启语音法官，入夜后自动播报各角色睁闭眼口令
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={handleEnableJudgeVoice}
                      className="inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-full px-3 py-1 text-xs transition active:scale-95"
                      style={{
                        background: 'var(--accent-gold)',
                        color: 'var(--text-inverse)'
                      }}
                    >
                      <Play className="h-3.5 w-3.5" />
                      <span>开启并试听法官</span>
                    </button>
                  </div>
                )}

                {audioEnabled && (
                  <div
                    className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border px-3.5 py-2 text-xs"
                    style={{
                      borderColor: 'var(--border-glow)',
                      background:
                        'color-mix(in srgb, var(--accent-primary) 10%, var(--bg-elevated))'
                    }}
                  >
                    <span className="inline-flex items-center gap-1.5">
                      <Volume2
                        className="h-3.5 w-3.5 shrink-0"
                        style={{ color: 'var(--accent-primary)' }}
                      />
                      <span>
                        {voiceEnabled
                          ? '本机公放语音法官已就绪，其余玩家保持静音即可'
                          : '本机已开启音效（语音法官已关闭，可在顶栏声音按钮中开启）'}
                      </span>
                    </span>
                    {voiceEnabled && (
                      <button
                        type="button"
                        onClick={handleEnableJudgeVoice}
                        className="inline-flex min-h-8 shrink-0 items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs transition active:scale-95"
                        style={{
                          borderColor: 'var(--border-subtle)',
                          background: 'var(--bg-elevated)',
                          color: 'var(--accent-primary)'
                        }}
                      >
                        <Play className="h-3 w-3" />
                        <span>试听</span>
                      </button>
                    )}
                  </div>
                )}

                <div className="flex flex-col gap-2 sm:flex-row">
                  <button
                    type="button"
                    disabled={state.readyForNightIds.includes(selfPlayerId)}
                    onClick={() => onAction('confirm-ready-night')}
                    className="flex min-h-11 flex-1 items-center justify-center gap-2 rounded-2xl py-2.5 text-sm transition active:scale-98 disabled:opacity-50"
                    style={{ background: 'var(--accent-primary)', color: 'var(--text-inverse)' }}
                  >
                    <Check className="h-4 w-4" />
                    <span>
                      {state.readyForNightIds.includes(selfPlayerId)
                        ? '已确认，等待其他玩家...'
                        : '我已记住底牌，准备入夜'}
                    </span>
                  </button>

                  {isAdmin && (
                    <button
                      type="button"
                      onClick={() => onAction('start-night')}
                      className="flex min-h-11 items-center justify-center gap-1.5 rounded-2xl border px-4 py-2.5 text-sm transition active:scale-98"
                      style={{
                        borderColor: 'var(--border-subtle)',
                        background: 'var(--bg-elevated)'
                      }}
                    >
                      <Moon className="h-4 w-4" style={{ color: 'var(--accent-gold)' }} />
                      <span>立即入夜</span>
                    </button>
                  )}
                </div>
              </div>
            )}

            {/* 阶段 2：分步骤静默夜晚 */}
            {state.stage === 'night' && (
              <div className="cyber-card-glow rounded-3xl p-4 xs:p-5 short-landscape:rounded-2xl short-landscape:p-3.5 space-y-4">
                <div className="space-y-2">
                  <OnuwNightCountdown
                    serverNow={state.serverNow}
                    stepEndsAt={state.nightProgress.stepEndsAt}
                    totalSeconds={state.config.nightStepSeconds}
                    roleLabel={`第 ${state.nightProgress.currentStepIndex + 1}/${state.nightProgress.steps.length} 步：${
                      state.nightProgress.currentStepRole
                        ? ONUW_ROLE_META[state.nightProgress.currentStepRole].name
                        : '唤醒'
                    }`}
                    isMyTurn={state.nightProgress.isMyTurn}
                  />

                  {/* 夜晚唤醒顺序胶囊 */}
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    <div className="flex flex-wrap gap-1.5">
                      {state.nightProgress.steps.map((role, idx) => {
                        const active = idx === state.nightProgress.currentStepIndex;
                        const done = idx < state.nightProgress.currentStepIndex;
                        return (
                          <span
                            key={role}
                            className="rounded-full border px-2.5 py-0.5 text-xs"
                            style={{
                              borderColor: active
                                ? 'var(--accent-gold)'
                                : done
                                  ? 'var(--accent-success)'
                                  : 'var(--border-subtle)',
                              background: active
                                ? 'color-mix(in srgb, var(--accent-gold) 16%, transparent)'
                                : 'var(--bg-elevated)',
                              color: active
                                ? 'var(--accent-gold)'
                                : done
                                  ? 'var(--accent-success)'
                                  : 'var(--text-muted)'
                            }}
                          >
                            {idx + 1}. {ONUW_ROLE_META[role].name}
                          </span>
                        );
                      })}
                    </div>

                    {audioEnabled && voiceEnabled && state.nightProgress.currentStepRole && (
                      <button
                        type="button"
                        onClick={handleReplayCurrentNightPrompt}
                        className="inline-flex min-h-8 shrink-0 items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs transition active:scale-95"
                        style={{
                          borderColor: 'var(--border-subtle)',
                          background: 'var(--bg-elevated)',
                          color: 'var(--accent-primary)'
                        }}
                      >
                        <Volume2 className="h-3.5 w-3.5" />
                        <span>重播口令</span>
                      </button>
                    )}
                  </div>
                </div>

                {renderNightActionPanel()}
              </div>
            )}

            {/* 阶段 3：白天讨论 */}
            {state.stage === 'discussion' && (
              <div className="cyber-card-glow rounded-3xl p-4 xs:p-5 short-landscape:rounded-2xl short-landscape:p-3.5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-base">
                    <Sun className="h-4 w-4" style={{ color: 'var(--accent-gold)' }} />
                    <span>天亮了 · 自由讨论推理</span>
                  </div>
                  <OnuwDiscussionCountdown
                    serverNow={state.serverNow}
                    discussionEndsAt={state.discussionEndsAt}
                  />
                </div>

                {/* 桌面 3 张中央底牌区 */}
                <div
                  className="rounded-2xl border p-3.5 space-y-2"
                  style={{ borderColor: 'var(--border-subtle)', background: 'var(--bg-elevated)' }}
                >
                  <div
                    className="flex items-center justify-between text-xs"
                    style={{ color: 'var(--text-muted)' }}
                  >
                    <span>桌面中央底牌区（3 张未知身份）</span>
                    <span>全员无出局，仅投一轮</span>
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    {CENTER_INDICES.map((idx) => (
                      <div
                        key={idx}
                        className="flex min-h-14 flex-col items-center justify-center rounded-xl border border-dashed p-2 text-xs"
                        style={{
                          borderColor: 'var(--border-strong)',
                          background: 'var(--bg-surface)',
                          color: 'var(--text-muted)'
                        }}
                      >
                        <ShieldAlert
                          className="mb-1 h-4 w-4"
                          style={{ color: 'var(--accent-primary)' }}
                        />
                        <span>中央底牌 {idx + 1}</span>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <div className="text-xs" style={{ color: 'var(--text-muted)' }}>
                    本局公开牌池
                  </div>
                  {renderDeckChips()}
                </div>

                {/* 可选身份宣称区（不校验真假，不影响准备状态或倒计时） */}
                <div
                  className="rounded-2xl border p-3.5 space-y-2.5"
                  style={{ borderColor: 'var(--border-subtle)', background: 'var(--bg-elevated)' }}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span style={{ color: 'var(--accent-gold)' }}>
                      身份宣称区（可选 · 均标明「自称」）
                    </span>
                    <span style={{ color: 'var(--text-muted)' }}>投票开始后冻结，不校验真假</span>
                  </div>

                  {state.myInitialRole ? (
                    <div className="flex flex-wrap gap-1.5">
                      {uniqueDeckRoles.map((role) => {
                        const picked = state.claimsByPlayer?.[selfPlayerId] === role;
                        return (
                          <button
                            key={`claim-${role}`}
                            type="button"
                            onClick={() => onAction('submit-claim', { claim: role })}
                            className="min-h-9 rounded-xl border px-2.5 py-1 text-xs transition"
                            style={{
                              borderColor: picked ? 'var(--accent-gold)' : 'var(--border-subtle)',
                              background: picked
                                ? 'color-mix(in srgb, var(--accent-gold) 18%, var(--bg-surface))'
                                : 'var(--bg-surface)',
                              color: picked ? 'var(--accent-gold)' : 'var(--text-primary)'
                            }}
                          >
                            自称 {ONUW_ROLE_META[role].name}
                          </button>
                        );
                      })}
                      <button
                        type="button"
                        onClick={() => onAction('submit-claim', { claim: 'refuse' })}
                        className="min-h-9 rounded-xl border px-2.5 py-1 text-xs transition"
                        style={{
                          borderColor:
                            state.claimsByPlayer?.[selfPlayerId] === 'refuse'
                              ? 'var(--accent-secondary)'
                              : 'var(--border-subtle)',
                          background:
                            state.claimsByPlayer?.[selfPlayerId] === 'refuse'
                              ? 'color-mix(in srgb, var(--accent-secondary) 16%, var(--bg-surface))'
                              : 'var(--bg-surface)'
                        }}
                      >
                        拒绝透露
                      </button>
                    </div>
                  ) : (
                    <div className="text-xs" style={{ color: 'var(--text-muted)' }}>
                      当前为旁观视角，仅可查看白天身份宣称记录
                    </div>
                  )}

                  {state.claimHistory && state.claimHistory.length > 0 && (
                    <div
                      className="space-y-1.5 pt-1 border-t"
                      style={{ borderColor: 'var(--border-subtle)' }}
                    >
                      <div className="text-xs" style={{ color: 'var(--text-muted)' }}>
                        宣称与改口顺序（{state.claimHistory.length} 条）
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {state.claimHistory.map((entry) => {
                          const p = playerMap.get(entry.playerId);
                          return (
                            <span
                              key={entry.seq}
                              className="rounded-lg border px-2 py-0.5 text-xs"
                              style={{
                                borderColor: 'var(--border-subtle)',
                                background: 'var(--bg-surface)'
                              }}
                            >
                              #{entry.seq} {p?.name ?? entry.playerId} ·{' '}
                              {formatClaimLabel(entry.claim)}
                            </span>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>

                <div className="space-y-2">
                  <div
                    className="flex items-center justify-between text-xs"
                    style={{ color: 'var(--text-muted)' }}
                  >
                    <span>准备投票进度</span>
                    <span>
                      {state.voteReadyPlayerIds.length}/{players.length} 人已准备好
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {players.map((p) => {
                      const ready = state.voteReadyPlayerIds.includes(p.id);
                      return (
                        <span
                          key={p.id}
                          className="inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs"
                          style={{
                            borderColor: ready ? 'var(--accent-primary)' : 'var(--border-subtle)',
                            color: ready ? 'var(--accent-primary)' : 'var(--text-muted)'
                          }}
                        >
                          <UserAvatar
                            avatar={p.avatar}
                            userId={p.userId}
                            alt={p.name}
                            inline
                            className="h-4 w-4 rounded-full text-xs"
                          />
                          <span>{p.name}</span>
                          {ready && <Check className="h-3 w-3" />}
                        </span>
                      );
                    })}
                  </div>
                </div>

                <div className="flex flex-col gap-2 sm:flex-row">
                  <button
                    type="button"
                    onClick={() => onAction('toggle-vote-ready')}
                    className="flex min-h-11 flex-1 items-center justify-center gap-2 rounded-2xl py-2.5 text-sm transition active:scale-98"
                    style={{
                      background: state.voteReadyPlayerIds.includes(selfPlayerId)
                        ? 'var(--bg-elevated)'
                        : 'var(--accent-primary)',
                      color: state.voteReadyPlayerIds.includes(selfPlayerId)
                        ? 'var(--text-primary)'
                        : 'var(--text-inverse)',
                      border: state.voteReadyPlayerIds.includes(selfPlayerId)
                        ? '1px solid var(--accent-primary)'
                        : 'none'
                    }}
                  >
                    <Vote className="h-4 w-4" />
                    <span>
                      {state.voteReadyPlayerIds.includes(selfPlayerId)
                        ? '已准备好投票（点击取消）'
                        : '讨论充分，我已准备好投票'}
                    </span>
                  </button>

                  {isAdmin && (
                    <button
                      type="button"
                      onClick={() => onAction('start-voting')}
                      className="flex min-h-11 items-center justify-center gap-1.5 rounded-2xl border px-4 py-2.5 text-sm transition active:scale-98"
                      style={{
                        borderColor: 'var(--border-subtle)',
                        background: 'var(--bg-elevated)'
                      }}
                    >
                      <Play className="h-4 w-4" style={{ color: 'var(--accent-gold)' }} />
                      <span>立即开始投票</span>
                    </button>
                  )}
                </div>
              </div>
            )}

            {/* 阶段 4：同步投票 */}
            {state.stage === 'voting' && (
              <div className="cyber-card-glow rounded-3xl p-4 xs:p-5 short-landscape:rounded-2xl short-landscape:p-3.5 space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-base">
                    <Vote className="h-4 w-4" style={{ color: 'var(--accent-danger)' }} />
                    <span>终极一票 · 选出嫌疑人</span>
                  </div>
                  <span className="text-xs" style={{ color: 'var(--text-muted)' }}>
                    已投票 {state.votedPlayerIds.length}/{players.length}
                  </span>
                </div>

                <div
                  className="rounded-xl border px-3 py-2 text-xs leading-relaxed"
                  style={{
                    borderColor: 'var(--border-subtle)',
                    background: 'var(--bg-elevated)',
                    color: 'var(--text-muted)'
                  }}
                >
                  规则提示：每人仅 1 票且不能投自己；最高票（≥2
                  票）玩家出局（平票同出局）；若每人各得 1 票则平安无人出局
                </div>

                {state.myVoteTargetId ? (
                  <div
                    className="rounded-2xl border p-4 text-center space-y-1"
                    style={{
                      borderColor: 'var(--accent-success)',
                      background:
                        'color-mix(in srgb, var(--accent-success) 10%, var(--bg-elevated))'
                    }}
                  >
                    <div className="text-sm" style={{ color: 'var(--accent-success)' }}>
                      你已投票给：
                      {playerMap.get(state.myVoteTargetId)?.name ?? state.myVoteTargetId}
                    </div>
                    <div className="text-xs" style={{ color: 'var(--text-muted)' }}>
                      等待其余玩家完成投票后自动揭晓真相
                    </div>
                  </div>
                ) : (
                  <div className="space-y-3">
                    <div className="grid grid-cols-2 gap-2">
                      {otherPlayers.map((p) => {
                        const selected = voteDraftId === p.id;
                        return (
                          <button
                            key={p.id}
                            type="button"
                            onClick={() => setVoteDraftId(p.id)}
                            className="flex min-h-12 items-center justify-between gap-2 rounded-xl border px-3 py-2 text-left text-sm transition active:scale-95"
                            style={{
                              borderColor: selected
                                ? 'var(--accent-danger)'
                                : 'var(--border-subtle)',
                              background: selected
                                ? 'color-mix(in srgb, var(--accent-danger) 14%, var(--bg-elevated))'
                                : 'var(--bg-elevated)'
                            }}
                          >
                            <span className="flex min-w-0 items-center gap-2">
                              <UserAvatar
                                avatar={p.avatar}
                                userId={p.userId}
                                alt={p.name}
                                inline
                                className="h-5 w-5 rounded-full text-xs"
                              />
                              <span className="truncate">{p.name}</span>
                            </span>
                            {selected && (
                              <Check
                                className="h-4 w-4 shrink-0"
                                style={{ color: 'var(--accent-danger)' }}
                              />
                            )}
                          </button>
                        );
                      })}
                    </div>

                    <button
                      type="button"
                      disabled={!voteDraftId}
                      onClick={() => {
                        if (!voteDraftId) return;
                        onAction('submit-vote', { targetPlayerId: voteDraftId });
                      }}
                      className="w-full min-h-11 rounded-2xl text-sm transition active:scale-98 disabled:opacity-40"
                      style={{ background: 'var(--accent-danger)', color: 'var(--text-on-danger)' }}
                    >
                      {voteDraftId
                        ? `确认投给 ${playerMap.get(voteDraftId)?.name ?? ''}`
                        : '请先点选 1 名玩家'}
                    </button>
                  </div>
                )}

                {state.claimHistory && state.claimHistory.length > 0 && (
                  <div
                    className="rounded-2xl border p-3 space-y-1.5 text-xs"
                    style={{
                      borderColor: 'var(--border-subtle)',
                      background: 'var(--bg-elevated)'
                    }}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span style={{ color: 'var(--accent-gold)' }}>
                        已冻结的白天身份宣称（仅作参考）
                      </span>
                      <span style={{ color: 'var(--text-muted)' }}>投票阶段不可修改</span>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {state.claimHistory.map((entry) => {
                        const p = playerMap.get(entry.playerId);
                        return (
                          <span
                            key={`frozen-${entry.seq}`}
                            className="rounded-lg border px-2 py-0.5"
                            style={{
                              borderColor: 'var(--border-subtle)',
                              background: 'var(--bg-surface)',
                              color: 'var(--text-primary)'
                            }}
                          >
                            #{entry.seq} {p?.name ?? '玩家'} · {formatClaimLabel(entry.claim)}
                          </span>
                        );
                      })}
                    </div>
                  </div>
                )}

                <div className="flex flex-wrap gap-1.5">
                  {players.map((p) => {
                    const voted = state.votedPlayerIds.includes(p.id);
                    return (
                      <span
                        key={p.id}
                        className="inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs"
                        style={{
                          borderColor: voted ? 'var(--accent-success)' : 'var(--border-subtle)',
                          color: voted ? 'var(--accent-success)' : 'var(--text-muted)'
                        }}
                      >
                        <UserAvatar
                          avatar={p.avatar}
                          userId={p.userId}
                          alt={p.name}
                          inline
                          className="h-4 w-4 rounded-full text-xs"
                        />
                        <span>{p.name}</span>
                        {voted && <Check className="h-3 w-3" />}
                      </span>
                    );
                  })}
                </div>

                {isAdmin && (
                  <button
                    type="button"
                    disabled={state.votedPlayerIds.length === 0}
                    onClick={() => onAction('finalize-voting')}
                    className="w-full min-h-11 rounded-2xl border text-sm transition active:scale-98 disabled:opacity-40"
                    style={{
                      borderColor: 'var(--border-subtle)',
                      background: 'var(--bg-elevated)'
                    }}
                  >
                    房主提前结束并立即结算
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* 阶段 5：真相揭晓与 AI 复盘 */}
      {state.stage === 'finished' && summary && (
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          className="space-y-4"
        >
          {/* 胜负横幅 */}
          <div
            className="cyber-card-glow gilded-corner-frame rounded-3xl p-5 text-center space-y-2"
            style={{
              borderColor:
                summary.winningTeams.length > 0
                  ? teamColor(summary.winningTeams[0]!)
                  : 'var(--border-strong)'
            }}
          >
            <div className="flex flex-wrap items-center justify-center gap-2">
              {summary.winningTeams.length === 0 ? (
                <span className="text-xl" style={{ color: 'var(--accent-danger)' }}>
                  全员皆输
                </span>
              ) : (
                summary.winningTeams.map((team) => (
                  <span
                    key={team}
                    className="rounded-full px-3.5 py-1 text-base"
                    style={{
                      background: `color-mix(in srgb, ${teamColor(team)} 18%, transparent)`,
                      color: teamColor(team)
                    }}
                  >
                    {teamLabel(team)}获胜
                  </span>
                ))
              )}
            </div>
            <p className="text-sm leading-relaxed" style={{ color: 'var(--text-primary)' }}>
              {summary.winReason}
            </p>
          </div>

          {/* AI 夜晚复盘战报 */}
          {(summary.aiRecap.status !== 'idle' || summary.aiRecap.text) && (
            <div className="cyber-card rounded-3xl p-4 xs:p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div
                  className="flex items-center gap-2 text-base"
                  style={{ color: 'var(--accent-gold)' }}
                >
                  <Sparkles className="h-4 w-4" />
                  <span>AI 夜晚复盘战报</span>
                  {summary.aiRecap.origin && (
                    <span
                      className="rounded-full border px-2 py-0.5 text-xs"
                      style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-muted)' }}
                    >
                      {summary.aiRecap.origin === 'ai' ? 'AI 说书人' : '本地战报'}
                    </span>
                  )}
                </div>

                {isAdmin && summary.aiRecap.status !== 'generating' && (
                  <button
                    type="button"
                    onClick={() => onAction('regenerate-recap')}
                    className="inline-flex min-h-8 items-center gap-1 rounded-xl border px-3 py-1 text-xs transition active:scale-95"
                    style={{
                      borderColor: 'var(--border-subtle)',
                      background: 'var(--bg-elevated)'
                    }}
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    <span>重新生成</span>
                  </button>
                )}
              </div>

              {summary.aiRecap.status === 'generating' ? (
                <div
                  className="flex items-center gap-2 rounded-2xl border border-dashed p-3.5 text-sm"
                  style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-muted)' }}
                >
                  <RotateCw
                    className="h-4 w-4 animate-spin"
                    style={{ color: 'var(--accent-gold)' }}
                  />
                  <span>说书人正在梳理今晚的换牌因果链...</span>
                </div>
              ) : (
                <div
                  className="whitespace-pre-line rounded-2xl border p-3.5 text-sm leading-relaxed"
                  style={{ borderColor: 'var(--border-subtle)', background: 'var(--bg-elevated)' }}
                >
                  {summary.aiRecap.text}
                </div>
              )}
            </div>
          )}

          {/* 中央底牌对比 */}
          <div className="cyber-card rounded-3xl p-4 xs:p-5 space-y-3">
            <div className="flex items-center gap-2 text-base">
              <Shuffle className="h-4 w-4" style={{ color: 'var(--accent-primary)' }} />
              <span>桌面 3 张中央底牌揭晓</span>
            </div>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
              {CENTER_INDICES.map((idx) => {
                const initRole = summary.initialCenterRoles[idx]!;
                const finalRole = summary.currentCenterRoles[idx]!;
                const changed = initRole !== finalRole;
                return (
                  <div
                    key={idx}
                    className="rounded-2xl border p-3 space-y-1.5"
                    style={{
                      borderColor: 'var(--border-subtle)',
                      background: 'var(--bg-elevated)'
                    }}
                  >
                    <div className="text-xs" style={{ color: 'var(--text-muted)' }}>
                      中央底牌 {idx + 1}
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <RoleBadge role={initRole} />
                      {changed && (
                        <>
                          <ArrowRight
                            className="h-3.5 w-3.5"
                            style={{ color: 'var(--text-muted)' }}
                          />
                          <RoleBadge role={finalRole} />
                        </>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* 全员身份变化与投票结算明细 */}
          <div className="cyber-card rounded-3xl p-4 xs:p-5 space-y-3">
            <div className="flex items-center gap-2 text-base">
              <Users className="h-4 w-4" style={{ color: 'var(--accent-primary)' }} />
              <span>全员身份变化与得票明细</span>
            </div>
            <div className="space-y-2">
              {Object.keys(summary.initialRoles).map((pid) => {
                const p = playerMap.get(pid);
                const initRole = summary.initialRoles[pid];
                const finalRole = summary.currentRoles[pid];
                const isWinner = summary.winnerPlayerIds.includes(pid);
                const isEliminated = summary.eliminatedPlayerIds.includes(pid);
                const isCollateral = summary.hunterCollateralIds.includes(pid);
                const voteTargetId = summary.votes[pid];
                const tally = summary.tallies[pid] ?? 0;
                const playerClaims = (summary.claimHistory ?? []).filter(
                  (entry) => entry.playerId === pid
                );
                const claimTrail =
                  playerClaims.length > 0
                    ? `自称：${playerClaims
                        .map((entry) =>
                          entry.claim === 'refuse'
                            ? '拒绝透露'
                            : (ONUW_ROLE_META[entry.claim]?.name ?? entry.claim)
                        )
                        .join(' → ')}`
                    : formatClaimLabel(summary.claimsByPlayer?.[pid]);

                return (
                  <div
                    key={pid}
                    className="flex flex-col gap-2 rounded-2xl border p-3 sm:flex-row sm:items-center sm:justify-between"
                    style={{
                      borderColor: isEliminated
                        ? 'var(--accent-danger)'
                        : isWinner
                          ? 'var(--accent-success)'
                          : 'var(--border-subtle)',
                      background: 'var(--bg-elevated)'
                    }}
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <UserAvatar
                          avatar={p?.avatar ?? '🎭'}
                          userId={p?.userId}
                          alt={p?.name ?? '已离席玩家'}
                          inline
                          className="h-5 w-5 rounded-full text-xs"
                        />
                        <span className="text-sm">{p?.name ?? '已离席玩家'}</span>
                        {isWinner && (
                          <span
                            className="rounded-full px-2 py-0.5 text-xs"
                            style={{
                              background:
                                'color-mix(in srgb, var(--accent-success) 16%, transparent)',
                              color: 'var(--accent-success)'
                            }}
                          >
                            胜出
                          </span>
                        )}
                        {isEliminated && (
                          <span
                            className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs"
                            style={{
                              background:
                                'color-mix(in srgb, var(--accent-danger) 16%, transparent)',
                              color: 'var(--accent-danger)'
                            }}
                          >
                            <Skull className="h-3 w-3" />
                            <span>{isCollateral ? '猎人带走' : '被投出局'}</span>
                          </span>
                        )}
                      </div>

                      {initRole && finalRole && (
                        <div className="flex flex-wrap items-center gap-1.5 text-xs">
                          <span style={{ color: 'var(--text-muted)' }}>初始</span>
                          <RoleBadge role={initRole} />
                          <ArrowRight
                            className="h-3.5 w-3.5"
                            style={{ color: 'var(--text-muted)' }}
                          />
                          <span style={{ color: 'var(--text-muted)' }}>最终</span>
                          <RoleBadge role={finalRole} />
                          <span
                            className="rounded-lg border px-2 py-0.5"
                            style={{
                              borderColor: 'var(--border-subtle)',
                              color:
                                playerClaims.length > 0 || summary.claimsByPlayer?.[pid]
                                  ? 'var(--accent-gold)'
                                  : 'var(--text-muted)'
                            }}
                          >
                            {claimTrail}
                          </span>
                        </div>
                      )}
                    </div>

                    <div
                      className="flex shrink-0 flex-wrap items-center gap-2 text-xs"
                      style={{ color: 'var(--text-muted)' }}
                    >
                      <span>
                        投给：
                        {voteTargetId
                          ? (playerMap.get(voteTargetId)?.name ?? '已离席玩家')
                          : '未投票'}
                      </span>
                      <span
                        className="rounded-lg border px-2 py-0.5"
                        style={{
                          borderColor: 'var(--border-subtle)',
                          color: 'var(--text-primary)'
                        }}
                      >
                        获 {tally} 票
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>

            {summary.claimHistory && summary.claimHistory.length > 0 && (
              <div
                className="space-y-1.5 pt-2 border-t text-xs"
                style={{ borderColor: 'var(--border-subtle)' }}
              >
                <div style={{ color: 'var(--text-muted)' }}>
                  白天宣称与改口顺序（共 {summary.claimHistory.length} 条）
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {summary.claimHistory.map((entry) => {
                    const p = playerMap.get(entry.playerId);
                    return (
                      <span
                        key={`summary-claim-${entry.seq}`}
                        className="rounded-lg border px-2 py-0.5"
                        style={{
                          borderColor: 'var(--border-subtle)',
                          background: 'var(--bg-elevated)',
                          color: 'var(--text-primary)'
                        }}
                      >
                        #{entry.seq} {p?.name ?? '已离席玩家'} · {formatClaimLabel(entry.claim)}
                      </span>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {/* 夜晚逐步回放器（本地完整可用，不依赖 AI） */}
          {summary.nightReplay &&
            summary.nightReplay.length > 0 &&
            (() => {
              const safeIdx = Math.min(replayStepIdx, summary.nightReplay.length - 1);
              const currentStep = summary.nightReplay[safeIdx]!;
              return (
                <div className="cyber-card rounded-3xl p-4 xs:p-5 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-base" style={{ color: 'var(--accent-primary)' }}>
                      夜晚逐步回放（第 {safeIdx}/{summary.nightReplay.length - 1} 步）
                    </span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={safeIdx <= 0}
                        onClick={() => setReplayStepIdx((v) => Math.max(0, v - 1))}
                        className="min-h-9 rounded-xl border px-3 py-1 text-xs disabled:opacity-40"
                        style={{
                          borderColor: 'var(--border-subtle)',
                          background: 'var(--bg-elevated)'
                        }}
                      >
                        上一步
                      </button>
                      <button
                        type="button"
                        disabled={safeIdx >= summary.nightReplay.length - 1}
                        onClick={() =>
                          setReplayStepIdx((v) => Math.min(summary.nightReplay.length - 1, v + 1))
                        }
                        className="min-h-9 rounded-xl border px-3 py-1 text-xs disabled:opacity-40"
                        style={{
                          borderColor: 'var(--border-subtle)',
                          background: 'var(--bg-elevated)'
                        }}
                      >
                        下一步
                      </button>
                    </div>
                  </div>

                  <div
                    className="rounded-xl border px-3 py-2 text-sm"
                    style={{
                      borderColor: 'var(--border-subtle)',
                      background: 'var(--bg-elevated)'
                    }}
                  >
                    {currentStep.summary}
                  </div>

                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                    {Object.keys(summary.initialRoles).map((pid) => {
                      const p = playerMap.get(pid);
                      const roleAtStep = currentStep.rolesAfter[pid];
                      const changed = currentStep.changedPlayerIds.includes(pid);
                      if (!roleAtStep) return null;
                      return (
                        <div
                          key={`replay-${pid}`}
                          className="rounded-xl border px-2.5 py-2 text-xs space-y-1"
                          style={{
                            borderColor: changed ? 'var(--accent-gold)' : 'var(--border-subtle)',
                            background: 'var(--bg-elevated)'
                          }}
                        >
                          <div className="flex items-center gap-1 truncate">
                            <UserAvatar
                              avatar={p?.avatar ?? '🎭'}
                              userId={p?.userId}
                              alt={p?.name ?? '已离席玩家'}
                              inline
                              className="h-4 w-4 rounded-full text-xs"
                            />
                            <span className="truncate">{p?.name ?? '已离席玩家'}</span>
                          </div>
                          <RoleBadge role={roleAtStep} />
                        </div>
                      );
                    })}
                  </div>

                  <div className="grid grid-cols-3 gap-2">
                    {currentStep.centerRolesAfter.map((role, idx) => {
                      const changed = currentStep.changedCenterIndices.includes(idx);
                      return (
                        <div
                          key={`replay-center-${idx}`}
                          className="rounded-xl border px-2.5 py-2 text-xs space-y-1 text-center"
                          style={{
                            borderColor: changed ? 'var(--accent-gold)' : 'var(--border-subtle)',
                            background: 'var(--bg-elevated)'
                          }}
                        >
                          <div style={{ color: 'var(--text-muted)' }}>中央底牌 {idx + 1}</div>
                          <RoleBadge role={role} />
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })()}

          {/* 完整夜晚行动时间线 */}
          <div className="cyber-card rounded-3xl p-4 xs:p-5 space-y-3">
            <button
              type="button"
              onClick={() => setShowTimeline((v) => !v)}
              className="flex w-full items-center justify-between text-left text-base"
            >
              <span className="inline-flex items-center gap-2">
                <BookOpen className="h-4 w-4" style={{ color: 'var(--accent-primary)' }} />
                <span>夜晚真实行动时间线（{summary.nightEvents.length} 条）</span>
              </span>
              {showTimeline ? (
                <ChevronUp className="h-4 w-4" />
              ) : (
                <ChevronDown className="h-4 w-4" />
              )}
            </button>

            {showTimeline && (
              <div className="space-y-1.5 pt-1">
                {summary.nightEvents.map((ev) => (
                  <div
                    key={ev.seq}
                    className="rounded-xl border px-3 py-2 text-xs leading-relaxed"
                    style={{
                      borderColor: 'var(--border-subtle)',
                      background: 'var(--bg-elevated)'
                    }}
                  >
                    <span className="mr-1.5 font-mono" style={{ color: 'var(--accent-primary)' }}>
                      #{ev.seq}
                    </span>
                    <span>{ev.summary}</span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {isAdmin && (
            <button
              type="button"
              onClick={onRestart}
              className="btn-tavern btn-tavern-primary shimmer-surface min-h-12 w-full rounded-2xl py-3 text-base"
            >
              <RotateCw className="h-4 w-4" />
              <span>再来一局</span>
            </button>
          )}
        </motion.div>
      )}

      {/* 本局牌池与角色技能速查弹窗 */}
      <ModalSheet
        open={guideOpen}
        onClose={() => setGuideOpen(false)}
        title="本局牌池与角色速查"
        subtitle="按夜晚唤醒先后顺序排列，所有技能仅对初始拿到该身份的玩家生效"
        maxWidthClass="sm:max-w-xl"
        closeLabel="关闭角色速查"
      >
        <div className="space-y-3">
          <div className="space-y-1.5">
            <div className="text-xs" style={{ color: 'var(--text-muted)' }}>
              当前 {players.length} 人局公开牌池（共 {state.deckRoles.length} 张）
            </div>
            {renderDeckChips()}
          </div>

          <div className="space-y-2">
            {deckCounts.map(([role]) => {
              const meta = ONUW_ROLE_META[role];
              return (
                <div
                  key={role}
                  className="rounded-xl border p-3 space-y-1"
                  style={{ borderColor: 'var(--border-subtle)', background: 'var(--bg-elevated)' }}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <RoleBadge role={role} />
                      <span className="text-xs" style={{ color: 'var(--text-muted)' }}>
                        {teamLabel(meta.team)}
                      </span>
                    </div>
                    <span className="text-xs" style={{ color: 'var(--text-muted)' }}>
                      {meta.wakeOrder ? `夜晚第 ${meta.wakeOrder} 顺位唤醒` : '夜晚不醒来'}
                    </span>
                  </div>
                  <p className="text-xs leading-relaxed" style={{ color: 'var(--text-primary)' }}>
                    {meta.summary}
                  </p>
                </div>
              );
            })}
          </div>
        </div>
      </ModalSheet>
    </div>
  );
}
