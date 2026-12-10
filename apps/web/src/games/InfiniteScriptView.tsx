import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Backpack,
  BookOpen,
  Flame,
  Loader2,
  MapPin,
  Send,
  Square,
  Users,
  Volume2
} from 'lucide-react';
import type { InfiniteScriptClientState } from '@xigames/games';
import type { PlayerPublic } from '@xigames/shared';
import { AudioControlButton } from '../components/AudioControlButton';
import { CountdownBadge } from '../components/CountdownBadge';
import {
  preloadVoiceUrls,
  setAmbientDucking,
  startAmbientBed,
  stopAmbientBed,
  type AmbientBedPreset
} from '../lib/audioEngine';
import { useAudioStore } from '../stores/audioStore';
import type { StreamListener } from './TurtleSoupView';
import {
  InfiniteScriptModals,
  type InfiniteScriptDrawerTab
} from './infinite-script/InfiniteScriptModals';
import {
  CharacterSelectPanel,
  EndingReportPanel,
  RollsRevealPanel
} from './infinite-script/InfiniteScriptPanels';
import {
  getInfiniteScriptPreloadUrls,
  INFINITE_SCRIPT_VOICE_CLIPS
} from './infinite-script/infiniteScriptVoice';

interface InfiniteScriptViewProps {
  state: InfiniteScriptClientState;
  players: PlayerPublic[];
  selfPlayerId: string;
  isAdmin: boolean;
  subscribeStream: (listener: StreamListener) => () => void;
  onAction: (type: string, payload?: unknown) => Promise<boolean>;
  onRestart: () => void;
}

