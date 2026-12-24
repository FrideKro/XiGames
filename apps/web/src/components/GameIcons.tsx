import type { GameId } from '@xigames/shared';
import {
  Bomb,
  Crown,
  Drama,
  Flame,
  KeyRound,
  Link2,
  Mic,
  MoonStar,
  Package,
  Palette,
  PenTool,
  Radio,
  Scale,
  Target,
  type LucideIcon
} from 'lucide-react';

const GAME_ICON_MAP: Record<GameId, LucideIcon> = {
  undercover: Drama,
  'one-night-werewolf': MoonStar,
  'number-bomb': Bomb,
  'truth-or-dare': Flame,
  'party-toolbox': Package,
  'taboo-head': Crown,
  'fake-artist': Palette,
  wavelength: Radio,
  'most-likely': Target,
  'tall-tales': Mic,
  'duo-sync': Link2,
  'secret-missions': KeyRound,
  'minority-night': Scale,
  'who-said-it': PenTool
};

interface GameEmblemProps {
  gameId: GameId;
  className?: string;
}

export function GameEmblem({ gameId, className = 'h-4 w-4' }: GameEmblemProps) {
  const Icon = GAME_ICON_MAP[gameId];
  return <Icon aria-hidden="true" strokeWidth={1.85} className={className} />;
}

interface RankMedalIconProps {
  rank: 1 | 2 | 3;
  className?: string;
}

const MEDAL_STYLES: Record<1 | 2 | 3, { fill: string; rim: string; ribbon: string; star: string }> =
  {
    1: { fill: '#b8620a', rim: '#fde68a', ribbon: '#b93815', star: '#fffaf2' },
    2: { fill: '#0f6e66', rim: '#99f6e4', ribbon: '#3b4f4e', star: '#f0fdfa' },
    3: { fill: '#7c4a26', rim: '#e6be9a', ribbon: '#59341d', star: '#fff7ed' }
  };

export function RankMedalIcon({ rank, className = 'h-6 w-6' }: RankMedalIconProps) {
  const m = MEDAL_STYLES[rank];
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 28 28"
      fill="none"
      aria-label={`第 ${rank} 名奖章`}
      role="img"
      className={className}
    >
      {/* 缎带 */}
      <path d="M9 17 L6.5 26 L12 23.2 L14 25 L14 17 Z" fill={m.ribbon} />
      <path d="M19 17 L21.5 26 L16 23.2 L14 25 L14 17 Z" fill={m.ribbon} fillOpacity="0.86" />
      {/* 鎏金火漆圆章 */}
      <circle cx="14" cy="11.5" r="9.2" fill={m.fill} stroke={m.rim} strokeWidth="1.5" />
      <circle cx="14" cy="11.5" r="6.8" stroke={m.rim} strokeOpacity="0.45" strokeWidth="0.9" />
      {rank === 1 ? (
        <path
          d="M9.6 13.8 L10.3 9.2 L12.7 11.1 L14 8.2 L15.3 11.1 L17.7 9.2 L18.4 13.8 Z"
          fill={m.star}
        />
      ) : rank === 2 ? (
        <path
          d="M14 7.4 L15.6 10.6 L18.8 11.5 L15.6 12.4 L14 15.6 L12.4 12.4 L9.2 11.5 L12.4 10.6 Z"
          fill={m.star}
        />
      ) : (
        <path d="M14 8 L17.4 11.5 L14 15 L10.6 11.5 Z" fill={m.star} />
      )}
    </svg>
  );
}

interface EmptyTabletopIllustrationProps {
  variant: 'rooms' | 'search' | 'records';
  className?: string;
}

