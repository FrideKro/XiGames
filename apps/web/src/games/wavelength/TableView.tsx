import { useEffect, useState, type ComponentProps } from 'react';
import { guessableExtremes, type WavelengthClientState } from '@xigames/games';
import { SecretCard } from '../../components/SecretCard';
import type { WavelengthView } from '../WavelengthView';
import { WavelengthDial } from './WavelengthDial';

type Table = NonNullable<WavelengthClientState['table']>;
type Round = Table['history'][number];
const secondary = 'min-h-11 rounded-xl bg-[var(--bg-elevated)] px-3 py-2 disabled:opacity-50';
const primary =
  'min-h-11 w-full rounded-xl bg-[var(--accent-primary)] px-3 py-2 text-[var(--text-inverse)] disabled:opacity-50';

function Distribution({ round, name }: { round: Round; name: (id: string) => string }) {
  const { spectrum, values, authors, median, closest, widest, outliers, splits } = round;
  const pairs = (items: Round['closest']) =>
    [...new Set(items.map(([a, b]) => `${a} 与 ${b}`))].join('、');
  return (
    <div className="space-y-2 tabular-nums">
      <div className="flex justify-between gap-3 text-xs">
        <span>0 · {spectrum.left}</span>
        <span className="text-right">{spectrum.right} · 100</span>
      </div>
      {median === null ? (
        <p>本轮无人作答</p>
      ) : (
        <>
          <p className="text-center text-base">
            {values.length} 人作答 · 中位数 {median}
          </p>
          <ol aria-label="全桌刻度分布" className="space-y-1">
            {[...new Set(values)].map((value) => {
              const count = values.filter((n) => n === value).length;
              const names = authors.filter((a) => a.value === value).map((a) => name(a.playerId));
              return (
                <li key={value}>
                  <div className="flex items-center gap-3 px-1">
                    <div className="relative h-1 flex-1 rounded-full bg-[var(--border-subtle)]">
                      <span
                        className="absolute top-1/2 size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-[var(--accent-primary)]"
                        style={{ left: `${value}%` }}
                      />
                    </div>
                    <span className="w-16 text-right">
                      {value}
                      {count > 1 && ` × ${count}`}
                    </span>
                  </div>
                  {names.length > 0 && <p className="text-right text-xs">{names.join('、')}</p>}
                </li>
              );
            })}
          </ol>
          {closest.length > 0 && <p>最接近 · {pairs(closest)}</p>}
          {widest.length > 0 && <p>分歧最大 · {pairs(widest)}</p>}
          {outliers.length > 0 && <p>偏离中位数最远 · {[...new Set(outliers)].join('、')}</p>}
          {splits.map(({ left, right, gap }) => (
            <p key={left}>
              明显分组 · {left} 与 {right} 之间相差 {gap} 点
            </p>
          ))}
        </>
      )}
    </div>
  );
}

