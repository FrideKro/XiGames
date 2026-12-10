import { useId } from 'react';

interface BrandLogoProps {
  /** badge: 深暖胡桃木圆角徽标底板；mark: 透明底纯图形标 */
  variant?: 'badge' | 'mark';
  className?: string;
}

export function BrandLogo({ variant = 'badge', className = 'h-10 w-10' }: BrandLogoProps) {
  const uid = useId().replace(/:/g, '');
  const bgId = `xigames-bg-${uid}`;
  const topId = `xigames-top-${uid}`;
  const leftId = `xigames-left-${uid}`;
  const rightId = `xigames-right-${uid}`;

  const mark = (
    <>
      <g>
        <path
          d="M59.2 16.4 Q64 13.6 68.8 16.4 L101.2 35.1 Q106 37.9 101.2 40.7 L68.8 59.4 Q64 62.2 59.2 59.4 L26.8 40.7 Q22 37.9 26.8 35.1 Z"
          fill={`url(#${topId})`}
        />
        <path
          d="M64 27.5 Q65.8 35.6 77.5 37.9 Q65.8 40.2 64 48.3 Q62.2 40.2 50.5 37.9 Q62.2 35.6 64 27.5 Z"
          fill="#fffaf5"
        />
      </g>
      <g>
        <path
          d="M23.5 49.4 Q23.5 44.2 28.1 46.8 L57.4 63.8 Q61.2 66 61.2 70.4 L61.2 106.8 Q61.2 111.8 56.8 109.2 L27.7 92.4 Q23.5 90 23.5 85.2 Z"
          fill={`url(#${leftId})`}
        />
        <path
          d="M34.8 64.5 L50 91.5 M33.4 84.5 L51.4 71.5"
          stroke="#fffaf5"
          strokeWidth={variant === 'badge' ? 5.6 : 5.2}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </g>
      <g>
        <path
          d="M66.8 70.4 Q66.8 66 70.6 63.8 L99.9 46.8 Q104.5 44.2 104.5 49.4 L104.5 85.2 Q104.5 90 100.3 92.4 L71.2 109.2 Q66.8 111.8 66.8 106.8 Z"
          fill={`url(#${rightId})`}
        />
        <path
          d="M79.8 70.9 L91.4 64.2 M85.6 67.6 L85.6 88.4 M79.8 91.8 L91.4 85.1"
          stroke="#fffaf5"
          strokeWidth={variant === 'badge' ? 5.6 : 5.2}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </g>
    </>
  );

  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 128 128"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      <defs>
        {variant === 'badge' && (
          <linearGradient id={bgId} x1="12" y1="8" x2="116" y2="120" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#3a271c" />
            <stop offset="100%" stopColor="#1f140e" />
          </linearGradient>
        )}
        <linearGradient id={topId} x1="28" y1="18" x2="100" y2="58" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#fbbf24" />
          <stop offset="55%" stopColor="#e58a14" />
          <stop offset="100%" stopColor="#c25e0a" />
        </linearGradient>
        <linearGradient id={leftId} x1="22" y1="44" x2="64" y2="112" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#ea580c" />
          <stop offset="100%" stopColor="#b43509" />
        </linearGradient>
        <linearGradient
          id={rightId}
          x1="64"
          y1="64"
          x2="106"
          y2="96"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0%" stopColor="#14b8a6" />
          <stop offset="100%" stopColor="#0f766e" />
        </linearGradient>
      </defs>

      {variant === 'badge' ? (
        <>
          <rect x="2" y="2" width="124" height="124" rx="28" fill={`url(#${bgId})`} />
          <rect
            x="4"
            y="4"
            width="120"
            height="120"
            rx="26"
            stroke="#e58a14"
            strokeOpacity="0.38"
            strokeWidth="2.5"
          />
          <g transform="translate(64 65) scale(0.88) translate(-64 -64)">{mark}</g>
        </>
      ) : (
        mark
      )}
    </svg>
  );
}
