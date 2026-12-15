import { useEffect, useState } from 'react';
import type { WavelengthClientState } from '@xigames/games';
import type { RoomPublicSnapshot } from '@xigames/shared';
import { SecretCard } from '../../components/SecretCard';
import { WavelengthDial } from './WavelengthDial';

const secondary =
  'min-h-11 rounded-xl bg-[var(--bg-elevated)] px-3 py-2 text-sm disabled:opacity-50';
const primary =
  'min-h-11 w-full rounded-xl bg-[var(--accent-primary)] text-[var(--text-inverse)] px-3 py-2 text-sm disabled:opacity-50';

export function KnowMeRound({
  state,
  players,
  selfPlayerId,
  isAdmin,
  onAction
}: {
  state: WavelengthClientState;
  players: RoomPublicSnapshot['players'];
  selfPlayerId: string;
  isAdmin: boolean;
  onAction: (type: string, payload?: unknown) => Promise<boolean>;
}) {
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState(50);
  const [busy, setBusy] = useState(false);
  const { stage, currentSpectrum, psychicId, myGuess, lockedPlayerIds } = state;
  const hero = psychicId === selfPlayerId;
  const control = hero || isAdmin;
  const locked = myGuess != null || lockedPlayerIds.includes(selfPlayerId);
  const participant = state.playerOrder.includes(selfPlayerId);
  const canChoose =
    stage === 'clue' ? hero : stage === 'guessing' && participant && !hero && !locked;
  const summary = stage === 'reveal' ? state.lastRoundSummary : null;
  const guesses = summary?.guesses ?? [];
  const best = Math.min(...guesses.map((g) => g.diff));
  const name = (id: string) => players.find((p) => p.id === id)?.name ?? '玩家';
  const distribution = state.distribution ?? [];
  useEffect(() => {
    const mask = () => setEditing(false);
    window.addEventListener('blur', mask);
    document.addEventListener('visibilitychange', mask);
    return () => {
      window.removeEventListener('blur', mask);
      document.removeEventListener('visibilitychange', mask);
    };
  }, []);

  // 每个成功动作都会改变阶段、题目或锁定状态，等新快照挂载后再开放操作
  async function send(
    type: string,
    payload: { value: number } | { targetValue: number } | Record<string, never> = {}
  ) {
    if (busy) return;
    setEditing(false);
    setBusy(true);
    let accepted = false;
    try {
      accepted = await onAction(type, {
        ...payload,
        expectedRound: state.currentRound,
        matchId: state.matchId,
        expectedReroll: state.rerollUsedInRound
      });
    } finally {
      if (!accepted) setBusy(false);
    }
  }

  return (
    <section className="cyber-card min-w-0 space-y-3 rounded-2xl p-3 text-sm sm:p-5">
      <h3 className="text-center text-lg">{currentSpectrum.category}</h3>
      {stage === 'distribution' ? (
        <>
          <p className="text-center">匿名预测分布 · {distribution.length} 人锁定</p>
          <div className="flex justify-between gap-3 text-xs">
            <span>0 · {currentSpectrum.left}</span>
            <span className="text-right">{currentSpectrum.right} · 100</span>
          </div>
          {distribution.length ? (
            <ol aria-label="匿名预测" className="space-y-1">
              {distribution.map((n, i) => (
                <li key={i} className="flex items-center gap-2">
                  <div className="relative h-1 flex-1 rounded-full bg-[var(--border-subtle)]">
                    <span
                      className="absolute top-1/2 size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-[var(--accent-primary)]"
                      style={{ left: `${n}%` }}
                    />
                  </div>
                  <span className="w-8 text-right tabular-nums">{n}</span>
                </li>
              ))}
            </ol>
          ) : (
            <p>本轮无人锁定预测</p>
          )}
          {control ? (
            <button
              type="button"
              className={primary}
              disabled={busy}
              onClick={() => send('reveal-answer')}
            >
              揭晓主角答案
            </button>
          ) : (
            <p>等待主角或房主揭晓答案</p>
          )}
        </>
      ) : (
        <WavelengthDial
          spectrum={currentSpectrum}
          targetValue={summary?.targetValue ?? null}
          showTarget={!!summary}
          interactive={canChoose && editing}
          value={value}
          onChange={setValue}
        />
      )}
      {canChoose &&
        (editing ? (
          <>
            <div className="flex items-center gap-2">
              <button
                type="button"
                className={secondary}
                disabled={value === 0}
                onClick={() => setValue(value - 1)}
              >
                减 1
              </button>
              <input
                type="range"
                aria-label={hero ? '真实刻度' : '预测刻度'}
                min={0}
                max={100}
                step={1}
                value={value}
                onChange={(e) => setValue(e.target.valueAsNumber)}
                className="min-w-0 flex-1 accent-[var(--accent-primary)]"
              />
              <button
                type="button"
                className={secondary}
                disabled={value === 100}
                onClick={() => setValue(value + 1)}
              >
                加 1
              </button>
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                className={`${secondary} shrink-0`}
                onClick={() => setEditing(false)}
              >
                遮住刻度
              </button>
              <button
                type="button"
                className={primary}
                disabled={busy}
                onClick={() =>
                  hero
                    ? send('submit-clue', { targetValue: value })
                    : send('submit-guess', { value })
                }
              >
                {hero ? '锁定真实刻度' : '锁定预测'} {value}
              </button>
            </div>
          </>
        ) : (
          <button
            type="button"
            className={primary}
            disabled={busy}
            onClick={() => setEditing(true)}
          >
            {hero ? '私下选择真实刻度' : '预测主角的刻度'}
          </button>
        ))}
      {stage === 'clue' && (
        <>
          <p>{hero ? '按自己的真实想法选择，主角本轮不计分' : '等待主角秘密锁定真实刻度'}</p>
          {control && (
            <div className="flex flex-wrap gap-2">
              {state.allowReroll && state.rerollUsedInRound < 1 && (
                <button
                  type="button"
                  className={secondary}
                  disabled={busy}
                  onClick={() => send('reroll-spectrum')}
                >
                  换题（限一次）
                </button>
              )}
              <button
                type="button"
                className={secondary}
                disabled={busy}
                onClick={() => send('skip-clue')}
              >
                跳过本轮
              </button>
            </div>
          )}
        </>
      )}
      {stage === 'guessing' && (
        <>
          {hero && state.targetValue != null && (
            <SecretCard title="我的真实刻度" secretText={String(state.targetValue)} />
          )}
          {!hero && myGuess != null && (
            <SecretCard title="我的预测已锁定" secretText={String(myGuess)} />
          )}
          {!participant && <p>本局观战中</p>}
          <p>
            已锁定 {lockedPlayerIds.length}/{state.playerOrder.length - 1} · 锁定后不可修改
          </p>
          <p className="text-xs text-[var(--text-muted)]">
            全员锁定或倒计时结束后显示匿名分布，只统计已锁定的预测
          </p>
          {control && (
            <button
              type="button"
              className={secondary}
              disabled={busy}
              onClick={() => send('reveal-now')}
            >
              提前结束收集
            </button>
          )}
        </>
      )}
      {summary && (
        <>
          <p className="text-base text-[var(--accent-primary)]">
            主角真实刻度：{summary.targetValue}
          </p>
          {guesses.length ? (
            <p>
              最懂主角：
              {guesses
                .filter((g) => g.diff === best)
                .map((g) => name(g.playerId))
                .join('、')}
            </p>
          ) : (
            <p>本轮无人锁定预测</p>
          )}
          {guesses.map((g) => (
            <div
              key={g.playerId}
              className="flex flex-wrap justify-between gap-2 rounded-xl bg-[var(--bg-elevated)] p-3"
            >
              <span className="min-w-0">{name(g.playerId)}</span>
              <span>
                猜 {g.value} · 误差 {g.diff} · +{g.score} 分
              </span>
            </div>
          ))}
          {control ? (
            <button
              type="button"
              className={primary}
              disabled={busy}
              onClick={() => send('next-round')}
            >
              {state.currentRound >= state.totalRounds ? '查看最终排行榜' : '进入下一轮'}
            </button>
          ) : (
            <p>等待主角或房主继续</p>
          )}
        </>
      )}
    </section>
  );
}