export function EmptyTabletopIllustration({
  variant,
  className = 'h-24 w-36'
}: EmptyTabletopIllustrationProps) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 144 96"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      {/* 暖木桌面底影 */}
      <ellipse cx="72" cy="80" rx="54" ry="8" fill="#6c4423" fillOpacity="0.12" />

      {variant === 'rooms' && (
        <g>
          {/* 敞开的小型桌游空牌盒 */}
          <path
            d="M42 46 L72 60 L102 46 L102 68 Q72 82 42 68 Z"
            fill="#e3d5c0"
            stroke="#8a5a30"
            strokeWidth="1.6"
            strokeLinejoin="round"
          />
          <path d="M72 60 L72 79" stroke="#8a5a30" strokeOpacity="0.55" strokeWidth="1.4" />
          <path
            d="M42 46 L72 32 L102 46 L72 60 Z"
            fill="#fffaf2"
            stroke="#b8620a"
            strokeWidth="1.5"
            strokeLinejoin="round"
          />
          {/* 掀起的盒盖 */}
          <path
            d="M42 46 L34 25 L64 14 L72 32 Z"
            fill="#b93815"
            fillOpacity="0.14"
            stroke="#b93815"
            strokeWidth="1.6"
            strokeLinejoin="round"
          />
          {/* 旁置黄铜六面骰 */}
          <rect
            x="96"
            y="58"
            width="18"
            height="18"
            rx="4"
            fill="#fffaf2"
            stroke="#b8620a"
            strokeWidth="1.5"
            transform="rotate(14 105 67)"
          />
          <circle cx="101.5" cy="64" r="1.4" fill="#b93815" />
          <circle cx="108" cy="69.5" r="1.4" fill="#241710" />
          <circle cx="105" cy="67" r="1.4" fill="#b8620a" />
          {/* 悬浮四芒星微光 */}
          <path
            d="M72 22 L73.8 27 L78.5 28.5 L73.8 30 L72 35 L70.2 30 L65.5 28.5 L70.2 27 Z"
            fill="#b8620a"
            fillOpacity="0.72"
          />
        </g>
      )}

      {variant === 'search' && (
        <g>
          {/* 散落牌卡 */}
          <rect
            x="30"
            y="30"
            width="36"
            height="48"
            rx="6"
            fill="#e3d5c0"
            stroke="#8a5a30"
            strokeWidth="1.5"
            transform="rotate(-12 48 54)"
          />
          <rect
            x="58"
            y="24"
            width="38"
            height="50"
            rx="6"
            fill="#fffaf2"
            stroke="#b8620a"
            strokeWidth="1.6"
            transform="rotate(6 77 49)"
          />
          <path
            d="M68 42 L84 44 M67 49 L81 51 M66 56 L77 57.5"
            stroke="#6c5342"
            strokeOpacity="0.45"
            strokeWidth="1.6"
            strokeLinecap="round"
          />
          {/* 黄铜放大镜 */}
          <circle
            cx="84"
            cy="46"
            r="17"
            fill="#fffaf2"
            fillOpacity="0.72"
            stroke="#b93815"
            strokeWidth="2.4"
          />
          <circle
            cx="84"
            cy="46"
            r="12.5"
            stroke="#b8620a"
            strokeOpacity="0.35"
            strokeWidth="1.2"
          />
          <path d="M96.5 58.5 L112 73" stroke="#2a1a11" strokeWidth="4.2" strokeLinecap="round" />
          <path d="M77 40 Q81 36 86 37" stroke="#b8620a" strokeWidth="1.4" strokeLinecap="round" />
        </g>
      )}

      {variant === 'records' && (
        <g>
          {/* 羊皮纸战报卷轴 */}
          <rect
            x="38"
            y="22"
            width="62"
            height="52"
            rx="8"
            fill="#fffaf2"
            stroke="#8a5a30"
            strokeWidth="1.6"
          />
          <rect
            x="34"
            y="18"
            width="70"
            height="8"
            rx="4"
            fill="#e3d5c0"
            stroke="#b8620a"
            strokeWidth="1.5"
          />
          <rect
            x="34"
            y="70"
            width="70"
            height="8"
            rx="4"
            fill="#e3d5c0"
            stroke="#b8620a"
            strokeWidth="1.5"
          />
          <path
            d="M49 38 L85 38 M49 48 L79 48 M49 58 L69 58"
            stroke="#6c5342"
            strokeOpacity="0.45"
            strokeWidth="1.8"
            strokeLinecap="round"
          />
          {/* 火漆朱砂印章 */}
          <circle cx="86" cy="59" r="7" fill="#b93815" stroke="#fde68a" strokeWidth="1.2" />
          {/* 斜置复古钢笔 */}
          <path
            d="M94 46 L112 22 L117 26 L99 50 L91 53 Z"
            fill="#0f6e66"
            stroke="#241710"
            strokeWidth="1.3"
            strokeLinejoin="round"
          />
          <path d="M94 46 L99 50" stroke="#fde68a" strokeWidth="1.5" />
        </g>
      )}
    </svg>
  );
}
