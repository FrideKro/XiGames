import { ChevronRight, Gamepad2 } from 'lucide-react';
import { useMemo } from 'react';
import { useNavigate } from 'react-router';
import { GamePicker } from '../../components/GamePicker';
import { getRecentGameIds } from '../../lib/storage';
import { useAdminContext } from './AdminLayout';

export function CreateGameSelectPage() {
  const navigate = useNavigate();
  const { games, loadingData, dataLoaded } = useAdminContext();
  const recentGameIds = useMemo(() => getRecentGameIds(), []);

  return (
    <div className="space-y-4 short-landscape:space-y-3">
      <div className="flex items-center gap-2 text-xs">
        <span
          className="inline-flex min-h-9 items-center gap-1.5 rounded-full border px-3 py-1"
          style={{
            borderColor: 'var(--accent-primary)',
            background: 'color-mix(in srgb, var(--accent-primary) 14%, var(--bg-elevated))',
            color: 'var(--accent-primary)'
          }}
        >
          <span>1. 选择游戏</span>
        </span>
        <ChevronRight className="h-3.5 w-3.5" style={{ color: 'var(--text-muted)' }} />
        <span
          className="inline-flex min-h-9 items-center rounded-full border px-3 py-1"
          style={{
            borderColor: 'var(--border-subtle)',
            background: 'var(--bg-elevated)',
            color: 'var(--text-muted)'
          }}
        >
          2. 房间设置
        </span>
      </div>

      <section className="cyber-card-glow rounded-3xl p-4 xs:p-5 sm:p-6 short-landscape:rounded-2xl short-landscape:p-4">
        <div className="mb-4 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <h1 className="text-lg">选择聚会游戏</h1>
            <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
              先挑好本场首发游戏，下一步再设置房间标题与规则参数（入房后仍可随时切换）
            </p>
          </div>
          <Gamepad2 className="h-5 w-5 shrink-0" style={{ color: 'var(--accent-primary)' }} />
        </div>

        {!dataLoaded && loadingData ? (
          <div className="py-12 text-center text-sm" style={{ color: 'var(--text-muted)' }}>
            正在加载游戏目录...
          </div>
        ) : (
          <GamePicker
            games={games}
            recentGameIds={recentGameIds}
            actionLabel=""
            onSelect={(item) => navigate(`/admin/create/${item.meta.id}`)}
          />
        )}
      </section>
    </div>
  );
}
