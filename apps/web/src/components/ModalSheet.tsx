import { useEffect, useId, useRef, type ReactNode } from 'react';
import { X } from 'lucide-react';
import { motion } from 'motion/react';
import { useBodyScrollLock } from '../lib/useBodyScrollLock';
import { useFocusTrap } from '../lib/useFocusTrap';

const openModalStack: string[] = [];

export interface ModalSheetProps {
  open: boolean;
  onClose: () => void;
  title?: string;
  subtitle?: string;
  headerSlot?: ReactNode;
  maxWidthClass?: string;
  closeLabel?: string;
  disableBackdropClose?: boolean;
  children: ReactNode;
}

export function ModalSheet({
  open,
  onClose,
  title,
  subtitle,
  headerSlot,
  maxWidthClass = 'sm:max-w-lg',
  closeLabel = '关闭弹窗',
  disableBackdropClose = false,
  children
}: ModalSheetProps) {
  const panelRef = useRef<HTMLDivElement>(null);
  const modalId = useId();

  useBodyScrollLock(open);
  useFocusTrap(open, panelRef);

  useEffect(() => {
    if (!open) return;
    openModalStack.push(modalId);

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !disableBackdropClose) {
        const topId = openModalStack[openModalStack.length - 1];
        if (topId === modalId) {
          e.stopPropagation();
          onClose();
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      const idx = openModalStack.lastIndexOf(modalId);
      if (idx >= 0) {
        openModalStack.splice(idx, 1);
      }
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [disableBackdropClose, modalId, onClose, open]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={title || closeLabel}
      onClick={() => {
        if (!disableBackdropClose) onClose();
      }}
      className="fixed inset-0 z-50 flex items-end justify-center bg-[#1a100a]/65 p-0 backdrop-blur-sm sm:items-center sm:p-4 short-landscape:items-center short-landscape:p-3"
    >
      <motion.div
        ref={panelRef}
        tabIndex={-1}
        initial={{ opacity: 0, y: 20, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.18, ease: 'easeOut' }}
        onClick={(e) => e.stopPropagation()}
        className={`cyber-card-glow flex w-full flex-col overflow-hidden rounded-t-3xl border-b-0 outline-none max-h-[88dvh] sm:rounded-3xl sm:border-b sm:max-h-[calc(100dvh-2rem)] short-landscape:rounded-3xl short-landscape:border-b short-landscape:max-h-[calc(100dvh-1.5rem)] ${maxWidthClass}`}
      >
        <div
          className="flex justify-center pt-2.5 pb-1 sm:hidden short-landscape:hidden"
          aria-hidden="true"
        >
          <div className="h-1 w-10 rounded-full" style={{ background: 'var(--border-strong)' }} />
        </div>

        {(title || headerSlot) && (
          <div
            className="flex shrink-0 items-start justify-between gap-3 border-b px-4 pt-2 pb-3 sm:px-6 sm:pt-5 sm:pb-4 short-landscape:px-5 short-landscape:py-3"
            style={{ borderColor: 'var(--border-subtle)' }}
          >
            <div className="min-w-0 flex-1">
              {headerSlot ?? (
                <>
                  {title && <h3 className="truncate text-lg">{title}</h3>}
                  {subtitle && (
                    <p className="mt-0.5 text-xs" style={{ color: 'var(--text-muted)' }}>
                      {subtitle}
                    </p>
                  )}
                </>
              )}
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label={closeLabel}
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border transition active:scale-95"
              style={{ borderColor: 'var(--border-subtle)', background: 'var(--bg-elevated)' }}
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        <div className="min-h-0 flex-1 overflow-y-auto thin-scrollbar px-4 pt-4 pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:p-6 short-landscape:p-4">
          {children}
        </div>
      </motion.div>
    </div>
  );
}
