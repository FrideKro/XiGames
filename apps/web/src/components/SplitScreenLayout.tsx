import type { ReactNode } from 'react';

export interface SplitScreenLayoutProps {
  /** 上方对向玩家半屏内容（自动 180° 旋转面向对面玩家） */
  topHalf: ReactNode;
  /** 中央共享状态 / 揭晓区（含防误触安全间距） */
  centerBar: ReactNode;
  /** 下方正向玩家半屏内容 */
  bottomHalf: ReactNode;
  /** 是否禁用上方 180° 旋转（如两人并排同看时） */
  disableTopRotate?: boolean;
  className?: string;
}

/**
 * 双人线下单机分屏布局容器：
 * 统一处理上下 180° 对向旋转、中央共享揭晓区与防误触安全间距，
 * 供 sync-pick、love-auction、guess-who-duo、micro-duels 等双人游戏复用
 */
export function SplitScreenLayout({
  topHalf,
  centerBar,
  bottomHalf,
  disableTopRotate = false,
  className = ''
}: SplitScreenLayoutProps) {
  return (
    <div
      className={`flex flex-col gap-3 select-none ${className}`}
      style={{ touchAction: 'manipulation' }}
    >
      {/* 上方对向半屏（180° 旋转面向对面玩家） */}
      <section
        aria-label="上方玩家操作区"
        className={`cyber-card rounded-3xl p-4 transition-transform ${
          disableTopRotate ? '' : 'rotate-180'
        }`}
        style={{
          borderColor: 'color-mix(in srgb, var(--accent-secondary) 28%, var(--border-subtle))',
          background:
            'linear-gradient(180deg, color-mix(in srgb, var(--accent-secondary) 8%, var(--bg-surface)) 0%, var(--bg-surface) 100%)'
        }}
      >
        {topHalf}
      </section>

      {/* 中央共享揭晓与防误触安全区 */}
      <div
        className="relative py-1.5"
        style={{
          borderTop: '1px dashed color-mix(in srgb, var(--border-strong) 75%, transparent)',
          borderBottom: '1px dashed color-mix(in srgb, var(--border-strong) 75%, transparent)'
        }}
      >
        {centerBar}
      </div>

      {/* 下方正向半屏 */}
      <section
        aria-label="下方玩家操作区"
        className="cyber-card rounded-3xl p-4"
        style={{
          borderColor: 'color-mix(in srgb, var(--accent-primary) 28%, var(--border-subtle))',
          background:
            'linear-gradient(180deg, color-mix(in srgb, var(--accent-primary) 8%, var(--bg-surface)) 0%, var(--bg-surface) 100%)'
        }}
      >
        {bottomHalf}
      </section>
    </div>
  );
}
