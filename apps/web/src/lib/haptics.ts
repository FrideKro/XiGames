export type HapticPattern = 'tap' | 'confirm' | 'warn';

const HAPTIC_PATTERNS: Record<HapticPattern, number | number[]> = {
  tap: 10,
  confirm: [14, 28, 20],
  warn: [24, 36, 24]
};

export function triggerHaptic(pattern: HapticPattern = 'tap'): void {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') return;
  try {
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches) return;
    if (typeof navigator.vibrate === 'function') {
      navigator.vibrate(HAPTIC_PATTERNS[pattern]);
    }
  } catch {
    // 忽略部分浏览器震动权限或兼容性限制
  }
}
