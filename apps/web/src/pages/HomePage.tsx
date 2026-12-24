import { GAME_LIST } from '@xigames/games';
import type { GameId } from '@xigames/shared';
import { QrCode, ShieldCheck, Sparkles, Terminal } from 'lucide-react';
import { motion } from 'motion/react';
import { useEffect, useState, type PointerEvent } from 'react';
import { Link } from 'react-router';
import { BrandLogo } from '../components/BrandLogo';
import { GameEmblem } from '../components/GameIcons';
import { Badge } from '../components/ui';
import { GAME_VISUALS, HERO_TABLETOP_IMAGE } from '../lib/gameVisuals';
import { useSceneStore } from '../stores/sceneStore';

const FEATURED_GAMES: readonly { id: GameId; name: string }[] = [
  { id: 'undercover', name: '谁是卧底' },
  { id: 'one-night-werewolf', name: '一夜终极狼人' },
  { id: 'fake-artist', name: '卧底画画' },
  { id: 'most-likely', name: '今晚谁最像' },
  { id: 'wavelength', name: '心灵波长' },
  { id: 'taboo-head', name: '害你在心口难开' }
];

const MORE_GAMES = ['数字炸弹', '真心话大冒险', '聚会工具箱'] as const;

const TOTAL_GAMES_COUNT = GAME_LIST.length;

function handleSpotlightMove(e: PointerEvent<HTMLElement>) {
  if (e.pointerType !== 'mouse') return;
  const rect = e.currentTarget.getBoundingClientRect();
  e.currentTarget.style.setProperty('--spot-x', `${e.clientX - rect.left}px`);
  e.currentTarget.style.setProperty('--spot-y', `${e.clientY - rect.top}px`);
}

