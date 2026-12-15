import { useState, type ReactNode } from 'react';
import type { WavelengthClientState } from '@xigames/games';
import type { RoomPublicSnapshot } from '@xigames/shared';

const card = 'cyber-card min-w-0 space-y-3 rounded-2xl p-3 text-sm sm:p-5';

function Ranking({ title, rows }: { title: string; rows: ReactNode[] }) {
  if (!rows.length) return null;
  return (
    <section className="space-y-2">
      <h4 className="text-base">{title}</h4>
      <ul className="space-y-2">{rows.slice(0, 3)}</ul>
      {rows.length > 3 && (
        <details>
          <summary className="cursor-pointer py-3 text-[var(--accent-primary)]">
            其余 {rows.length - 3} 条
          </summary>
          <ul className="space-y-2">{rows.slice(3)}</ul>
        </details>
      )}
    </section>
  );
}

export function Relationships({
  state,
  players,
  selfPlayerId,
  onAction
}: {
  state: WavelengthClientState;
  players: RoomPublicSnapshot['players'];
  selfPlayerId: string;
  onAction: (type: string, payload?: unknown) => Promise<boolean>;
}) {
  const [busy, setBusy] = useState(false);
  const prediction = state.targetMode === 'know_me';
  if (!prediction && !(state.targetMode === 'table' && state.table?.visibility === 'named'))
    return null;
  const name = (id: string) => players.find((player) => player.id === id)?.name ?? '玩家';

  async function choose(playerId: string | null) {
    if (busy) return;
    setBusy(true);
    try {
      await onAction('set-partner', {
        playerId,
        expectedRound: state.currentRound,
        matchId: state.matchId,
        expectedReroll: state.rerollUsedInRound
      });
    } finally {
      setBusy(false);
    }
  }

  if (state.stage !== 'finished') {
    if (!state.playerOrder.includes(selfPlayerId)) return null;
    return (
      <details className={card} key={state.matchId}>
        <summary className="cursor-pointer py-2">私下选择伴侣（可选）</summary>
        <p>单方选择仅自己可见，双方互选后才会在结算时标注伴侣，仅本场有效</p>
        <select
          className="cyber-input min-h-11 w-full"
          aria-label="本场伴侣"
          disabled={busy}
          value={state.myPartnerChoice ?? ''}
          onChange={(event) => void choose(event.currentTarget.value || null)}
        >
          <option value="">{state.myPartnerChoice ? '取消选择' : '暂不选择'}</option>
          {state.playerOrder
            .filter((id) => id !== selfPlayerId)
            .map((id) => (
              <option key={id} value={id}>
                {name(id)}
              </option>
            ))}
        </select>
        {state.myPartnerChoice && state.partnerConfirmed && <p role="status">双方已互选</p>}
      </details>
    );
  }

  const report = state.relationships;
  if (!report) return null;
  const metric = prediction ? '平均绝对误差' : '平均同题差距';
  const stats = ({ count, mean }: { count: number; mean: number }) =>
    `${count} 次 · ${metric} ${mean.toFixed(2)} 点`;
  const row = 'space-y-1 break-words rounded-xl bg-[var(--bg-elevated)] p-3';
  return (
    <section className={card}>
      <h3 className="text-lg">默契关系榜</h3>
      <p>
        只统计有效样本，跳过和匿名回答不计入。{prediction && '互猜榜要求双方各猜过对方至少一次。'}
        多轮称号至少需要两次有效回答
      </p>
      {!report.awards.length && <p>本场暂无称号</p>}
      <Ranking
        title="本场称号"
        rows={report.awards.map((award, index) => (
          <li key={index} className={row}>
            <p className="text-base text-[var(--accent-primary)]">{award.title}</p>
            <p>{award.playerIds.map(name).join('、')}</p>
            <p>{stats(award)}</p>
            <p>{award.comment}</p>
          </li>
        ))}
      />
      <Ranking
        title={prediction ? '双向互猜' : '同题差距'}
        rows={report.pairs.map((pair) => (
          <li key={`${pair.a}:${pair.b}`} className={row}>
            <p>
              {name(pair.a)} 与 {name(pair.b)}
              {pair.partner && <span className="ml-2 text-[var(--accent-primary)]">伴侣</span>}
            </p>
            <p>{stats(pair)}</p>
          </li>
        ))}
      />
      {prediction && (
        <Ranking
          title="单向预测"
          rows={report.directions.map((direction) => (
            <li key={`${direction.from}:${direction.to}`} className={row}>
              <p>
                {name(direction.from)} 猜 {name(direction.to)}
              </p>
              <p>{stats(direction)}</p>
            </li>
          ))}
        />
      )}
    </section>
  );
}
