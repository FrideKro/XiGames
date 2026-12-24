import type { ReactNode } from 'react';

interface TokenPalette {
  bg: string;
  ring: string;
  rim: string;
  ink: string;
  accent: string;
}

const TOKEN_PALETTES: Record<string, TokenPalette> = {
  '🦊': { bg: '#6e2812', ring: '#d97706', rim: '#f59e0b', ink: '#fff7ed', accent: '#f97316' },
  '🐱': { bg: '#6b3e0e', ring: '#d97706', rim: '#fbbf24', ink: '#fffbeb', accent: '#f59e0b' },
  '🐼': { bg: '#26211c', ring: '#a1887f', rim: '#d6c7b8', ink: '#faf5ef', accent: '#524338' },
  '🦉': { bg: '#133d3a', ring: '#14b8a6', rim: '#5eead4', ink: '#f0fdfa', accent: '#f59e0b' },
  '🐺': { bg: '#263238', ring: '#90a4ae', rim: '#cfd8dc', ink: '#eceff1', accent: '#c2410c' },
  '🐸': { bg: '#1f4229', ring: '#4ade80', rim: '#86efac', ink: '#f0fdf4', accent: '#fbbf24' },
  '🦄': { bg: '#4a2136', ring: '#e879a8', rim: '#fbcfe8', ink: '#fdf2f8', accent: '#fbbf24' },
  '🐙': { bg: '#1c2b45', ring: '#38bdf8', rim: '#93c5fd', ink: '#eff6ff', accent: '#fb923c' },
  '👾': { bg: '#3c2415', ring: '#f59e0b', rim: '#fde68a', ink: '#fef3c7', accent: '#2dd4bf' },
  '🤖': { bg: '#332c24', ring: '#d97706', rim: '#fcd34d', ink: '#fefce8', accent: '#14b8a6' },
  '🕵️': { bg: '#2b1e16', ring: '#d97706', rim: '#f59e0b', ink: '#fff7ed', accent: '#b93815' },
  '🎭': { bg: '#4d1924', ring: '#e58a14', rim: '#fde68a', ink: '#fffaf2', accent: '#0f766e' },
  '🎲': { bg: '#402514', ring: '#e58a14', rim: '#fcd34d', ink: '#fffaf2', accent: '#b93815' },
  '🛡️': { bg: '#3d1c12', ring: '#d97706', rim: '#fde68a', ink: '#fffaf2', accent: '#0f766e' }
};

