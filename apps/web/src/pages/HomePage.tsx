import type { GameId } from '@xigames/shared';
import { QrCode, ShieldCheck, Sparkles, Terminal } from 'lucide-react';
import { motion } from 'motion/react';
import { useEffect, useState, type PointerEvent } from 'react';
import { Link } from 'react-router';
import { GAME_VISUALS, HERO_TABLETOP_IMAGE } from '../lib/gameVisuals';
import { useSceneStore } from '../stores/sceneStore';

const FEATURED_GAMES: readonly { id: GameId; name: string }[] = [
  { id: 'undercover', name: '谁是卧底' },
  { id: 'one-night-werewolf', name: '一夜终极狼人' },
  { id: 'turtle-soup', name: '海龟汤' },
  { id: 'codenames', name: '行动代号' },
  { id: 'wavelength', name: '心灵波长' },
  { id: 'infinite-script', name: '无限副本' }
];

const MORE_GAMES = [
  '瞎掰王',
  '数字炸弹',
  '真心话大冒险',
  '聚会工具箱',
  '头上禁词',
  '假面画家',
  '画画传声筒'
] as const;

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
          <div
            className="shimmer-surface flex h-10 w-10 short-landscape:h-8 short-landscape:w-8 shrink-0 items-center justify-center rounded-xl border font-mono text-sm shadow-sm"
            style={{
              borderColor: 'var(--border-glow)',
              background:
                'linear-gradient(145deg, var(--bg-elevated) 0%, color-mix(in srgb, var(--accent-primary) 12%, var(--bg-elevated)) 100%)',
              color: 'var(--accent-primary)'
            }}
          >
            XI
          </div>
          <div className="min-w-0">
            <div className="flex items-baseline gap-1.5 tracking-wide">
              <span className="text-base">嘻游宝盒</span>
              <span className="text-xs" style={{ color: 'var(--text-muted)' }}>
                XiGames
              </span>
            </div>
            <div
              className="truncate text-xs short-landscape:hidden"
              style={{ color: 'var(--text-muted)' }}
            >
              扫码开盒 · 好友开局
            </div>
          </div>
        </div>

        <span
          className="hidden xs:inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs"
          style={{
            borderColor: 'var(--border-subtle)',
            background: 'var(--bg-surface)',
            color: 'var(--text-muted)'
          }}
        >
          <Sparkles className="h-3.5 w-3.5 shrink-0" style={{ color: 'var(--accent-gold)' }} />
          <span>内置 13 款桌游</span>
        </span>
      </header>

      <main className="my-auto py-4 xs:py-5 fold:py-7 short-landscape:py-2 space-y-4">
        <motion.div
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
          className="cyber-card-glow overflow-hidden rounded-3xl p-4 xs:p-5 fold:p-7 lg:p-8 short-landscape:rounded-2xl short-landscape:p-4"
        >
          <div className="grid grid-cols-1 gap-5 xs:gap-6 fold:grid-cols-[minmax(0,1.08fr)_minmax(0,1fr)] fold:items-center fold:gap-7 short-landscape:grid-cols-[minmax(0,1.06fr)_minmax(0,1fr)] short-landscape:items-center short-landscape:gap-4 lg:gap-9">
            <div className="space-y-4 short-landscape:space-y-2.5">
              <div>
                <div
                  className="shimmer-surface mb-3 sm:mb-4 short-landscape:mb-2 inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs"
                  style={{
                    borderColor: 'var(--border-glow)',
                    background: 'color-mix(in srgb, var(--accent-primary) 8%, var(--bg-elevated))',
                    color: 'var(--accent-primary)'
                  }}
                >
                  <Sparkles className="h-3.5 w-3.5 shrink-0" />
                  <span>多人线下聚会专用 · 免安装即开即玩</span>
                </div>

                <h1 className="mb-2.5 sm:mb-3 short-landscape:mb-1.5 text-2xl xs:text-[26px] fold:text-3xl short-landscape:text-xl lg:text-4xl leading-tight tracking-tight">
                  把发牌、裁判和词库，
                  <br />
                  <span style={{ color: 'var(--accent-primary)' }}>交给桌面上的每部手机</span>
                </h1>

                <p
                  className="text-sm sm:text-base short-landscape:text-xs leading-relaxed"
                  style={{ color: 'var(--text-muted)' }}
                >
                  本站点采用私密邀请制，不设公开大厅。请扫描房主现场出示的二维码，或直接点击群内分享的专属短链加入房间
                </p>
              </div>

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
                    className="relative z-10 mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border"
                    style={{
                      borderColor: 'var(--border-glow)',
                      background: 'color-mix(in srgb, var(--accent-primary) 10%, var(--bg-surface))'
                    }}
                  >
                    <QrCode className="h-4.5 w-4.5" style={{ color: 'var(--accent-primary)' }} />
                  </div>
                  <div className="relative z-10 min-w-0 text-xs sm:text-sm short-landscape:text-xs leading-relaxed">
                    <div className="text-sm sm:text-base short-landscape:text-sm">我是受邀玩家</div>
                    <div style={{ color: 'var(--text-muted)' }}>
                      使用微信 / 手机相机扫码，或打开房主发送的{' '}
                      <span className="font-mono">/j/...</span> 短链即可选头像进房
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
                    className="relative z-10 mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border"
                    style={{
                      borderColor: 'var(--border-subtle)',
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

            {/* 暖木桌游主视觉画幅与精选游戏画廊 */}
            <div className="space-y-3 short-landscape:space-y-2">
              <div
                className="relative overflow-hidden rounded-2xl border"
                style={{
                  borderColor: 'var(--border-glow)',
                  boxShadow: 'var(--glow-shadow)',
                  background: 'linear-gradient(135deg, #3b2314 0%, #7c2d12 52%, #b45309 100%)'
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
                      'linear-gradient(180deg, rgba(43, 30, 22, 0.08) 0%, rgba(43, 30, 22, 0.04) 48%, rgba(43, 30, 22, 0.72) 100%)'
                  }}
                />
                <div className="absolute inset-x-3.5 bottom-3 flex items-end justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-sm sm:text-base" style={{ color: '#fffaf5' }}>
                      暖木桌游剧场
                    </div>
                    <div className="text-xs" style={{ color: 'rgba(255, 250, 245, 0.82)' }}>
                      实时同步 · 防窥底牌 · 语音与 AI 主持
                    </div>
                  </div>
                  <span
                    className="shrink-0 rounded-full border px-2.5 py-0.5 text-xs backdrop-blur-md"
                    style={{
                      borderColor: 'rgba(255, 250, 245, 0.3)',
                      background: 'rgba(43, 30, 22, 0.56)',
                      color: '#fef3c7'
                    }}
                  >
                    13 款玩法
                  </span>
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
                  <span style={{ color: 'var(--text-muted)' }}>精选桌游画廊</span>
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
                              'linear-gradient(180deg, transparent 30%, rgba(43, 30, 22, 0.78) 100%)'
                          }}
                        />
                        <div
                          className="absolute inset-x-1.5 bottom-1 truncate text-xs"
                          style={{ color: '#fffaf5' }}
                        >
                          {game.name}
                        </div>
                      </div>
                    );
                  })}
                </div>
                <div className="flex flex-wrap items-center gap-1.5 text-xs">
                  <span style={{ color: 'var(--text-muted)' }}>更多内置：</span>
                  {MORE_GAMES.map((game) => (
                    <span
                      key={game}
                      className="rounded-full border px-2 py-0.5"
                      style={{
                        borderColor: 'var(--border-subtle)',
                        background: 'var(--bg-surface)',
                        color: 'var(--text-primary)'
                      }}
                    >
                      {game}
                    </span>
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
          className="shimmer-surface inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-xl border px-3.5 py-2 transition hover:opacity-95 active:scale-98"
          style={{
            borderColor: 'var(--border-glow)',
            background: 'var(--bg-elevated)',
            color: 'var(--text-primary)',
            boxShadow: 'var(--card-shadow)'
          }}
        >
          <Terminal className="h-3.5 w-3.5 shrink-0" style={{ color: 'var(--accent-primary)' }} />
          <span>工作台 / 登录开房</span>
        </Link>
      </footer>
    </div>
  );
}
