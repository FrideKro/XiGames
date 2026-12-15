import { resolveWavelengthRounds } from '@xigames/games';

const labels = { standard: '标准', quick: '快速', extended: '尽兴', manual: '手动' };

export function WavelengthPreview({
  config,
  seats
}: {
  config: Record<string, unknown>;
  seats: number;
}) {
  const { mode, rounds } = resolveWavelengthRounds(config, seats);
  const knowMe = config.targetMode === 'know_me';
  const table = config.targetMode === 'table';
  const visibility =
    config.tableVisibility === 'named'
      ? '实名揭晓'
      : config.guessAuthors
        ? '匿名分布，可猜极端刻度，归属由本人决定是否公开'
        : '匿名分布';
  return (
    <div
      role="status"
      className="mb-3 rounded-xl px-3 py-2 text-sm"
      style={{ background: 'var(--bg-elevated)' }}
    >
      {labels[mode]}局 ·{' '}
      {(knowMe || table) && (seats < 3 || seats > 12)
        ? `${table ? '全桌三观' : '你真的了解我吗'}需 3～12 人`
        : seats < 2
          ? '至少 2 人开局'
          : `${seats} 人预计 ${rounds} 轮`}
      <div className="mt-1 text-xs" style={{ color: 'var(--text-muted)' }}>
        {table
          ? `全桌三观 · 本地专属题库 · 全员私下作答，${visibility}，不计胜负`
          : knowMe
            ? '本地专属题库 · 轮流当主角，先看匿名预测再揭晓答案'
            : seats >= 2 && rounds % seats !== 0
              ? '按座次轮换，部分玩家会少出一题'
              : '开局锁定轮数，离线不变'}
      </div>
    </div>
  );
}
