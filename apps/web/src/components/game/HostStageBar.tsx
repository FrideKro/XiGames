import type { ReactNode } from 'react';
import { Crown } from 'lucide-react';

export interface HostStageBarProps {
  isAdmin: boolean;
  waitingText?: string;
  leftSlot?: ReactNode;
  children?: ReactNode;
}

export function HostStageBar({
  isAdmin,
  waitingText = '等待房主推进下一阶段…',
  leftSlot,
  children
}: HostStageBarProps) {
  if (!isAdmin && !leftSlot && !waitingText) return null;

  return (
    <div className="space-y-3 pt-1">
      <div className="tavern-divider" aria-hidden="true" />
      <div className="flex flex-col items-stretch gap-2 xs:flex-row xs:flex-wrap xs:items-center xs:justify-between xs:gap-2.5">
        <div className="flex min-w-0 items-center gap-2">
          {leftSlot ??
            (isAdmin ? (
              <span
                className="inline-flex items-center gap-1 text-xs"
                style={{ color: 'var(--accent-gold)' }}
              >
                <Crown className="h-3.5 w-3.5 shrink-0" />
                <span>房主控场</span>
              </span>
            ) : null)}
        </div>

        {isAdmin ? (
          <div className="flex w-full flex-wrap items-center justify-end gap-2 xs:w-auto [&>*]:flex-1 xs:[&>*]:flex-initial">
            {children}
          </div>
        ) : (
          waitingText && (
            <span className="text-xs" style={{ color: 'var(--text-muted)' }}>
              {waitingText}
            </span>
          )
        )}
      </div>
    </div>
  );
}
