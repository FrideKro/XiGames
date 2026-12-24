import type { GameId } from '@xigames/shared';
import { Sparkles } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { getGameVisual } from '../lib/gameVisuals';
import { GameEmblem } from './GameIcons';

interface GameCoverBannerProps {
  gameId: GameId;
  gameName: string;
  heightClass?: string;
  roundedClass?: string;
  showSceneTag?: boolean;
  aiPowered?: boolean;
  topRight?: ReactNode;
  children?: ReactNode;
  interactiveZoom?: boolean;
  priority?: boolean;
}

export function GameCoverBanner({
  gameId,
  gameName,
  heightClass = 'h-32 sm:h-36',
  roundedClass = 'rounded-2xl',
  showSceneTag = true,
  aiPowered = false,
  topRight,
  children,
  interactiveZoom = false,
  priority = false
}: GameCoverBannerProps) {
  const visual = getGameVisual(gameId);
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const [loadedSrc, setLoadedSrc] = useState<string | null>(null);
  const showImage = failedSrc !== visual.coverImage;
  const isLoaded = loadedSrc === visual.coverImage;

  return (
    <div
      className={`relative w-full overflow-hidden ${heightClass} ${roundedClass}`}
      style={{ background: visual.fallbackGradient }}
    >
      {!showImage && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 flex items-center justify-center opacity-20"
          style={{ color: '#fffaf2' }}
        >
          <GameEmblem gameId={gameId} className="h-16 w-16" />
        </div>
      )}

      {showImage && (
        <img
          ref={(el) => {
            if (el && el.complete && el.naturalWidth > 0 && loadedSrc !== visual.coverImage) {
              setLoadedSrc(visual.coverImage);
            }
          }}
          src={visual.coverImage}
          alt={`${gameName} 桌游场景插画`}
          loading={priority ? 'eager' : 'lazy'}
          decoding="async"
          onLoad={() => setLoadedSrc(visual.coverImage)}
          onError={() => setFailedSrc(visual.coverImage)}
          className={`h-full w-full object-cover object-center transition-all duration-500 ease-out ${
            isLoaded || priority ? 'opacity-100' : 'opacity-0'
          } ${interactiveZoom ? 'group-hover:scale-105' : ''}`}
        />
      )}

      {/* 暖木剧场柔光叠层与底部渐变过渡，确保文字与标签始终清晰可读 */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'linear-gradient(180deg, rgba(43, 30, 22, 0.14) 0%, rgba(43, 30, 22, 0.08) 42%, rgba(43, 30, 22, 0.62) 100%)'
        }}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-px"
        style={{ background: 'rgba(255, 250, 240, 0.35)' }}
      />

      {/* 左上角场景标签与 AI 徽章 */}
      {(showSceneTag || aiPowered) && (
        <div className="absolute left-2.5 top-2.5 flex flex-wrap items-center gap-1.5">
          {showSceneTag && (
            <span
              className="rounded-full border px-2.5 py-0.5 text-xs backdrop-blur-md"
              style={{
                borderColor: 'rgba(255, 250, 245, 0.28)',
                background: 'rgba(43, 30, 22, 0.56)',
                color: '#fffaf5'
              }}
            >
              {visual.sceneTag}
            </span>
          )}
          {aiPowered && (
            <span
              className="inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs backdrop-blur-md"
              style={{
                borderColor: 'rgba(251, 191, 36, 0.45)',
                background: 'rgba(120, 53, 15, 0.72)',
                color: '#fef3c7'
              }}
            >
              <Sparkles className="h-3 w-3 shrink-0" />
              <span>AI 赋能</span>
            </span>
          )}
        </div>
      )}

      {topRight && <div className="absolute right-2.5 top-2.5">{topRight}</div>}

      {children && <div className="absolute inset-x-3 bottom-2.5">{children}</div>}
    </div>
  );
}
