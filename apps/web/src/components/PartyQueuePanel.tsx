import { useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  FastForward,
  Flag,
  ListChecks,
  Play,
  Plus,
  Repeat,
  SkipForward,
  Sparkles,
  Users
} from 'lucide-react';
import {
  PARTY_PRESETS,
  evaluatePresetForPlayerCount,
  instantiatePresetSteps,
  resolveStepEffectiveRange,
  suggestAlternativeGames,
  type PartyPresetDefinition
} from '@xigames/games';
import type {
  GameId,
  PartyActionPayload,
  PartyQueueItemInput,
  PartyQueueStepSnapshot,
  PartySessionSnapshot
} from '@xigames/shared';
import type { GameCatalogItem } from '../lib/api';

interface PartyQueuePanelProps {
  partySession: PartySessionSnapshot | null | undefined;
  isAdmin: boolean;
  playerCount: number;
  catalog: GameCatalogItem[];
  busy: boolean;
  onPartyAction: (payload: PartyActionPayload) => Promise<boolean>;
}

const STEP_STATUS_LABEL: Record<PartyQueueStepSnapshot['status'], string> = {
  pending: '待玩',
  playing: '进行中',
  completed: '已完成',
  skipped: '已跳过'
};

export function checkStepFit(
  step: Pick<PartyQueueStepSnapshot, 'minPlayers' | 'maxPlayers'>,
  playerCount: number
): {
  ok: boolean;
  reason?: string;
} {
  if (playerCount < step.minPlayers) {
    return { ok: false, reason: `至少需要 ${step.minPlayers} 人（当前 ${playerCount} 人）` };
  }
  if (playerCount > step.maxPlayers) {
    return { ok: false, reason: `最多支持 ${step.maxPlayers} 人（当前 ${playerCount} 人）` };
  }
  return { ok: true };
}

export function findNextPendingStep(session: PartySessionSnapshot): PartyQueueStepSnapshot | null {
  const after = session.steps.find(
    (step, idx) => idx > session.currentStepIndex && step.status === 'pending'
  );
  if (after) return after;
  return (
    session.steps.find(
      (step, idx) => idx !== session.currentStepIndex && step.status === 'pending'
    ) ?? null
  );
}

