import type { ReactNode } from 'react';

export interface StickyActionDockProps {
  statusSlot?: ReactNode;
  actionSlot: ReactNode;
  className?: string;
}

/**
 * 响应式深胡桃木酒馆操作坞：
 * - 竖屏移动端：吸底悬浮，自动避让底部安全区
 * - 折叠屏/桌面端/短横屏：平滑回落为内嵌于卡片底部的深胡桃木坞站，避免遮挡视野
 */
export function StickyActionDock({
  statusSlot,
  actionSlot,
  className = ''
}: StickyActionDockProps) {
  return (
    <div
      className={`fixed inset-x-0 bottom-0 z-30 safe-x pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-2 pointer-events-none fold:static fold:inset-auto fold:z-auto fold:p-0 fold:pointer-events-auto short-landscape:static short-landscape:inset-auto short-landscape:z-auto short-landscape:p-0 short-landscape:pointer-events-auto ${className}`.trim()}
    >
      <div className="tavern-wood-dock pointer-events-auto mx-auto flex w-full max-w-2xl flex-col gap-2.5 rounded-2xl px-3.5 py-3 xs:flex-row xs:items-center xs:justify-between fold:max-w-none fold:px-4 fold:py-3.5 short-landscape:max-w-none short-landscape:flex-row short-landscape:items-center short-landscape:justify-between short-landscape:px-3.5 short-landscape:py-2.5">
        {statusSlot && <div className="min-w-0 flex-1">{statusSlot}</div>}
        <div className="shrink-0 xs:min-w-40">{actionSlot}</div>
      </div>
    </div>
  );
}