export function HomePage() {
  const [heroImgFailed, setHeroImgFailed] = useState(false);

  useEffect(() => {
    useSceneStore.getState().setMood('salon');
  }, []);

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-md fold:max-w-3xl short-landscape:max-w-4xl lg:max-w-5xl flex-col justify-between safe-x safe-pt safe-pb short-landscape:pt-2.5 short-landscape:pb-2.5">
      <header className="flex items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2.5">
          <BrandLogo className="h-10 w-10 short-landscape:h-8 short-landscape:w-8 shrink-0 rounded-xl shadow-sm" />
          <div className="min-w-0">
            <div className="flex items-baseline gap-2 tracking-wide">
              <span className="text-base sm:text-lg" style={{ color: 'var(--text-primary)' }}>
                嘻游宝盒
              </span>
              <span
                className="font-mono text-xs tracking-widest uppercase"
                style={{ color: 'var(--accent-gold)' }}
              >
                XiGames
              </span>
            </div>
            <div
              className="truncate text-xs short-landscape:hidden"
              style={{ color: 'var(--text-muted)' }}
            >
              暖木酒馆桌游盒 · 扫码开局
            </div>
          </div>
        </div>

        <Badge tone="gold" className="hidden xs:inline-flex">
          <Sparkles className="h-3 w-3 shrink-0" />
          <span>私密邀请制</span>
        </Badge>
      </header>

      <main className="my-auto py-4 xs:py-5 fold:py-7 short-landscape:py-2 space-y-4">
        <motion.div
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
          className="cyber-card-glow gilded-corner-frame overflow-hidden rounded-3xl p-4 xs:p-5 fold:p-7 lg:p-8 short-landscape:rounded-2xl short-landscape:p-4"
        >
          <div className="grid grid-cols-1 gap-5 xs:gap-6 fold:grid-cols-[minmax(0,1.08fr)_minmax(0,1fr)] fold:items-center fold:gap-7 short-landscape:grid-cols-[minmax(0,1.06fr)_minmax(0,1fr)] short-landscape:items-center short-landscape:gap-4 lg:gap-9">
            <div className="space-y-4 short-landscape:space-y-2.5">
              <div>
                <Badge tone="primary" className="shimmer-surface mb-3 sm:mb-4 short-landscape:mb-2">
                  <Sparkles className="h-3.5 w-3.5 shrink-0" />
                  <span>多人线下聚会专用 · 免安装即开即玩</span>
                </Badge>

                <h1 className="mb-2.5 sm:mb-3 short-landscape:mb-1.5 text-2xl xs:text-[26px] fold:text-3xl short-landscape:text-xl lg:text-4xl leading-tight tracking-tight">
                  把发牌、裁判和词库，
                  <br />
                  <span style={{ color: 'var(--accent-primary)' }}>交给桌面上的每部手机</span>
                </h1>

                <p
                  className="text-sm sm:text-base short-landscape:text-xs leading-relaxed"
                  style={{ color: 'var(--text-secondary)' }}
                >
                  本站点采用私密邀请制，不设公开大厅。请扫描房主现场出示的二维码，或直接点击群内分享的专属短链加入房间
                </p>
              </div>

              <div className="tavern-divider" aria-hidden="true" />

              <div className="space-y-2.5 short-landscape:space-y-2">
                <div
                  onPointerMove={handleSpotlightMove}
                  className="wood-interactive-card flex items-start gap-3 rounded-2xl border p-3.5 sm:p-4 short-landscape:rounded-xl short-landscape:p-2.5"
                  style={{
                    borderColor: 'var(--border-subtle)',
                    background: 'var(--bg-elevated)'
                  }}
                >
                  <div
                    className="relative z-10 mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border"
                    style={{
                      borderColor: 'var(--border-glow)',
                      background: 'color-mix(in srgb, var(--accent-primary) 11%, var(--bg-surface))'
                    }}
                  >
                    <QrCode className="h-4.5 w-4.5" style={{ color: 'var(--accent-primary)' }} />
                  </div>
                  <div className="relative z-10 min-w-0 text-xs sm:text-sm short-landscape:text-xs leading-relaxed">
                    <div className="text-sm sm:text-base short-landscape:text-sm">我是受邀玩家</div>
                    <div style={{ color: 'var(--text-muted)' }}>
                      使用微信 / 手机相机扫码，或打开房主发送的{' '}
                      <span className="font-mono" style={{ color: 'var(--text-secondary)' }}>
                        /j/...
                      </span>{' '}
                      短链即可选头像进房
                    </div>
                  </div>
                </div>

                <div
                  onPointerMove={handleSpotlightMove}
                  className="wood-interactive-card flex items-start gap-3 rounded-2xl border p-3.5 sm:p-4 short-landscape:rounded-xl short-landscape:p-2.5"
                  style={{
                    borderColor: 'var(--border-subtle)',
                    background: 'var(--bg-elevated)'
                  }}
                >
                  <div
                    className="relative z-10 mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border"
                    style={{
                      borderColor: 'var(--border-accent)',
                      background: 'color-mix(in srgb, var(--accent-gold) 12%, var(--bg-surface))'
                    }}
                  >
                    <ShieldCheck className="h-4.5 w-4.5" style={{ color: 'var(--accent-gold)' }} />
                  </div>
                  <div className="relative z-10 min-w-0 text-xs sm:text-sm short-landscape:text-xs leading-relaxed">
                    <div className="text-sm sm:text-base short-landscape:text-sm">
                      支持锁房与断线重连
                    </div>
                    <div style={{ color: 'var(--text-muted)' }}>
                      切微信、锁屏后重新打开原链接自动回到原座位，绝不中断对局
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* 暖木酒馆主视觉画幅与精选牌面画廊 */}
            <div className="space-y-3 short-landscape:space-y-2">
              <div
                className="relative overflow-hidden rounded-2xl border"
                style={{
                  borderColor: 'var(--border-glow)',
                  boxShadow: 'var(--glow-shadow)',
                  background: 'linear-gradient(135deg, #2a1a11 0%, #7c2d12 52%, #b8620a 100%)'
                }}
              >
                <div className="aspect-[16/10] w-full overflow-hidden">
                  {!heroImgFailed && (
                    <img
                      src={HERO_TABLETOP_IMAGE}
                      alt="暖木桌游聚会桌面插画"
                      loading="eager"
                      decoding="async"
                      onError={() => setHeroImgFailed(true)}
                      className="h-full w-full object-cover object-center transition-transform duration-700 hover:scale-[1.03]"
                    />
                  )}
                </div>
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0"
                  style={{
                    background:
                      'linear-gradient(180deg, rgba(24, 14, 8, 0.08) 0%, rgba(24, 14, 8, 0.04) 44%, rgba(24, 14, 8, 0.82) 100%)'
                  }}
                />
                <div
                  className="absolute inset-x-3 bottom-3 flex items-end justify-between gap-2 rounded-xl border px-3 py-2 backdrop-blur-md"
                  style={{
                    borderColor: 'var(--border-wood)',
                    background: 'rgba(42, 26, 17, 0.72)'
                  }}
                >
                  <div className="min-w-0">
                    <div className="text-sm sm:text-base" style={{ color: 'var(--text-on-wood)' }}>
                      暖木桌游剧场
                    </div>
                    <div className="text-xs" style={{ color: 'var(--text-on-wood-muted)' }}>
                      实时同步 · 防窥底牌 · 语音与 AI 主持
                    </div>
                  </div>
                  <Badge
                    tone="wood"
                    style={{
                      borderColor: 'rgba(255, 224, 168, 0.35)',
                      color: '#fde68a'
                    }}
                  >
                    {TOTAL_GAMES_COUNT} 款玩法
                  </Badge>
                </div>
              </div>

              <div
                className="rounded-2xl border p-3 short-landscape:p-2.5 space-y-2.5"
                style={{
                  borderColor: 'var(--border-subtle)',
                  background: 'var(--bg-elevated)'
                }}
              >
                <div className="flex items-center justify-between text-xs">
                  <span style={{ color: 'var(--text-secondary)' }}>精选桌游画廊</span>
                  <span style={{ color: 'var(--accent-gold)' }}>支持 AI 词库与主持</span>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  {FEATURED_GAMES.map((game) => {
                    const visual = GAME_VISUALS[game.id];
                    return (
                      <div
                        key={game.id}
                        className="group relative overflow-hidden rounded-xl border"
                        style={{
                          borderColor: 'var(--border-subtle)',
                          background: visual.fallbackGradient
                        }}
                      >
                        <div className="aspect-[16/10] w-full overflow-hidden">
                          <img
                            src={visual.coverImage}
                            alt={game.name}
                            loading="lazy"
                            decoding="async"
                            onError={(e) => {
                              e.currentTarget.style.display = 'none';
                            }}
                            className="h-full w-full object-cover object-center transition-transform duration-500 group-hover:scale-105"
                          />
                        </div>
                        <div
                          aria-hidden="true"
                          className="pointer-events-none absolute inset-0"
                          style={{
                            background:
                              'linear-gradient(180deg, transparent 28%, rgba(28, 17, 10, 0.84) 100%)'
                          }}
                        />
                        <div
                          className="absolute inset-x-1.5 bottom-1 flex items-center gap-1 text-xs"
                          style={{ color: 'var(--text-on-wood)' }}
                        >
                          <GameEmblem
                            gameId={game.id}
                            className="h-3.5 w-3.5 shrink-0 opacity-90"
                          />
                          <span className="truncate">{game.name}</span>
                        </div>
                      </div>
                    );
                  })}
                </div>
                <div className="flex flex-wrap items-center gap-1.5 text-xs">
                  <span style={{ color: 'var(--text-muted)' }}>更多内置：</span>
                  {MORE_GAMES.map((game) => (
                    <Badge key={game} tone="neutral">
                      {game}
                    </Badge>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </motion.div>
      </main>

      <footer
        className="flex flex-wrap items-center justify-between gap-2.5 text-xs"
        style={{ color: 'var(--text-muted)' }}
      >
        <span>私密邀请制桌游盒 · 扫码即玩</span>
        <Link
          to="/admin"
          className="btn-tavern btn-tavern-wood shimmer-surface min-h-11 shrink-0 rounded-xl px-4 py-2 text-xs sm:text-sm"
        >
          <Terminal className="h-3.5 w-3.5 shrink-0" style={{ color: '#fbbf24' }} />
          <span>工作台 / 登录开房</span>
        </Link>
      </footer>
    </div>
  );
}