function renderTokenGlyph(avatar: string, p: TokenPalette): ReactNode {
  switch (avatar) {
    case '🦊':
      return (
        <g>
          <path d="M18 19 L28 27 L20 35 Z" fill={p.accent} />
          <path d="M46 19 L36 27 L44 35 Z" fill={p.accent} />
          <path d="M20 32 L32 23 L44 32 L38 45 L32 48 L26 45 Z" fill={p.ink} />
          <path d="M20 32 L32 23 L44 32 L38 35 L32 30 L26 35 Z" fill={p.accent} />
          <circle cx="27" cy="36" r="2.2" fill={p.bg} />
          <circle cx="37" cy="36" r="2.2" fill={p.bg} />
          <path d="M29 42 L32 45 L35 42 Z" fill={p.bg} />
        </g>
      );
    case '🐱':
      return (
        <g>
          <path d="M19 20 L29 26 L21 34 Z" fill={p.ink} />
          <path d="M45 20 L35 26 L43 34 Z" fill={p.ink} />
          <ellipse cx="32" cy="36" rx="14" ry="11.5" fill={p.ink} />
          <circle cx="26.5" cy="34.5" r="2.1" fill={p.bg} />
          <circle cx="37.5" cy="34.5" r="2.1" fill={p.bg} />
          <path d="M30 39 L32 41.5 L34 39 Z" fill={p.accent} />
          <path
            d="M18 37 L24 38.5 M18 41.5 L24 40.5 M46 37 L40 38.5 M46 41.5 L40 40.5"
            stroke={p.bg}
            strokeWidth="1.8"
            strokeLinecap="round"
          />
        </g>
      );
    case '🐼':
      return (
        <g>
          <circle cx="21" cy="23" r="5.5" fill={p.accent} stroke={p.ring} strokeWidth="1.2" />
          <circle cx="43" cy="23" r="5.5" fill={p.accent} stroke={p.ring} strokeWidth="1.2" />
          <ellipse cx="32" cy="36" rx="14" ry="12" fill={p.ink} />
          <ellipse cx="26" cy="34" rx="4.2" ry="3.3" fill={p.bg} transform="rotate(-14 26 34)" />
          <ellipse cx="38" cy="34" rx="4.2" ry="3.3" fill={p.bg} transform="rotate(14 38 34)" />
          <circle cx="26.5" cy="33.8" r="1.4" fill={p.ink} />
          <circle cx="37.5" cy="33.8" r="1.4" fill={p.ink} />
          <path d="M29.5 40.5 Q32 43.2 34.5 40.5 Z" fill={p.bg} />
        </g>
      );
    case '🦉':
      return (
        <g>
          <path d="M19 20 L27 25 L21 31 Z M45 20 L37 25 L43 31 Z" fill={p.accent} />
          <ellipse cx="32" cy="35.5" rx="13.5" ry="12.5" fill={p.ink} />
          <circle cx="26" cy="33.5" r="5.2" fill={p.bg} />
          <circle cx="38" cy="33.5" r="5.2" fill={p.bg} />
          <circle cx="26" cy="33.5" r="2.4" fill={p.accent} />
          <circle cx="38" cy="33.5" r="2.4" fill={p.accent} />
          <path d="M29.5 39 L32 44.2 L34.5 39 Z" fill={p.accent} />
        </g>
      );
    case '🐺':
      return (
        <g>
          <path d="M18 18 L27 26 L20 35 Z" fill={p.ink} />
          <path d="M46 18 L37 26 L44 35 Z" fill={p.ink} />
          <path d="M21 31 L32 24 L43 31 L40 43 L32 49 L24 43 Z" fill={p.ink} />
          <path d="M21 31 L32 37 L43 31 L38 26 L32 31 L26 26 Z" fill={p.bg} fillOpacity="0.22" />
          <path d="M24.5 33.5 L28.5 35 L25 36.2 Z" fill={p.accent} />
          <path d="M39.5 33.5 L35.5 35 L39 36.2 Z" fill={p.accent} />
          <path d="M29 42.5 L32 46 L35 42.5 Z" fill={p.bg} />
        </g>
      );
    case '🐸':
      return (
        <g>
          <circle cx="23" cy="24" r="5.6" fill={p.ink} />
          <circle cx="41" cy="24" r="5.6" fill={p.ink} />
          <circle cx="23" cy="23.5" r="2.6" fill={p.bg} />
          <circle cx="41" cy="23.5" r="2.6" fill={p.bg} />
          <ellipse cx="32" cy="36.5" rx="15" ry="10.5" fill={p.ink} />
          <path
            d="M23 39 Q32 44.5 41 39"
            stroke={p.bg}
            strokeWidth="2.4"
            strokeLinecap="round"
            fill="none"
          />
          <circle cx="27" cy="33.5" r="1.4" fill={p.bg} />
          <circle cx="37" cy="33.5" r="1.4" fill={p.bg} />
        </g>
      );
    case '🦄':
      return (
        <g>
          <path d="M32 14 L36 27 L28 27 Z" fill={p.accent} />
          <path d="M22 45 L22 30 Q22 23 32 23 Q42 23 42 32 L42 40 Q42 45 36 45 Z" fill={p.ink} />
          <path d="M22 29 Q17 31 19 37 Q21 39 24 37 Z" fill={p.ring} />
          <circle cx="34.5" cy="32.5" r="2.1" fill={p.bg} />
          <path d="M38 38.5 L41 38.5" stroke={p.bg} strokeWidth="2" strokeLinecap="round" />
        </g>
      );
    case '🐙':
      return (
        <g>
          <circle cx="32" cy="28" r="11" fill={p.ink} />
          <path
            d="M20 35 Q18 44 23 45 M26 36 Q26 46 29 46 M38 36 Q38 46 35 46 M44 35 Q46 44 41 45"
            stroke={p.ink}
            strokeWidth="3.6"
            strokeLinecap="round"
            fill="none"
          />
          <circle cx="27.5" cy="28.5" r="2.2" fill={p.bg} />
          <circle cx="36.5" cy="28.5" r="2.2" fill={p.bg} />
          <circle cx="32" cy="33" r="1.8" fill={p.accent} />
        </g>
      );
    case '👾':
      return (
        <g fill={p.ink}>
          <rect x="22" y="20" width="4" height="4" rx="1" />
          <rect x="38" y="20" width="4" height="4" rx="1" />
          <rect x="19" y="24" width="26" height="16" rx="3" />
          <rect x="15" y="29" width="4" height="9" rx="1.5" />
          <rect x="45" y="29" width="4" height="9" rx="1.5" />
          <rect x="22" y="40" width="6" height="5" rx="1.2" />
          <rect x="36" y="40" width="6" height="5" rx="1.2" />
          <rect x="24" y="29" width="4.5" height="4.5" rx="1" fill={p.bg} />
          <rect x="35.5" y="29" width="4.5" height="4.5" rx="1" fill={p.bg} />
          <rect x="29" y="35.5" width="6" height="2.4" rx="1" fill={p.accent} />
        </g>
      );
    case '🤖':
      return (
        <g>
          <path d="M32 16 L32 22" stroke={p.ring} strokeWidth="2.4" strokeLinecap="round" />
          <circle cx="32" cy="15" r="2.6" fill={p.accent} />
          <rect x="19" y="22" width="26" height="22" rx="6" fill={p.ink} />
          <rect x="23" y="28" width="18" height="8" rx="4" fill={p.bg} />
          <circle cx="27.5" cy="32" r="2.3" fill={p.accent} />
          <circle cx="36.5" cy="32" r="2.3" fill={p.accent} />
          <path d="M27 40 L37 40" stroke={p.bg} strokeWidth="2" strokeLinecap="round" />
          <rect x="15" y="29" width="3.5" height="8" rx="1.5" fill={p.ring} />
          <rect x="45.5" y="29" width="3.5" height="8" rx="1.5" fill={p.ring} />
        </g>
      );
    case '🕵️':
      return (
        <g>
          <path d="M21 28 L24.5 18 Q32 15.5 39.5 18 L43 28 Z" fill={p.ink} />
          <path d="M22.5 25 L41.5 25" stroke={p.accent} strokeWidth="2.8" />
          <ellipse cx="32" cy="28.5" rx="16.5" ry="3.2" fill={p.ink} />
          <path
            d="M21 35.5 L43 35.5 Q41 44 32 45 Q23 44 21 35.5 Z"
            fill={p.bg}
            stroke={p.ring}
            strokeWidth="1.5"
          />
          <circle cx="26.8" cy="38.5" r="2.2" fill={p.ink} />
          <circle cx="37.2" cy="38.5" r="2.2" fill={p.ink} />
        </g>
      );
    case '🎭':
      return (
        <g>
          <path d="M17 24 Q24 20 31 24 L30 37 Q24 44 17 37 Z" fill={p.ink} />
          <path
            d="M20.5 30 L23.5 30 M25.5 30 L28.2 30"
            stroke={p.bg}
            strokeWidth="1.8"
            strokeLinecap="round"
          />
          <path
            d="M20.5 36.5 Q24 33.5 27.5 36.5"
            stroke={p.bg}
            strokeWidth="1.8"
            strokeLinecap="round"
            fill="none"
          />
          <path
            d="M33 21 Q40 17 47 21 L46 34 Q40 42 33 34 Z"
            fill={p.accent}
            stroke={p.rim}
            strokeWidth="1.2"
          />
          <path
            d="M36.5 27 L39.2 27 M41.2 27 L44 27"
            stroke={p.ink}
            strokeWidth="1.8"
            strokeLinecap="round"
          />
          <path
            d="M36.5 31.8 Q40 35.2 43.5 31.8"
            stroke={p.ink}
            strokeWidth="1.8"
            strokeLinecap="round"
            fill="none"
          />
        </g>
      );
    case '🎲':
      return (
        <g>
          <rect
            x="19"
            y="19"
            width="26"
            height="26"
            rx="6"
            fill={p.ink}
            transform="rotate(-8 32 32)"
          />
          <circle cx="26" cy="26" r="2.4" fill={p.accent} />
          <circle cx="38" cy="24.5" r="2.4" fill={p.bg} />
          <circle cx="32" cy="32" r="2.4" fill={p.accent} />
          <circle cx="26" cy="39.5" r="2.4" fill={p.bg} />
          <circle cx="38" cy="38" r="2.4" fill={p.accent} />
        </g>
      );
    case '🛡️':
      return (
        <g>
          <path d="M32 15 L46 21 L44 36 Q38 45 32 49 Q26 45 20 36 L18 21 Z" fill={p.ink} />
          <path
            d="M32 20 L41 24 L39.5 34.5 Q36 41 32 44 Q28 41 24.5 34.5 L23 24 Z"
            fill={p.accent}
          />
          <path
            d="M32 25 L34.2 30.8 L39 32 L34.2 33.2 L32 39 L29.8 33.2 L25 32 L29.8 30.8 Z"
            fill={p.ink}
          />
        </g>
      );
    default:
      return null;
  }
}