export function PartyQueuePanel({
  partySession,
  isAdmin,
  playerCount,
  catalog,
  busy,
  onPartyAction
}: PartyQueuePanelProps) {
  const readyGames = catalog.filter((item) => item.meta.status === 'ready');
  const [builderOpen, setBuilderOpen] = useState(false);
  const [selectedPresetId, setSelectedPresetId] = useState<string | null>(null);
  const [titleDraft, setTitleDraft] = useState('今晚聚会');
  const [draftSteps, setDraftSteps] = useState<PartyQueueItemInput[]>([]);
  const [selectedAddGame, setSelectedAddGame] = useState<GameId>(
    (readyGames[0]?.meta.id as GameId | undefined) ?? 'number-bomb'
  );
  const [insertOpen, setInsertOpen] = useState(false);
  const [insertGameId, setInsertGameId] = useState<GameId>(
    (readyGames[0]?.meta.id as GameId | undefined) ?? 'number-bomb'
  );

  const activeSession = partySession?.status === 'active' ? partySession : null;

  const gameNameMap = new Map(readyGames.map((item) => [item.meta.id, item.meta.name]));

  const handleAddDraftStep = () => {
    const chosen = readyGames.find((g) => g.meta.id === selectedAddGame) ?? readyGames[0];
    if (!chosen) return;
    setDraftSteps((prev) => [
      ...prev,
      {
        gameId: chosen.meta.id as GameId,
        config: { ...chosen.defaultConfig }
      }
    ]);
  };

  const handleApplyPreset = (preset: PartyPresetDefinition) => {
    setSelectedPresetId(preset.id);
    setTitleDraft(preset.name);
    setDraftSteps(instantiatePresetSteps(preset));
  };

  const handleReplaceDraftStep = (index: number, replacementGameId: GameId) => {
    const chosen = readyGames.find((g) => g.meta.id === replacementGameId);
    if (!chosen) return;
    setDraftSteps((prev) =>
      prev.map((step, idx) =>
        idx === index
          ? {
              gameId: chosen.meta.id as GameId,
              label: chosen.meta.name,
              config: { ...chosen.defaultConfig }
            }
          : step
      )
    );
  };

  const handleStartCustomParty = async () => {
    if (draftSteps.length === 0) return;
    const ok = await onPartyAction({
      type: 'start',
      title: titleDraft.trim() || '今晚聚会',
      presetId: selectedPresetId,
      steps: draftSteps
    });
    if (ok) {
      setBuilderOpen(false);
      setSelectedPresetId(null);
      setDraftSteps([]);
    }
  };

  const handleMovePending = async (index: number, delta: -1 | 1) => {
    if (!activeSession) return;
    const target = index + delta;
    if (target < 0 || target >= activeSession.steps.length) return;
    const cur = activeSession.steps[index];
    const other = activeSession.steps[target];
    if (!cur || !other || cur.status !== 'pending' || other.status !== 'pending') return;
    const nextSteps = activeSession.steps.map((s) => ({
      stepId: s.stepId,
      gameId: s.gameId,
      config: s.config,
      ...(s.label ? { label: s.label } : {})
    }));
    const swapped = nextSteps[index]!;
    nextSteps[index] = nextSteps[target]!;
    nextSteps[target] = swapped;
    await onPartyAction({ type: 'update-queue', steps: nextSteps });
  };

  const handleInsertStep = async () => {
    const chosen = readyGames.find((g) => g.meta.id === insertGameId) ?? readyGames[0];
    if (!chosen) return;
    const ok = await onPartyAction({
      type: 'insert',
      step: {
        gameId: chosen.meta.id as GameId,
        config: { ...chosen.defaultConfig }
      }
    });
    if (ok) setInsertOpen(false);
  };

  if (!activeSession) {
    if (!isAdmin) return null;
    return (
      <section
        className="rounded-2xl border p-3.5 sm:p-4 space-y-3"
        style={{
          borderColor: 'var(--border-subtle)',
          background: 'var(--bg-elevated)'
        }}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <Sparkles className="h-4 w-4 shrink-0" style={{ color: 'var(--accent-gold)' }} />
            <div className="min-w-0">
              <p className="text-sm" style={{ color: 'var(--text-primary)' }}>
                聚会模式 · 多款连玩队列
              </p>
              <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                编排本场游戏顺序，每局结束后由房主确认切换下一项
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={busy || readyGames.length === 0}
            onClick={() => {
              setBuilderOpen((v) => !v);
              if (!builderOpen && draftSteps.length === 0 && readyGames.length > 0) {
                const defaults = readyGames.slice(0, 3).map((item) => ({
                  gameId: item.meta.id as GameId,
                  config: { ...item.defaultConfig }
                }));
                setDraftSteps(defaults);
              }
            }}
            className="inline-flex min-h-9 items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs transition active:scale-98"
            style={{
              borderColor: 'var(--accent-primary)',
              color: 'var(--accent-primary)',
              background: 'var(--bg-surface)'
            }}
          >
            <ListChecks className="h-3.5 w-3.5" />
            <span>{builderOpen ? '收起编排' : '开始聚会'}</span>
          </button>
        </div>

        {builderOpen && (
          <div className="space-y-3 border-t pt-3" style={{ borderColor: 'var(--border-subtle)' }}>
            <div className="space-y-2">
              <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                选择一套推荐聚会预设（当前 {playerCount} 人），可自由替换或增删环节
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {PARTY_PRESETS.map((preset) => {
                  const evalRes = evaluatePresetForPlayerCount(preset, playerCount);
                  const isSelected = selectedPresetId === preset.id;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => handleApplyPreset(preset)}
                      className="text-left rounded-xl border p-2.5 space-y-1 transition active:scale-98"
                      style={{
                        borderColor: isSelected ? 'var(--accent-primary)' : 'var(--border-subtle)',
                        background: 'var(--bg-surface)'
                      }}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs" style={{ color: 'var(--text-primary)' }}>
                          {preset.name}
                        </span>
                        <span
                          className="rounded-md px-1.5 py-0.5 text-xs"
                          style={{
                            background: 'var(--bg-elevated)',
                            color: evalRes.allFit ? 'var(--accent-secondary)' : 'var(--accent-gold)'
                          }}
                        >
                          {preset.intensityLabel}
                        </span>
                      </div>
                      <p className="text-xs leading-snug" style={{ color: 'var(--text-muted)' }}>
                        {preset.scene} · {preset.estimatedMinutes} · {evalRes.recommendedMinPlayers}
                        -{evalRes.recommendedMaxPlayers} 人
                      </p>
                      {!evalRes.allFit && (
                        <p className="text-xs" style={{ color: 'var(--accent-danger)' }}>
                          含需按当前 {playerCount} 人调整的环节
                        </p>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                value={titleDraft}
                maxLength={40}
                onChange={(e) => setTitleDraft(e.target.value)}
                placeholder="输入本场聚会名称"
                aria-label="聚会名称"
                className="cyber-input flex-1 rounded-xl px-3 py-2 text-sm"
              />
              <div className="flex gap-2">
                <select
                  aria-label="选择要加入队列的游戏"
                  value={selectedAddGame}
                  onChange={(e) => setSelectedAddGame(e.target.value as GameId)}
                  className="cyber-input flex-1 sm:w-44 rounded-xl px-3 py-2 text-sm"
                >
                  {readyGames.map((item) => (
                    <option key={item.meta.id} value={item.meta.id}>
                      {item.meta.name}（{item.meta.minPlayers}-{item.meta.maxPlayers}人）
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={handleAddDraftStep}
                  className="inline-flex min-h-10 items-center gap-1 rounded-xl border px-3 text-xs"
                  style={{
                    borderColor: 'var(--border-subtle)',
                    background: 'var(--bg-surface)'
                  }}
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>添加</span>
                </button>
              </div>
            </div>

            {draftSteps.length > 0 && (
              <ol className="space-y-1.5">
                {draftSteps.map((step, idx) => {
                  const range = resolveStepEffectiveRange(step.gameId, step.config ?? {});
                  const fit = checkStepFit(range, playerCount);
                  const alts = fit.ok
                    ? []
                    : suggestAlternativeGames(
                        playerCount,
                        new Set(draftSteps.map((item) => item.gameId)),
                        3
                      );
                  return (
                    <li
                      key={`${step.gameId}-${idx}`}
                      className="space-y-1.5 rounded-xl border px-3 py-2 text-xs"
                      style={{
                        borderColor: fit.ok ? 'var(--border-subtle)' : 'var(--accent-danger)',
                        background: 'var(--bg-surface)'
                      }}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate" style={{ color: 'var(--text-primary)' }}>
                          {idx + 1}. {step.label || gameNameMap.get(step.gameId) || step.gameId}（
                          {range.minPlayers}-{range.maxPlayers} 人）
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            setDraftSteps((prev) => prev.filter((_, itemIdx) => itemIdx !== idx))
                          }
                          className="text-xs px-2 py-0.5 rounded-lg shrink-0"
                          style={{ color: 'var(--accent-danger)' }}
                        >
                          移除
                        </button>
                      </div>
                      {!fit.ok && (
                        <div className="space-y-1">
                          <p className="text-xs" style={{ color: 'var(--accent-danger)' }}>
                            {fit.reason}，不会自动移出玩家，可一键替换：
                          </p>
                          {alts.length > 0 && (
                            <div className="flex flex-wrap gap-1.5">
                              {alts.map((alt) => (
                                <button
                                  key={alt.gameId}
                                  type="button"
                                  onClick={() => handleReplaceDraftStep(idx, alt.gameId)}
                                  className="rounded-lg border px-2 py-0.5 text-xs"
                                  style={{
                                    borderColor: 'var(--accent-primary)',
                                    color: 'var(--accent-primary)',
                                    background: 'var(--bg-elevated)'
                                  }}
                                >
                                  换为《{alt.name}》
                                </button>
                              ))}
                            </div>
                          )}
                        </div>
                      )}
                    </li>
                  );
                })}
              </ol>
            )}

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setBuilderOpen(false)}
                className="min-h-9 rounded-xl border px-3 text-xs"
                style={{
                  borderColor: 'var(--border-subtle)',
                  color: 'var(--text-muted)'
                }}
              >
                取消
              </button>
              <button
                type="button"
                disabled={busy || draftSteps.length === 0}
                onClick={() => void handleStartCustomParty()}
                className="inline-flex min-h-9 items-center gap-1.5 rounded-xl px-4 text-xs transition active:scale-98 disabled:opacity-50"
                style={{
                  background: 'var(--accent-primary)',
                  color: '#fffaf5'
                }}
              >
                <Play className="h-3.5 w-3.5" />
                <span>确认开启（{draftSteps.length} 项）</span>
              </button>
            </div>
          </div>
        )}
      </section>
    );
  }

  const completedCount = activeSession.steps.filter((s) => s.status === 'completed').length;

  return (
    <section
      className="rounded-2xl border p-3.5 sm:p-4 space-y-3"
      style={{
        borderColor: 'var(--accent-gold)',
        background: 'var(--bg-elevated)'
      }}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <ListChecks className="h-4 w-4 shrink-0" style={{ color: 'var(--accent-gold)' }} />
          <div className="min-w-0">
            <p className="text-sm truncate" style={{ color: 'var(--text-primary)' }}>
              {activeSession.title}
            </p>
            <p className="text-xs tabular-nums" style={{ color: 'var(--text-muted)' }}>
              已完成 {completedCount} / {activeSession.steps.length} 项 · 当前第{' '}
              {activeSession.currentStepIndex + 1} 项
            </p>
          </div>
        </div>
        {isAdmin && (
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              disabled={busy || activeSession.steps.length >= 16}
              onClick={() => setInsertOpen((v) => !v)}
              className="inline-flex min-h-8 items-center gap-1 rounded-xl border px-2.5 text-xs"
              style={{
                borderColor: 'var(--border-subtle)',
                background: 'var(--bg-surface)'
              }}
            >
              <Plus className="h-3.5 w-3.5" />
              <span>插入</span>
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => void onPartyAction({ type: 'end' })}
              className="inline-flex min-h-8 items-center gap-1 rounded-xl border px-2.5 text-xs"
              style={{
                borderColor: 'var(--accent-danger)',
                color: 'var(--accent-danger)',
                background: 'var(--bg-surface)'
              }}
            >
              <Flag className="h-3.5 w-3.5" />
              <span>结束聚会</span>
            </button>
          </div>
        )}
      </div>

      {isAdmin && insertOpen && (
        <div
          className="flex flex-wrap items-center gap-2 rounded-xl border p-2.5"
          style={{
            borderColor: 'var(--border-subtle)',
            background: 'var(--bg-surface)'
          }}
        >
          <select
            aria-label="选择要插入的游戏"
            value={insertGameId}
            onChange={(e) => setInsertGameId(e.target.value as GameId)}
            className="cyber-input flex-1 min-w-36 rounded-xl px-2.5 py-1.5 text-xs"
          >
            {readyGames.map((item) => (
              <option key={item.meta.id} value={item.meta.id}>
                {item.meta.name}（{item.meta.minPlayers}-{item.meta.maxPlayers}人）
              </option>
            ))}
          </select>
          <button
            type="button"
            disabled={busy}
            onClick={() => void handleInsertStep()}
            className="min-h-8 rounded-xl px-3 text-xs"
            style={{ background: 'var(--accent-primary)', color: '#fffaf5' }}
          >
            确认插入
          </button>
        </div>
      )}

      <ol className="space-y-2">
        {activeSession.steps.map((step, idx) => {
          const isCurrent = idx === activeSession.currentStepIndex;
          const fit = checkStepFit(step, playerCount);
          const canMoveUp =
            isAdmin &&
            step.status === 'pending' &&
            idx > 0 &&
            activeSession.steps[idx - 1]?.status === 'pending';
          const canMoveDown =
            isAdmin &&
            step.status === 'pending' &&
            idx < activeSession.steps.length - 1 &&
            activeSession.steps[idx + 1]?.status === 'pending';
          return (
            <li
              key={step.stepId}
              className="flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3 py-2 text-xs"
              style={{
                borderColor: isCurrent ? 'var(--accent-primary)' : 'var(--border-subtle)',
                background: 'var(--bg-surface)'
              }}
            >
              <div className="min-w-0 flex-1 space-y-0.5">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span style={{ color: 'var(--text-primary)' }}>
                    {idx + 1}. {step.label || step.gameName}
                  </span>
                  <span
                    className="rounded-md px-1.5 py-0.5 text-xs"
                    style={{
                      background: 'var(--bg-elevated)',
                      color:
                        step.status === 'completed'
                          ? 'var(--accent-secondary)'
                          : step.status === 'skipped'
                            ? 'var(--text-muted)'
                            : 'var(--accent-primary)'
                    }}
                  >
                    {STEP_STATUS_LABEL[step.status]}
                  </span>
                  {step.replayCount > 0 && (
                    <span className="text-xs" style={{ color: 'var(--accent-gold)' }}>
                      加赛 +{step.replayCount}
                    </span>
                  )}
                </div>
                <div
                  className="flex flex-wrap items-center gap-2"
                  style={{ color: 'var(--text-muted)' }}
                >
                  <span className="inline-flex items-center gap-1 tabular-nums">
                    <Users className="h-3 w-3" />
                    {step.minPlayers}-{step.maxPlayers} 人
                  </span>
                  {!fit.ok && step.status === 'pending' && (
                    <span style={{ color: 'var(--accent-danger)' }}>{fit.reason}</span>
                  )}
                </div>
              </div>

              {isAdmin && (
                <div className="flex items-center gap-1">
                  {canMoveUp && (
                    <button
                      type="button"
                      disabled={busy}
                      aria-label={`上移 ${step.gameName}`}
                      onClick={() => void handleMovePending(idx, -1)}
                      className="inline-flex h-7 w-7 items-center justify-center rounded-lg border"
                      style={{ borderColor: 'var(--border-subtle)' }}
                    >
                      <ArrowUp className="h-3.5 w-3.5" />
                    </button>
                  )}
                  {canMoveDown && (
                    <button
                      type="button"
                      disabled={busy}
                      aria-label={`下移 ${step.gameName}`}
                      onClick={() => void handleMovePending(idx, 1)}
                      className="inline-flex h-7 w-7 items-center justify-center rounded-lg border"
                      style={{ borderColor: 'var(--border-subtle)' }}
                    >
                      <ArrowDown className="h-3.5 w-3.5" />
                    </button>
                  )}
                  {step.status === 'pending' && !isCurrent && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        void onPartyAction({ type: 'advance', targetStepId: step.stepId })
                      }
                      className="rounded-lg border px-2 py-1 text-xs"
                      style={{
                        borderColor: 'var(--accent-primary)',
                        color: 'var(--accent-primary)'
                      }}
                    >
                      切到此项
                    </button>
                  )}
                  {(step.status === 'pending' || (isCurrent && step.status === 'playing')) && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void onPartyAction({ type: 'skip', stepId: step.stepId })}
                      className="inline-flex items-center gap-0.5 rounded-lg border px-2 py-1 text-xs"
                      style={{
                        borderColor: 'var(--border-subtle)',
                        color: 'var(--text-muted)'
                      }}
                    >
                      <SkipForward className="h-3 w-3" />
                      <span>跳过</span>
                    </button>
                  )}
                </div>
              )}
            </li>
          );
        })}
      </ol>
    </section>
  );
}

