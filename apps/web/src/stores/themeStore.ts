import { create } from 'zustand';
import { DEFAULT_THEME_ID, type ThemeId } from '@xigames/shared';
import { getSavedTheme, saveTheme } from '../lib/storage';

interface ThemeStore {
  theme: ThemeId;
  setTheme: (theme: ThemeId) => void;
  toggleTheme: () => void;
}

function applyThemeToDom(theme: ThemeId): void {
  if (typeof document !== 'undefined') {
    document.documentElement.dataset.theme = theme;
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) {
      meta.setAttribute('content', theme === 'warm-tabletop' ? '#f5efe6' : '#090d16');
    }
  }
}

const initialTheme = getSavedTheme() ?? DEFAULT_THEME_ID;
applyThemeToDom(initialTheme);

export const useThemeStore = create<ThemeStore>((set, get) => ({
  theme: initialTheme,
  setTheme(theme) {
    applyThemeToDom(theme);
    saveTheme(theme);
    set({ theme });
  },
  toggleTheme() {
    const next: ThemeId = get().theme === 'cyber-board' ? 'warm-tabletop' : 'cyber-board';
    applyThemeToDom(next);
    saveTheme(next);
    set({ theme: next });
  }
}));