const TOKEN_LABELS: Record<string, string> = {
  '🦊': '赤陶灵狐',
  '🐱': '琥珀橘猫',
  '🐼': '墨竹熊猫',
  '🦉': '松石夜枭',
  '🐺': '烟青苍狼',
  '🐸': '苔绿树蛙',
  '🦄': '鎏金独角兽',
  '🐙': '深海章鱼',
  '👾': '琥珀像素怪',
  '🤖': '发条机械人',
  '🕵️': '礼帽侦探',
  '🎭': '剧场双面具',
  '🎲': '六面黄铜骰',
  '🛡️': '火漆纹章盾'
};

export function hasPresetAvatarSvg(avatar?: string | null): boolean {
  if (!avatar) return false;
  return Object.prototype.hasOwnProperty.call(TOKEN_PALETTES, avatar);
}

export function getPresetAvatarLabel(avatar: string): string {
  return TOKEN_LABELS[avatar] ?? avatar;
}

interface TabletopAvatarSvgProps {
  avatar: string;
  className?: string;
  label?: string;
}

export function TabletopAvatarSvg({
  avatar,
  className = 'h-full w-full',
  label
}: TabletopAvatarSvgProps) {
  const palette = TOKEN_PALETTES[avatar];
  if (!palette) return null;

  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 64 64"
      fill="none"
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      className={className}
    >
      {/* 镶铜珐琅圆角桌游棋子底座（零 defs，百人同屏零 ID 冲突） */}
      <rect x="0" y="0" width="64" height="64" fill={palette.bg} />
      <circle cx="32" cy="14" r="26" fill="#fffaf0" fillOpacity="0.06" />
      <circle cx="32" cy="32" r="27" stroke={palette.ring} strokeOpacity="0.52" strokeWidth="1.6" />
      <circle cx="32" cy="32" r="23.5" stroke={palette.rim} strokeOpacity="0.24" strokeWidth="1" />
      {renderTokenGlyph(avatar, palette)}
    </svg>
  );
}
