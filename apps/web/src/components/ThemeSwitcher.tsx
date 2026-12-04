import { Palette } from 'lucide-react';
import { THEME_LIST } from '@xigames/shared';
import { useThemeStore } from '../stores/themeStore';

interface ThemeSwitcherProps {
  compactOnNarrow?: boolean;
}

export function ThemeSwitcher({ compactOnNarrow = false }: ThemeSwitcherProps) {
  const theme = useThemeStore((s) => s.theme);
  const toggleTheme = useThemeStore((s) => s.toggleTheme);
  const current = THEME_LIST.find((t) => t.id === theme) ?? THEME_LIST[0];

  return (
    <button
      type="button"
      onClick={toggleTheme}
      title="切换桌面皮肤"
      aria-label={`切换桌面皮肤（当前：${current?.name ?? ''}）`}
      className="inline-flex min-h-10 short-landscape:min-h-9 shrink-0 items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs transition hover:opacity-90 active:scale-95"
      style={{
        borderColor: 'var(--border-subtle)',
        background: 'var(--bg-elevated)',
        color: 'var(--text-primary)'
      }}
    >
      <Palette className="h-3.5 w-3.5 shrink-0" style={{ color: 'var(--accent-primary)' }} />
      <span className={compactOnNarrow ? 'hidden xs:inline' : undefined}>{current?.name}</span>
    </button>
  );
}
