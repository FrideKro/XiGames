import { useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Coins,
  Plus,
  RefreshCw,
  Shuffle,
  Users,
  X
} from 'lucide-react';
import type { RoomPublicSnapshot } from '@xigames/shared';
import type { GroupingMode, ToolboxGroupingState } from '@xigames/games';
import { UserAvatar } from '../../components/UserAvatar';

interface TeamGroupingPanelProps {
  grouping: ToolboxGroupingState | undefined;
  players: RoomPublicSnapshot['players'];
  canMutate: boolean;
  onAction: (type: string, payload?: unknown) => Promise<boolean>;
}

const MODE_OPTIONS: Array<{ value: GroupingMode; label: string; min: number }> = [
  { value: 'two-teams', label: '分两队', min: 2 },
  { value: 'three-teams', label: '分三队', min: 3 },
  { value: 'pairs', label: '随机配对', min: 2 }
];

export function TeamGroupingPanel({
  grouping,
  players,
  canMutate,
  onAction
}: TeamGroupingPanelProps) {
  const [busy, setBusy] = useState(false);
  const [constraintType, setConstraintType] = useState<'same' | 'apart'>('same');
  const [playerA, setPlayerA] = useState(() => players[0]?.id ?? '');
  const [playerB, setPlayerB] = useState(() => players[1]?.id ?? '');

  const state: ToolboxGroupingState = grouping ?? {
    mode: 'two-teams',
    constraints: [],
    preview: null,
    confirmed: null,
    lastByePlayerId: null,
    conflictMessage: null,
    conflictingConstraintIds: [],
    seatChangedSincePreview: false
  };

  const playerMap = new Map(players.map((p) => [p.id, p]));
  const effectiveA = players.some((p) => p.id === playerA) ? playerA : (players[0]?.id ?? '');
  const effectiveB = players.some((p) => p.id === playerB && p.id !== effectiveA)
    ? playerB
    : (players.find((p) => p.id !== effectiveA)?.id ?? '');

  const run = async (type: string, payload?: unknown) => {
    if (busy || !canMutate) return false;
    setBusy(true);
    try {
      return await onAction(type, payload);
    } finally {
      setBusy(false);
    }
  };

  const minReq = state.mode === 'three-teams' ? 3 : 2;
  const enoughPlayers = players.length >= minReq;
  const conflictSet = new Set(state.conflictingConstraintIds);

  return (
    <section className="cyber-card-glow rounded-3xl p-4 xs:p-5 short-landscape:rounded-2xl short-landscape:p-4 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-base" style={{ color: 'var(--text-primary)' }}>
          <Users className="h-4 w-4 shrink-0" style={{ color: 'var(--accent-primary)' }} />
          <span>快速分组与配对</span>
        </div>
        <span className="text-xs" style={{ color: 'var(--text-muted)' }}>
          当前在场 {players.length} 人 · 未确认不覆盖旧队伍与积分
        </span>
      </div>

      {/* 1. 模式选择 */}
      <div className="grid grid-cols-3 gap-1.5">
        {MODE_OPTIONS.map((opt) => {
          const active = state.mode === opt.value;
          return (
            <button
              key={opt.value}
              type="button"
              disabled={!canMutate || busy}
              onClick={() => void run('group-set-mode', { mode: opt.value })}
              className="min-h-10 rounded-xl border px-2 py-2 text-xs sm:text-sm transition disabled:opacity-50"
              style={{
                borderColor: active ? 'var(--accent-primary)' : 'var(--border-subtle)',
                background: active ? 'var(--accent-primary)' : 'var(--bg-elevated)',
                color: active ? 'var(--text-inverse)' : 'var(--text-primary)'
              }}
            >
              {opt.label}
            </button>
          );
        })}
      </div>

      {/* 2. 自愿同队/分队约束 */}
      <div
        className="rounded-2xl border p-3.5 space-y-2.5"
        style={{ borderColor: 'var(--border-subtle)', background: 'var(--bg-elevated)' }}
      >
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <span style={{ color: 'var(--text-secondary)' }}>可选关系约束（伴侣同队或分开）</span>
          <span style={{ color: 'var(--text-muted)' }}>仅本次分组生效</span>
        </div>

        {canMutate && players.length >= 2 && (
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="选择玩家 A"
              value={effectiveA}
              onChange={(e) => setPlayerA(e.target.value)}
              className="cyber-input min-h-10 flex-1 min-w-[96px] rounded-xl px-2.5 text-xs"
            >
              {players.map((pl) => (
                <option key={pl.id} value={pl.id}>
                  {pl.name}
                </option>
              ))}
            </select>

            <div
              className="flex rounded-xl border p-0.5 text-xs"
              style={{ borderColor: 'var(--border-subtle)' }}
            >
              {(['same', 'apart'] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setConstraintType(t)}
                  className="rounded-lg px-2.5 py-1.5 transition"
                  style={{
                    background: constraintType === t ? 'var(--accent-primary)' : 'transparent',
                    color: constraintType === t ? 'var(--text-inverse)' : 'var(--text-muted)'
                  }}
                >
                  {t === 'same' ? '同队' : '分开'}
                </button>
              ))}
            </div>

            <select
              aria-label="选择玩家 B"
              value={effectiveB}
              onChange={(e) => setPlayerB(e.target.value)}
              className="cyber-input min-h-10 flex-1 min-w-[96px] rounded-xl px-2.5 text-xs"
            >
              {players.map((pl) => (
                <option key={pl.id} value={pl.id}>
                  {pl.name}
                </option>
              ))}
            </select>

            <button
              type="button"
              disabled={busy || !effectiveA || !effectiveB || effectiveA === effectiveB}
              onClick={() =>
                void run('group-add-constraint', {
                  type: constraintType,
                  playerA: effectiveA,
                  playerB: effectiveB
                })
              }
              className="inline-flex min-h-10 items-center gap-1 rounded-xl px-3 text-xs transition disabled:opacity-50"
              style={{ background: 'var(--accent-primary)', color: 'var(--text-inverse)' }}
            >
              <Plus className="h-3.5 w-3.5" />
              <span>添加</span>
            </button>
          </div>
        )}

        {state.constraints.length > 0 && (
          <div className="flex flex-wrap gap-1.5 pt-1">
            {state.constraints.map((c) => {
              const isConflict = conflictSet.has(c.id);
              const nameA = playerMap.get(c.playerA)?.name ?? '成员';
              const nameB = playerMap.get(c.playerB)?.name ?? '成员';
              return (
                <span
                  key={c.id}
                  className="inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs"
                  style={{
                    borderColor: isConflict ? 'var(--accent-danger)' : 'var(--border-subtle)',
                    background: 'var(--bg-surface)',
                    color: isConflict ? 'var(--accent-danger)' : 'var(--text-primary)'
                  }}
                >
                  <span>
                    {nameA} {c.type === 'same' ? '同队' : '分开'} {nameB}
                  </span>
                  {canMutate && (
                    <button
                      type="button"
                      aria-label="移除约束"
                      disabled={busy}
                      onClick={() => void run('group-remove-constraint', { id: c.id })}
                      className="p-0.5"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  )}
                </span>
              );
            })}
            {canMutate && state.constraints.length > 1 && (
              <button
                type="button"
                disabled={busy}
                onClick={() => void run('group-clear-constraints')}
                className="rounded-lg px-2 py-1 text-xs"
                style={{ color: 'var(--text-muted)' }}
              >
                清空全部
              </button>
            )}
          </div>
        )}
      </div>

      {/* 3. 冲突提示或人数不足提示 */}
      {state.conflictMessage && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-2xl border p-3 text-xs"
          style={{ borderColor: 'var(--accent-danger)', color: 'var(--accent-danger)' }}
        >
          <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
          <span>{state.conflictMessage}</span>
        </div>
      )}

      {!enoughPlayers ? (
        <div
          className="rounded-2xl border p-3.5 text-center text-xs"
          style={{ borderColor: 'var(--border-subtle)', color: 'var(--accent-gold)' }}
        >
          当前模式至少需要 {minReq} 位玩家（目前 {players.length} 人）
        </div>
      ) : (
        <button
          type="button"
          disabled={!canMutate || busy}
          onClick={() => void run('group-preview')}
          className="flex w-full min-h-11 items-center justify-center gap-1.5 rounded-2xl px-4 py-2.5 text-sm transition active:scale-98 disabled:opacity-50"
          style={{ background: 'var(--accent-primary)', color: 'var(--text-inverse)' }}
        >
          <Shuffle className="h-4 w-4" />
          <span>{state.preview ? '重抽分组预览' : '生成分组预览'}</span>
        </button>
      )}

      {/* 4. 分组预览草稿（未确认不覆盖旧队伍与积分） */}
      {state.preview && (
        <div
          className="rounded-2xl border p-4 space-y-3"
          style={{ borderColor: 'var(--border-accent)', background: 'var(--bg-elevated)' }}
        >
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span style={{ color: 'var(--accent-gold)' }}>分组预览（确认后生效）</span>
            {state.seatChangedSincePreview && (
              <span style={{ color: 'var(--accent-danger)' }}>房内人数已变化，请重抽预览</span>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {state.preview.teams.map((team) => (
              <div
                key={team.id}
                className="rounded-xl border p-3 space-y-2"
                style={{ borderColor: 'var(--border-subtle)', background: 'var(--bg-surface)' }}
              >
                <div className="flex items-center justify-between text-sm">
                  <span style={{ color: 'var(--text-primary)' }}>
                    {team.avatar} {team.name}
                  </span>
                  <span className="text-xs" style={{ color: 'var(--text-muted)' }}>
                    {team.playerIds.length} 人
                  </span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {team.playerIds.map((id) => {
                    const pl = playerMap.get(id);
                    return (
                      <span
                        key={id}
                        className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs"
                        style={{ background: 'var(--bg-elevated)', color: 'var(--text-primary)' }}
                      >
                        {pl ? (
                          <>
                            <UserAvatar
                              avatar={pl.avatar}
                              userId={pl.userId}
                              alt={pl.name}
                              inline
                              className="h-4 w-4 rounded-full text-xs"
                            />
                            <span>{pl.name}</span>
                          </>
                        ) : (
                          id
                        )}
                      </span>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>

          {state.preview.byePlayerId && (
            <div
              className="rounded-xl border px-3 py-2 text-xs"
              style={{ borderColor: 'var(--border-subtle)', color: 'var(--accent-secondary)' }}
            >
              本轮轮空：
              {playerMap.get(state.preview.byePlayerId)?.name ?? state.preview.byePlayerId}
              （下轮配对优先安排）
            </div>
          )}

          {canMutate && (
            <div className="flex flex-wrap gap-2 pt-1">
              <button
                type="button"
                disabled={busy}
                onClick={() => void run('group-preview')}
                className="inline-flex min-h-10 items-center gap-1 rounded-xl border px-3 py-2 text-xs transition disabled:opacity-50"
                style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
              >
                <RefreshCw className="h-3.5 w-3.5" />
                <span>重抽</span>
              </button>
              <button
                type="button"
                disabled={busy || state.seatChangedSincePreview}
                onClick={() => void run('group-confirm', { syncScoreboard: false })}
                className="inline-flex min-h-10 items-center gap-1 rounded-xl border px-3 py-2 text-xs transition disabled:opacity-50"
                style={{ borderColor: 'var(--accent-primary)', color: 'var(--accent-primary)' }}
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                <span>仅确认分组</span>
              </button>
              <button
                type="button"
                disabled={busy || state.seatChangedSincePreview}
                onClick={() => void run('group-confirm', { syncScoreboard: true })}
                className="inline-flex min-h-10 flex-1 min-w-[130px] items-center justify-center gap-1 rounded-xl px-3.5 py-2 text-xs transition disabled:opacity-50"
                style={{ background: 'var(--accent-primary)', color: 'var(--text-inverse)' }}
              >
                <Coins className="h-3.5 w-3.5" />
                <span>确认并同步积分板</span>
              </button>
            </div>
          )}
        </div>
      )}

      {/* 5. 当前已确认分组 */}
      {state.confirmed && (
        <div className="border-t pt-3 space-y-2.5" style={{ borderColor: 'var(--border-subtle)' }}>
          <div className="text-xs" style={{ color: 'var(--text-muted)' }}>
            当前已生效分组
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {state.confirmed.teams.map((team) => (
              <div
                key={team.id}
                className="rounded-xl px-3 py-2 text-xs space-y-1"
                style={{ background: 'var(--bg-elevated)' }}
              >
                <div style={{ color: 'var(--text-primary)' }}>
                  {team.avatar} {team.name}（{team.playerIds.length} 人）
                </div>
                <div style={{ color: 'var(--text-secondary)' }}>
                  {team.playerIds.map((id) => playerMap.get(id)?.name ?? '成员').join('、')}
                </div>
              </div>
            ))}
          </div>
          {state.confirmed.byePlayerId && (
            <div className="text-xs" style={{ color: 'var(--text-muted)' }}>
              轮空：
              {playerMap.get(state.confirmed.byePlayerId)?.name ?? state.confirmed.byePlayerId}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
