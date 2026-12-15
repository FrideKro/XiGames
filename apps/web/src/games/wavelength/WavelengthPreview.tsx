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
  return (
    <div
      role="status"
      className="mb-3 rounded-xl px-3 py-2 text-sm"
      style={{ background: 'var(--bg-elevated)' }}
    >
      {labels[mode]}局 · {seats < 2 ? '至少 2 人开局' : `${seats} 人预计 ${rounds} 轮`}
      <div className="mt-1 text-xs" style={{ color: 'var(--text-muted)' }}>
        {seats >= 2 && rounds % seats !== 0
          ? '按座次轮换，部分玩家会少出一题'
          : '开局锁定轮数，离线不变'}
      </div>
    </div>
  );
}