export function InfiniteScriptView({
  state,
  players,
  selfPlayerId,
  isAdmin,
  subscribeStream,
  onAction,
  onRestart
}: InfiniteScriptViewProps) {
  const [drawerTab, setDrawerTab] = useState<InfiniteScriptDrawerTab>(null);
  const [actionText, setActionText] = useState('');
  const [selectedItemId, setSelectedItemId] = useState('');
  const [assistPlayerId, setAssistPlayerId] = useState('');
  const [useTalent, setUseTalent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [streamNarrative, setStreamNarrative] = useState<string | null>(null);

  const isSpeaking = useAudioStore((s) => s.isSpeaking);
  const audioEnabled = useAudioStore((s) => s.enabled);

  const prevPhaseRef = useRef<string | null>(null);
  const prevActRef = useRef<number>(state.actIndex);
  const prevClueCountRef = useRef<number>(state.publicClues.length + state.myPrivateClues.length);
  const doomWarnedRef = useRef<boolean>(false);
  const lastNarratedActRef = useRef<number>(0);

  // 预热固定阶段语音 MP3
  useEffect(() => {
    preloadVoiceUrls(getInfiniteScriptPreloadUrls());
  }, []);

  // V2 副本专属低音量环境白噪音轨道（仅公放开启时播放，卸载自动停止）
  useEffect(() => {
    if (!audioEnabled || state.phase === 'ending') {
      stopAmbientBed();
      return;
    }
    const isRainySuite = state.scenarioId === 'rainy-suite' || state.scenarioGenre.includes('暧昧');
    const preset: AmbientBedPreset =
      isRainySuite || state.scenarioId === 'snow-manor' || state.scenarioGenre.includes('暴风雪')
        ? 'blizzard'
        : state.scenarioId === 'wasteland-train' || state.scenarioGenre.includes('废土')
          ? 'wasteland'
          : 'subway';
    startAmbientBed(preset, isRainySuite ? 0.08 : 0.12);
    return () => {
      stopAmbientBed();
    };
  }, [audioEnabled, state.scenarioId, state.scenarioGenre, state.phase]);

  // 语音播报时自动 Ducking 压低环境氛围音量
  useEffect(() => {
    setAmbientDucking(isSpeaking);
  }, [isSpeaking]);

  // 订阅 SSE 流式剧情演绎
  useEffect(() => {
    return subscribeStream((ev) => {
      if (!ev) {
        setStreamNarrative(null);
        return;
      }
      if (ev.status === 'start') {
        setStreamNarrative('');
      } else if (ev.status === 'delta') {
        setStreamNarrative(ev.text);
      } else if (ev.status === 'done') {
        setStreamNarrative(ev.text || null);
      }
    });
  }, [subscribeStream]);

  // 幕数切换时重置输入表单与流式缓存
  useEffect(() => {
    if (prevActRef.current !== state.actIndex) {
      prevActRef.current = state.actIndex;
      setActionText('');
      setSelectedItemId('');
      setAssistPlayerId('');
      setUseTalent(false);
      setStreamNarrative(null);
    }
  }, [state.actIndex]);

  // 同步自己已提交的行动到输入框（断线重连或修改时）
  useEffect(() => {
    if (state.phase === 'scene-discuss' && state.mySubmission) {
      setActionText(state.mySubmission.actionText);
      setSelectedItemId(state.mySubmission.useItemId ?? '');
      setAssistPlayerId(state.mySubmission.assistPlayerId ?? '');
      setUseTalent(Boolean(state.mySubmission.useTalent));
    }
  }, [state.phase, state.mySubmission]);

  // 阶段与事件音频/语音联动（严禁朗读私密线索内容）
  useEffect(() => {
    const prevPhase = prevPhaseRef.current;
    prevPhaseRef.current = state.phase;
    const store = useAudioStore.getState();

    if (prevPhase !== state.phase) {
      if (state.phase === 'character-select') {
        doomWarnedRef.current = false;
        lastNarratedActRef.current = 0;
        setActionText('');
        setSelectedItemId('');
        setAssistPlayerId('');
        setUseTalent(false);
        setStreamNarrative(null);
        store.speak([INFINITE_SCRIPT_VOICE_CLIPS.opening]);
      } else if (state.phase === 'scene-discuss') {
        setStreamNarrative(null);
        if (
          state.autoVoiceNarration &&
          state.currentScene.voiceSummary &&
          !state.lastAiError &&
          lastNarratedActRef.current !== state.actIndex
        ) {
          lastNarratedActRef.current = state.actIndex;
          store.speakText(state.currentScene.voiceSummary);
        }
      } else if (state.phase === 'action-assessing') {
        store.playSfx('dice-roll');
        store.speak([INFINITE_SCRIPT_VOICE_CLIPS.rollStart]);
      } else if (state.phase === 'action-rolled') {
        setStreamNarrative(null);
        const hasCritSuccess = state.currentRolls.some((r) => r.tier === 'crit-success');
        const hasCritFail = state.currentRolls.some((r) => r.tier === 'crit-fail');
        if (hasCritFail) {
          store.playSfx('crit-fail');
        } else if (hasCritSuccess) {
          store.playSfx('crit-success');
        } else {
          store.playSfx('reveal');
        }
      } else if (state.phase === 'ending') {
        setStreamNarrative(null);
        const isDefeat = state.ending?.outcome === 'defeat';
        store.playSfx(isDefeat ? 'alarm' : 'victory');
        store.speak([INFINITE_SCRIPT_VOICE_CLIPS.ending]);
      }
    }
  }, [
    state.phase,
    state.actIndex,
    state.autoVoiceNarration,
    state.lastAiError,
    state.currentScene.voiceSummary,
    state.currentRolls,
    state.ending?.outcome
  ]);

  // 新线索解锁提示音（仅提示音，绝不朗读私密线索）
  useEffect(() => {
    const totalClues = state.publicClues.length + state.myPrivateClues.length;
    if (totalClues > prevClueCountRef.current) {
      useAudioStore.getState().playSfx('clue-found');
    }
    prevClueCountRef.current = totalClues;
  }, [state.publicClues.length, state.myPrivateClues.length]);

  // 危机值首次达到 60% 紧迫阈值告警
  useEffect(() => {
    const ratio = state.maxDoom > 0 ? state.doom / state.maxDoom : 0;
    if (ratio >= 0.6 && !doomWarnedRef.current && state.phase !== 'ending') {
      doomWarnedRef.current = true;
      const store = useAudioStore.getState();
      store.playSfx('alarm');
      store.speak([INFINITE_SCRIPT_VOICE_CLIPS.doomRising]);
    }
  }, [state.doom, state.maxDoom, state.phase]);

  const doomRatio = state.maxDoom > 0 ? Math.min(1, state.doom / state.maxDoom) : 0;
  const isDoomUrgent = doomRatio >= 0.6;

  const aliveTeammates = useMemo(
    () =>
      state.characters
        .filter((c) => c.playerId !== selfPlayerId && c.hp > 0)
        .map((c) => ({
          playerId: c.playerId,
          name: players.find((p) => p.id === c.playerId)?.name ?? '队友',
          roleName: c.roleName
        })),
    [state.characters, selfPlayerId, players]
  );

  const activePlayerCount = useMemo(
    () => state.characters.filter((c) => c.hp > 0).length,
    [state.characters]
  );

  const runAction = async (type: string, payload?: unknown) => {
    setBusy(true);
    try {
      await onAction(type, payload);
    } finally {
      setBusy(false);
    }
  };

  const handleSubmitAction = async () => {
    const trimmed = actionText.trim();
    if (!trimmed) return;
    await runAction('submit-action', {
      actionText: trimmed,
      ...(selectedItemId ? { useItemId: selectedItemId } : {}),
      ...(assistPlayerId ? { assistPlayerId } : {}),
      ...(useTalent && !state.myCharacter?.talentUsed ? { useTalent: true } : {})
    });
  };

  const handleReplayVoice = () => {
    const store = useAudioStore.getState();
    if (!store.enabled) {
      store.enableAudio({ playConfirmSfx: false });
    }
    if (state.currentScene.voiceSummary) {
      store.speakText(state.currentScene.voiceSummary);
    }
  };

  const displayedNarrative =
    state.phase === 'scene-resolving' && streamNarrative
      ? streamNarrative
      : state.currentScene.narrative;

  const isMyDying = Boolean(state.myCharacter && state.myCharacter.hp <= 0);
  const isMyCollapsed = Boolean(state.myCharacter && state.myCharacter.san <= 0);

  return (
    <div className="space-y-3.5 pb-4">
      {/* 顶部状态条 */}
      <div className="cyber-card rounded-2xl p-3 sm:p-3.5 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <span
              className="rounded-lg px-2 py-0.5 text-xs shrink-0"
              style={{
                background: 'color-mix(in srgb, var(--accent-primary) 16%, transparent)',
                color: 'var(--accent-primary)'
              }}
            >
              第 {state.actIndex}/{state.maxActs} 幕
            </span>
            <span className="text-sm truncate" style={{ color: 'var(--text-primary)' }}>
              {state.scenarioTitle}
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <CountdownBadge endsAt={state.discussDeadlineAt} variant="chip" warnThresholdSec={20} />
            <AudioControlButton compactOnNarrow />
          </div>
        </div>

        {/* 危机倒计时进度条 + 个人 HP/SAN */}
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2 flex-1 min-w-[160px]">
            <Flame
              className="h-3.5 w-3.5 shrink-0"
              style={{ color: isDoomUrgent ? 'var(--accent-danger)' : 'var(--accent-gold)' }}
            />
            <span
              className="shrink-0"
              style={{ color: isDoomUrgent ? 'var(--accent-danger)' : 'var(--text-secondary)' }}
            >
              危机 {state.doom}/{state.maxDoom}
            </span>
            <div
              className="h-2 flex-1 overflow-hidden rounded-full"
              style={{ background: 'var(--bg-elevated)' }}
            >
              <div
                className="h-full rounded-full transition-all duration-300"
                style={{
                  width: `${Math.round(doomRatio * 100)}%`,
                  background: isDoomUrgent ? 'var(--accent-danger)' : 'var(--accent-gold)'
                }}
              />
            </div>
          </div>

          {state.myCharacter && (
            <div className="flex items-center gap-1.5 shrink-0">
              <span
                className="rounded-lg px-2 py-0.5"
                style={{
                  background: isMyDying
                    ? 'color-mix(in srgb, var(--accent-danger) 18%, transparent)'
                    : 'var(--bg-elevated)',
                  color: isMyDying ? 'var(--accent-danger)' : 'var(--accent-success)'
                }}
              >
                HP {state.myCharacter.hp}/{state.myCharacter.maxHp}
              </span>
              <span
                className="rounded-lg px-2 py-0.5"
                style={{
                  background: isMyCollapsed
                    ? 'color-mix(in srgb, var(--accent-gold) 18%, transparent)'
                    : 'var(--bg-elevated)',
                  color: isMyCollapsed ? 'var(--accent-gold)' : 'var(--accent-secondary)'
                }}
              >
                SAN {state.myCharacter.san}/{state.myCharacter.maxSan}
              </span>
              {(state.myCharacter.statusEffects ?? []).map((eff) => (
                <span
                  key={eff}
                  className="rounded-lg px-2 py-0.5 text-xs"
                  style={{
                    background: 'color-mix(in srgb, var(--accent-danger) 16%, transparent)',
                    color: 'var(--accent-danger)'
                  }}
                >
                  {eff === 'bleeding' ? '流血' : '恐慌'}
                </span>
              ))}
            </div>
          )}
        </div>

        {/* 快捷入口抽屉栏 */}
        {state.phase !== 'character-select' && (
          <div className="grid grid-cols-3 gap-2 pt-0.5">
            <button
              type="button"
              onClick={() => setDrawerTab('clues')}
              className="relative inline-flex items-center justify-center gap-1.5 rounded-xl border py-2 text-xs transition active:scale-[0.98]"
              style={{
                borderColor: 'var(--border-subtle)',
                background: 'var(--bg-elevated)',
                color: 'var(--text-primary)'
              }}
            >
              <BookOpen className="h-3.5 w-3.5" style={{ color: 'var(--accent-primary)' }} />
              <span>
                {state.myCharacter?.secretObjective ? '暗线与线索' : '线索本'} (
                {state.publicClues.length + state.myPrivateClues.length})
              </span>
              {(state.myPrivateClues.length > 0 || Boolean(state.myCharacter?.secretObjective)) && (
                <span
                  className="h-2 w-2 rounded-full"
                  style={{
                    background: state.myCharacter?.secretObjective?.isTraitor
                      ? 'var(--accent-danger)'
                      : 'var(--accent-gold)'
                  }}
                  aria-label="持有私密情报或暗线"
                />
              )}
            </button>

            <button
              type="button"
              onClick={() => setDrawerTab('party')}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl border py-2 text-xs transition active:scale-[0.98]"
              style={{
                borderColor: 'var(--border-subtle)',
                background: 'var(--bg-elevated)',
                color: 'var(--text-primary)'
              }}
            >
              <Users className="h-3.5 w-3.5" style={{ color: 'var(--accent-secondary)' }} />
              <span>小队 ({state.characters.length})</span>
            </button>

            <button
              type="button"
              onClick={() => setDrawerTab('bag')}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl border py-2 text-xs transition active:scale-[0.98]"
              style={{
                borderColor: 'var(--border-subtle)',
                background: 'var(--bg-elevated)',
                color: 'var(--text-primary)'
              }}
            >
              <Backpack className="h-3.5 w-3.5" style={{ color: 'var(--accent-gold)' }} />
              <span>背包 ({state.myCharacter?.items.length ?? 0})</span>
            </button>
          </div>
        )}
      </div>

      {/* 建卡阶段 */}
      {state.phase === 'character-select' && (
        <CharacterSelectPanel
          state={state}
          players={players}
          isAdmin={isAdmin}
          busy={busy}
          onSelectRole={(roleId) => void runAction('select-role', { roleId })}
          onForceStart={() => void runAction('force-start-scene')}
        />
      )}

      {/* 终局战报 */}
      {state.phase === 'ending' && (
        <EndingReportPanel
          state={state}
          players={players}
          isAdmin={isAdmin}
          onRestart={onRestart}
        />
      )}

      {/* 主舞台剧情卡片（讨论 / 评估 / 掷骰 / 演绎阶段可见） */}
      {state.phase !== 'character-select' && state.phase !== 'ending' && (
        <div className="cyber-card rounded-3xl p-4 sm:p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-base" style={{ color: 'var(--text-primary)' }}>
              {state.phase === 'scene-resolving'
                ? '主神正在推演本幕后果...'
                : state.currentScene.title}
            </h3>
            <span
              className="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs"
              style={{
                background: 'var(--bg-elevated)',
                color: 'var(--text-muted)'
              }}
            >
              <MapPin className="h-3 w-3" />
              <span>{state.currentScene.location}</span>
            </span>
          </div>

          <p
            className="text-sm leading-relaxed whitespace-pre-wrap"
            style={{ color: 'var(--text-secondary)' }}
          >
            {displayedNarrative}
          </p>

          {/* 主神口播条 */}
          {state.currentScene.voiceSummary && state.phase !== 'scene-resolving' && (
            <div
              className="flex items-center justify-between gap-2 rounded-2xl border px-3 py-2 text-xs"
              style={{
                borderColor: 'var(--border-subtle)',
                background: 'var(--bg-elevated)'
              }}
            >
              <div className="flex items-center gap-2 min-w-0">
                <Volume2
                  className="h-4 w-4 shrink-0"
                  style={{ color: isSpeaking ? 'var(--accent-primary)' : 'var(--text-muted)' }}
                />
                <span className="truncate" style={{ color: 'var(--text-secondary)' }}>
                  {isSpeaking
                    ? '主神正在公放口播...'
                    : audioEnabled
                      ? state.currentScene.voiceSummary
                      : '点击右侧可开启本机公放朗读本幕摘要'}
                </span>
              </div>
              {isSpeaking ? (
                <button
                  type="button"
                  onClick={() => useAudioStore.getState().stopVoice()}
                  className="inline-flex items-center gap-1 rounded-lg px-2 py-1 shrink-0"
                  style={{
                    background: 'color-mix(in srgb, var(--accent-danger) 16%, transparent)',
                    color: 'var(--accent-danger)'
                  }}
                >
                  <Square className="h-3 w-3" />
                  <span>停止</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleReplayVoice}
                  className="inline-flex items-center gap-1 rounded-lg px-2 py-1 shrink-0"
                  style={{
                    background: 'color-mix(in srgb, var(--accent-primary) 16%, transparent)',
                    color: 'var(--accent-primary)'
                  }}
                >
                  <span>重播旁白</span>
                </button>
              )}
            </div>
          )}
        </div>
      )}

      {/* 阶段交互区：scene-discuss */}
      {state.phase === 'scene-discuss' && (
        <div className="cyber-card-glow rounded-3xl p-4 sm:p-5 space-y-3.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-sm" style={{ color: 'var(--text-primary)' }}>
              提交本幕行动（线下商议分工后提交）
            </span>
            <span className="text-xs" style={{ color: 'var(--text-muted)' }}>
              已提交 {state.submittedPlayerIds.length}/{activePlayerCount}
            </span>
          </div>

          {state.offlineFallbackMode && (
            <div
              className="rounded-2xl border p-3 flex flex-wrap items-center justify-between gap-2 text-xs"
              style={{
                borderColor: 'var(--accent-gold)',
                background: 'color-mix(in srgb, var(--accent-gold) 12%, transparent)',
                color: 'var(--accent-gold)'
              }}
            >
              <span>当前处于「离线骨架推进模式」：跳过外部 AI，按本地规则与 2d6 掷骰推进</span>
              {isAdmin && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void runAction('toggle-offline-fallback', { enabled: false })}
                  className="rounded-lg border px-2.5 py-1 text-xs"
                  style={{ borderColor: 'var(--accent-gold)' }}
                >
                  切回在线 AI
                </button>
              )}
            </div>
          )}

          {state.lastAiError && (
            <div
              className="rounded-2xl border p-3 flex flex-wrap items-center justify-between gap-2 text-xs"
              style={{
                borderColor: 'var(--accent-danger)',
                background: 'color-mix(in srgb, var(--accent-danger) 12%, transparent)',
                color: 'var(--accent-danger)'
              }}
            >
              <span>{state.lastAiError}</span>
              {isAdmin && !state.offlineFallbackMode && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void runAction('toggle-offline-fallback', { enabled: true })}
                  className="rounded-lg border px-2.5 py-1 text-xs shrink-0"
                  style={{ borderColor: 'var(--accent-danger)' }}
                >
                  启用离线骨架推进
                </button>
              )}
            </div>
          )}

          {isMyDying ? (
            <div
              className="rounded-2xl border p-4 text-center text-xs"
              style={{
                borderColor: 'var(--accent-danger)',
                background: 'var(--bg-elevated)',
                color: 'var(--accent-danger)'
              }}
            >
              你当前处于濒死昏迷状态，无法主动行动，请呼唤队友使用急救道具拉起
            </div>
          ) : (
            <>
              {/* AI 推荐行动快捷按钮 */}
              {state.currentScene.suggestedActions.length > 0 && (
                <div className="space-y-1.5">
                  <div className="text-xs" style={{ color: 'var(--text-muted)' }}>
                    快捷行动灵感（点击填入，也可自由发挥）：
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {state.currentScene.suggestedActions.map((suggestion, idx) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => setActionText(suggestion)}
                        className="rounded-xl border px-2.5 py-1.5 text-left text-xs transition active:scale-[0.98]"
                        style={{
                          borderColor: 'var(--border-subtle)',
                          background: 'var(--bg-elevated)',
                          color: 'var(--text-secondary)'
                        }}
                      >
                        {suggestion}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <textarea
                rows={2}
                maxLength={80}
                value={actionText}
                onChange={(e) => setActionText(e.target.value)}
                placeholder="输入你本幕要做的事（最多 80 字，例如：用强光手电照向乘务员并抢夺钥匙）"
                className="cyber-input w-full rounded-2xl px-3.5 py-2.5 text-sm resize-none"
              />

              {/* 可选挂载道具 & 协助队友 */}
              <div className="grid gap-2 sm:grid-cols-2">
                <label className="space-y-1 text-xs" style={{ color: 'var(--text-muted)' }}>
                  <span>挂载道具（可选）</span>
                  <select
                    value={selectedItemId}
                    onChange={(e) => setSelectedItemId(e.target.value)}
                    className="cyber-input w-full rounded-xl px-3 py-2 text-xs"
                  >
                    <option value="">不使用道具</option>
                    {(state.myCharacter?.items ?? []).map((item) => (
                      <option key={item.id} value={item.id}>
                        {item.name}（{item.consumable ? '消耗品' : '常驻'}）
                      </option>
                    ))}
                  </select>
                </label>

                <label className="space-y-1 text-xs" style={{ color: 'var(--text-muted)' }}>
                  <span>协助 1 名队友（多人协作最高 +2）</span>
                  <select
                    value={assistPlayerId}
                    onChange={(e) => setAssistPlayerId(e.target.value)}
                    className="cyber-input w-full rounded-xl px-3 py-2 text-xs"
                  >
                    <option value="">独立行动</option>
                    {aliveTeammates.map((tm) => (
                      <option key={tm.playerId} value={tm.playerId}>
                        协助 {tm.name}（{tm.roleName}）
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              {/* 专属天赋主动技开关 */}
              {state.myCharacter && (
                <button
                  type="button"
                  disabled={state.myCharacter.talentUsed}
                  onClick={() => setUseTalent((prev) => !prev)}
                  className="w-full rounded-xl border px-3 py-2 flex items-center justify-between gap-2 text-xs transition disabled:opacity-50"
                  style={{
                    borderColor:
                      useTalent && !state.myCharacter.talentUsed
                        ? 'var(--accent-gold)'
                        : 'var(--border-subtle)',
                    background:
                      useTalent && !state.myCharacter.talentUsed
                        ? 'color-mix(in srgb, var(--accent-gold) 14%, var(--bg-elevated))'
                        : 'var(--bg-elevated)',
                    color:
                      useTalent && !state.myCharacter.talentUsed
                        ? 'var(--accent-gold)'
                        : 'var(--text-secondary)'
                  }}
                >
                  <span className="truncate">
                    专属天赋 · {state.myCharacter.talentName}（本幕检定 +2，每局限 1 次）
                  </span>
                  <span className="shrink-0">
                    {state.myCharacter.talentUsed ? '已耗尽' : useTalent ? '已开启' : '点击发动'}
                  </span>
                </button>
              )}

              <div className="flex flex-wrap items-center gap-2 pt-1">
                <button
                  type="button"
                  disabled={busy || !actionText.trim()}
                  onClick={() => void handleSubmitAction()}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-2xl py-3 text-sm transition active:scale-[0.98] disabled:opacity-50"
                  style={{
                    background: 'var(--accent-primary)',
                    color: 'var(--bg-canvas)'
                  }}
                >
                  <Send className="h-4 w-4" />
                  <span>{state.mySubmission ? '更新我的行动' : '提交本幕行动'}</span>
                </button>

                {isAdmin && state.submittedPlayerIds.length > 0 && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void runAction('lock-actions')}
                    className="rounded-2xl border px-4 py-3 text-xs transition active:scale-[0.98] disabled:opacity-50"
                    style={{
                      borderColor: 'var(--accent-gold)',
                      background: 'color-mix(in srgb, var(--accent-gold) 14%, transparent)',
                      color: 'var(--accent-gold)'
                    }}
                  >
                    {state.lastAiError ? '重试检定' : '房主锁单检定'}
                  </button>
                )}
              </div>
            </>
          )}
        </div>
      )}

      {/* 阶段交互区：action-assessing / scene-resolving 加载态 */}
      {(state.phase === 'action-assessing' || state.phase === 'scene-resolving') && (
        <div
          className="cyber-card rounded-3xl p-5 flex items-center justify-center gap-2.5 text-sm"
          style={{ color: 'var(--accent-primary)' }}
        >
          <Loader2 className="h-4 w-4 animate-spin" />
          <span>
            {state.phase === 'action-assessing'
              ? '主神正在评估全员行动难度并掷出命运之骰...'
              : '主神正在根据骰点结果演绎本幕后果...'}
          </span>
        </div>
      )}

      {/* 阶段交互区：action-rolled */}
      {state.phase === 'action-rolled' && (
        <RollsRevealPanel
          state={state}
          players={players}
          isAdmin={isAdmin}
          busy={busy}
          onBeginResolve={() => void runAction('begin-resolve')}
        />
      )}

      <InfiniteScriptModals
        openTab={drawerTab}
        onClose={() => setDrawerTab(null)}
        state={state}
        players={players}
        selfPlayerId={selfPlayerId}
      />
    </div>
  );
}
