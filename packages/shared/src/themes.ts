export type ThemeId = 'cyber-board' | 'warm-tabletop';

export interface ThemeMeta {
  id: ThemeId;
  name: string;
  description: string;
  badge: string;
}

export const DEFAULT_THEME_ID: ThemeId = 'cyber-board';

export const THEME_LIST: ThemeMeta[] = [
  {
    id: 'cyber-board',
    name: '赛博桌游',
    description: '深空暗夜底色与霓虹高亮，适合聚会暗光环境防刺眼',
    badge: '默认'
  },
  {
    id: 'warm-tabletop',
    name: '暖木桌游',
    description: '温暖胡桃木与羊皮纸质感，经典聚会桌面氛围',
    badge: '预留皮肤'
  }
];

export function isValidThemeId(value: string): value is ThemeId {
  return THEME_LIST.some((t) => t.id === value);
}