interface PartyPostMatchBannerProps {
  partySession: PartySessionSnapshot;
  isAdmin: boolean;
  playerCount: number;
  busy: boolean;
  onPartyAction: (payload: PartyActionPayload) => Promise<boolean>;
}

export function PartyPostMatchBanner({
  partySession,
  isAdmin,
  playerCount,
  busy,
  onPartyAction
}: PartyPostMatchBannerProps) {
  const currentStep = partySession.steps[partySession.currentStepIndex];
  const nextStep = findNextPendingStep(partySession);
  const nextFit = nextStep ? checkStepFit(nextStep, playerCount) : null;

  return (
    <section
      className="cyber-card rounded-2xl border p-4 space-y-3"
      style={{
        borderColor: 'var(--accent-gold)',
        background: 'var(--bg-elevated)'
      }}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-sm" style={{ color: 'var(--text-primary)' }}>
            聚会衔接 · {partySession.title}
          </p>
          {nextStep ? (
            <p className="text-xs mt-0.5" style={{ color: 'var(--text-muted)' }}>
              下一项：{nextStep.label || nextStep.gameName}（{nextStep.minPlayers}-
              {nextStep.maxPlayers} 人）
              {nextFit && !nextFit.ok ? ` · ${nextFit.reason}` : ` · 当前 ${playerCount} 人可开局`}
            </p>
          ) : (
            <p className="text-xs mt-0.5" style={{ color: 'var(--text-muted)' }}>
              本场队列已全部完成，可同款加赛或结束聚会
            </p>
          )}
        </div>
      </div>

      {isAdmin && (
        <div className="flex flex-wrap gap-2">
          {currentStep && (
            <button
              type="button"
              disabled={busy}
              onClick={() => void onPartyAction({ type: 'replay', stepId: currentStep.stepId })}
              className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border px-3 text-xs transition active:scale-98 disabled:opacity-50"
              style={{
                borderColor: 'var(--border-subtle)',
                background: 'var(--bg-surface)',
                color: 'var(--text-primary)'
              }}
            >
              <Repeat className="h-3.5 w-3.5" />
              <span>同款加赛</span>
            </button>
          )}
          {nextStep && (
            <>
              <button
                type="button"
                disabled={busy}
                onClick={() =>
                  void onPartyAction({ type: 'advance', targetStepId: nextStep.stepId })
                }
                className="inline-flex min-h-10 items-center gap-1.5 rounded-xl px-4 text-xs transition active:scale-98 disabled:opacity-50"
                style={{
                  background: 'var(--accent-primary)',
                  color: '#fffaf5'
                }}
              >
                <FastForward className="h-3.5 w-3.5" />
                <span>进入下一项</span>
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => void onPartyAction({ type: 'skip', stepId: nextStep.stepId })}
                className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border px-3 text-xs transition active:scale-98 disabled:opacity-50"
                style={{
                  borderColor: 'var(--border-subtle)',
                  background: 'var(--bg-surface)',
                  color: 'var(--text-muted)'
                }}
              >
                <SkipForward className="h-3.5 w-3.5" />
                <span>跳过下一项</span>
              </button>
            </>
          )}
          <button
            type="button"
            disabled={busy}
            onClick={() => void onPartyAction({ type: 'end' })}
            className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border px-3 text-xs transition active:scale-98 disabled:opacity-50"
            style={{
              borderColor: 'var(--accent-danger)',
              color: 'var(--accent-danger)',
              background: 'var(--bg-surface)'
            }}
          >
            <Flag className="h-3.5 w-3.5" />
            <span>结束聚会</span>
          </button>
        </div>
      )}
    </section>
  );
}
