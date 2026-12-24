import { useId } from 'react';

interface BrandLogoProps {
  /** badge: 深焙胡桃木圆角徽标底板；mark: 透明底纯图形标 */
  variant?: 'badge' | 'mark';
  className?: string;
}

export function BrandLogo({ variant = 'badge', className = 'h-10 w-10' }: BrandLogoProps) {
  const uid = useId().replace(/:/g, '');
  const bgId = `xigames-bg-${uid}`;
  const lidId = `xigames-lid-${uid}`;
  const rimId = `xigames-rim-${uid}`;
  const seamId = `xigames-seam-${uid}`;
  const leftId = `xigames-left-${uid}`;
  const rightId = `xigames-right-${uid}`;

  const mark = (
    <>
      {variant === 'mark' && (
        <path d="M31 44.5 L64 63.2 L97 44.5 L64 58.6 Z" fill={`url(#${seamId})`} />
      )}
      <g>
        <path
          d="M59.4 16.2 Q64 13.5 68.6 16.2 L100.8 34.8 Q105.4 37.5 100.8 40.2 L68.6 58.8 Q64 61.5 59.4 58.8 L27.2 40.2 Q22.6 37.5 27.2 34.8 Z"
          fill={`url(#${lidId})`}
        />
        {variant === 'mark' && (
          <path
            d="M61.1 20.6 Q64 18.9 66.9 20.6 L93.2 35.8 Q96.1 37.5 93.2 39.2 L66.9 54.4 Q64 56.1 61.1 54.4 L34.8 39.2 Q31.9 37.5 34.8 35.8 Z"
            stroke={`url(#${rimId})`}
            strokeWidth="1.4"
            fill="none"
          />
        )}
        <path
          d="M64 26.8 L67.1 35.7 L79 37.5 L67.1 39.3 L64 48.2 L60.9 39.3 L49 37.5 L60.9 35.7 Z"
          fill="#fffaf2"
        />
      </g>
      <g>
        <path
          d="M23.5 50.6 Q23.5 45.4 28 48 L57.5 65 Q61.2 67.2 61.2 71.5 L61.2 106.4 Q61.2 111.2 57 108.8 L27.8 91.9 Q23.5 89.4 23.5 84.6 Z"
          fill={`url(#${leftId})`}
        />
        {variant === 'mark' && (
          <path
            d="M27.8 49.8 L56.8 66.5 Q59.6 68.1 59.6 71.3 L59.6 105.4"
            stroke="#fde68a"
            strokeOpacity="0.32"
            strokeWidth="1.2"
            strokeLinecap="round"
            fill="none"
          />
        )}
        <path
          d="M32.4 63.3 L37.3 66.1 L42.4 76.2 L47.5 72 L52.4 74.8 L45.3 80.5 L52.8 94.3 L47.7 91.4 L42.4 81.1 L37 85.4 L32 82.5 L39.4 76.7 Z"
          fill="#fffaf2"
        />
      </g>
      <g>
        <path
          d="M66.8 71.5 Q66.8 67.2 70.5 65 L100 48 Q104.5 45.4 104.5 50.6 L104.5 84.6 Q104.5 89.4 100.2 91.9 L71 108.8 Q66.8 111.2 66.8 106.4 Z"
          fill={`url(#${rightId})`}
        />
        {variant === 'mark' && (
          <path
            d="M68.4 105.4 L68.4 71.3 Q68.4 68.1 71.2 66.5 L100.2 49.8"
            stroke="#ccfbf1"
            strokeOpacity="0.28"
            strokeWidth="1.2"
            strokeLinecap="round"
            fill="none"
          />
        )}
        <path
          d="M79 68.7 L92.2 61.1 L92.2 65.5 L88 67.9 L88 85.4 L92.2 83 L92.2 87.4 L79 95 L79 90.6 L83.2 88.2 L83.2 70.7 L79 73.1 Z"
          fill="#fffaf2"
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
          <linearGradient id={bgId} x1="10" y1="6" x2="118" y2="122" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#321f15" />
            <stop offset="100%" stopColor="#170e09" />
          </linearGradient>
        )}
        <linearGradient id={lidId} x1="26" y1="15" x2="102" y2="57" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#fde68a" />
          <stop offset="50%" stopColor="#e58a14" />
          <stop offset="100%" stopColor="#9a4a06" />
        </linearGradient>
        {variant === 'mark' && (
          <>
            <linearGradient
              id={rimId}
              x1="26"
              y1="36"
              x2="102"
              y2="58"
              gradientUnits="userSpaceOnUse"
            >
              <stop offset="0%" stopColor="#fff8eb" stopOpacity="0.72" />
              <stop offset="50%" stopColor="#fbbf24" stopOpacity="0.92" />
              <stop offset="100%" stopColor="#b45309" stopOpacity="0.55" />
            </linearGradient>
            <linearGradient
              id={seamId}
              x1="28"
              y1="45"
              x2="100"
              y2="63"
              gradientUnits="userSpaceOnUse"
            >
              <stop offset="0%" stopColor="#fbbf24" stopOpacity="0.2" />
              <stop offset="50%" stopColor="#fef3c7" stopOpacity="0.92" />
              <stop offset="100%" stopColor="#fbbf24" stopOpacity="0.2" />
            </linearGradient>
          </>
        )}
        <linearGradient id={leftId} x1="22" y1="45" x2="62" y2="112" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#d9481a" />
          <stop offset="58%" stopColor="#b43210" />
          <stop offset="100%" stopColor="#8a2209" />
        </linearGradient>
        <linearGradient
          id={rightId}
          x1="66"
          y1="48"
          x2="105"
          y2="110"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0%" stopColor="#15968a" />
          <stop offset="58%" stopColor="#0f6e66" />
          <stop offset="100%" stopColor="#0b524c" />
        </linearGradient>
      </defs>

      {variant === 'badge' ? (
        <>
          <rect x="2" y="2" width="124" height="124" rx="30" fill={`url(#${bgId})`} />
          <rect
            x="5"
            y="5"
            width="118"
            height="118"
            rx="27"
            stroke="#e58a14"
            strokeOpacity="0.45"
            strokeWidth="2.2"
          />
          <g transform="translate(64 65) scale(0.86) translate(-64 -64)">{mark}</g>
        </>
      ) : (
        mark
      )}
    </svg>
  );
}