export function TableView({
  state,
  table,
  players,
  selfPlayerId,
  isAdmin,
  onAction,
  onRestart
}: ComponentProps<typeof WavelengthView> & { table: Table }) {
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState(50);
  const [extreme, setExtreme] = useState<number>();
  const [playerId, setPlayerId] = useState('');
  const [busy, setBusy] = useState(false);
  const { stage, currentRound, currentSpectrum, myGuess, playerOrder } = state;
  const { history, myAuthorGuess, visibility, mySkipped, submittedCount } = table;
  const participant = playerOrder.includes(selfPlayerId);
  const name = (id: string) => players.find((p) => p.id === id)?.name ?? '玩家';
  const round = stage === 'reveal' ? history.find((r) => r.round === currentRound) : undefined;
  const previous = history.filter((r) => r.round < currentRound || stage === 'finished');
  const authors = round?.authors ?? [];
  const low = round?.values[0],
    high = round?.values.at(-1);
  const extremes = low != null && high != null && low !== high ? [low, high] : [];
  const choices = round ? guessableExtremes(round, selfPlayerId, myGuess) : [];
  const candidates = playerOrder.filter(
    (id) => id !== selfPlayerId && !authors.some((a) => a.playerId === id)
  );
  const canReveal =
    myGuess != null &&
    extremes.includes(myGuess) &&
    !authors.some((a) => a.playerId === selfPlayerId);
  const hit =
    myAuthorGuess &&
    authors.some((a) => a.value === myAuthorGuess.value && a.playerId === myAuthorGuess.playerId);
  useEffect(() => {
    const mask = () => setEditing(false);
    window.addEventListener('blur', mask);
    document.addEventListener('visibilitychange', mask);
    return () => {
      window.removeEventListener('blur', mask);
      document.removeEventListener('visibilitychange', mask);
    };
  }, []);
  async function send(type: string, payload?: { value: number; playerId?: string }) {
    if (busy) return;
    setBusy(true);
    setEditing(false);
    let accepted = false;
    try {
      accepted = await onAction(type, {
        ...payload,
        matchId: state.matchId,
        expectedRound: currentRound,
        expectedReroll: state.rerollUsedInRound
      });
    } finally {
      if (!accepted) setBusy(false);
    }
  }
  return (
    <section className="cyber-card min-w-0 space-y-3 rounded-2xl p-3 text-sm sm:p-5">
      <p className="text-center text-xs">
        {visibility === 'named' ? '实名揭晓' : '匿名分布'} · 不计胜负
      </p>
      {stage !== 'finished' && <h3 className="text-center text-lg">{currentSpectrum.category}</h3>}
      {stage === 'guessing' && (
        <>
          <WavelengthDial
            spectrum={currentSpectrum}
            targetValue={null}
            showTarget={false}
            interactive={editing}
            value={value}
            onChange={setValue}
          />
          {!participant ? (
            <p>本局观战中</p>
          ) : mySkipped ? (
            <p>本轮已跳过</p>
          ) : myGuess != null ? (
            <SecretCard title="我的刻度已锁定" secretText={String(myGuess)} />
          ) : (
            <>
              {editing ? (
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
                      aria-label="我的刻度"
                      min={0}
                      max={100}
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
                  <button
                    type="button"
                    className={primary}
                    disabled={busy}
                    onClick={() => send('submit-guess', { value })}
                  >
                    锁定刻度 {value}
                  </button>
                  <button type="button" className={secondary} onClick={() => setEditing(false)}>
                    遮住刻度
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  className={primary}
                  disabled={busy}
                  onClick={() => setEditing(true)}
                >
                  私下选择我的刻度
                </button>
              )}
              <button
                type="button"
                className={secondary}
                disabled={busy}
                onClick={() => send('skip-answer')}
              >
                跳过本轮
              </button>
            </>
          )}
          <p>
            已操作 {submittedCount}/{playerOrder.length} · 锁定后不可修改，未答不计入统计
          </p>
          {isAdmin && (
            <div className="flex flex-wrap gap-2">
              {submittedCount === 0 && state.allowReroll && state.rerollUsedInRound === 0 && (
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
                onClick={() => send('reveal-now')}
              >
                提前揭晓
              </button>
            </div>
          )}
        </>
      )}
      {round && (
        <>
          <Distribution round={round} name={name} />
          {participant &&
            visibility === 'anonymous' &&
            table.guessAuthors &&
            extremes.length > 0 && (
              <>
                {myAuthorGuess && <p>我的猜测 · {hit ? '猜中了' : '尚未确认'}</p>}
                {editing ? (
                  <div className="space-y-2">
                    {!myAuthorGuess && choices.length > 0 && candidates.length > 0 && (
                      <>
                        <p>猜一次最低或最高刻度的归属，只有本人同意才公开</p>
                        <select
                          className="cyber-input w-full min-w-0"
                          aria-label="极端刻度"
                          value={extreme != null && choices.includes(extreme) ? extreme : ''}
                          onChange={(e) =>
                            setExtreme(e.target.value === '' ? undefined : Number(e.target.value))
                          }
                        >
                          <option value="">选择刻度</option>
                          {choices.map((n) => (
                            <option key={n} value={n}>
                              {n}
                            </option>
                          ))}
                        </select>
                        <select
                          className="cyber-input w-full min-w-0"
                          aria-label="猜测对象"
                          value={candidates.includes(playerId) ? playerId : ''}
                          onChange={(e) => setPlayerId(e.target.value)}
                        >
                          <option value="">选择玩家</option>
                          {candidates.map((id) => (
                            <option key={id} value={id}>
                              {name(id)}
                            </option>
                          ))}
                        </select>
                        <button
                          type="button"
                          className={primary}
                          disabled={
                            busy ||
                            extreme == null ||
                            !choices.includes(extreme) ||
                            !candidates.includes(playerId)
                          }
                          onClick={() =>
                            extreme != null && send('guess-author', { value: extreme, playerId })
                          }
                        >
                          提交猜测
                        </button>
                      </>
                    )}
                    {!canReveal && (myAuthorGuess || !choices.length || !candidates.length) && (
                      <p>当前没有可操作的猜人或公开选项</p>
                    )}
                    {canReveal && (
                      <button
                        type="button"
                        className={secondary}
                        disabled={busy}
                        onClick={() => send('reveal-author')}
                      >
                        同意向全桌公开我的刻度
                      </button>
                    )}
                    <button type="button" className={secondary} onClick={() => setEditing(false)}>
                      收起
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    className={secondary}
                    disabled={busy}
                    onClick={() => setEditing(true)}
                  >
                    私下查看猜人与公开选项
                  </button>
                )}
              </>
            )}
          {isAdmin ? (
            <button
              type="button"
              className={primary}
              disabled={busy}
              onClick={() => send('next-round')}
            >
              {currentRound === state.totalRounds ? '结束本局' : '下一轮'}
            </button>
          ) : (
            <p>等待房主推进</p>
          )}
        </>
      )}
      {stage === 'finished' && (
        <>
          <h3 className="text-center text-lg">全桌三观 · 本局回顾</h3>
          {isAdmin && (
            <button type="button" className={primary} onClick={onRestart}>
              再来一局
            </button>
          )}
        </>
      )}
      {previous.map((r) => (
        <details className="space-y-2" key={r.round}>
          <summary className="cursor-pointer py-2">
            第 {r.round} 轮 · {r.spectrum.category}
          </summary>
          <Distribution round={r} name={name} />
        </details>
      ))}
    </section>
  );
}
