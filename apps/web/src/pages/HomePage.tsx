import { QrCode, ShieldCheck, Sparkles, Terminal } from 'lucide-react';
import { motion } from 'motion/react';
import { Link } from 'react-router';
import { ThemeSwitcher } from '../components/ThemeSwitcher';

export function HomePage() {
  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-md fold:max-w-3xl lg:max-w-5xl flex-col justify-between safe-x safe-pt safe-pb">
      <header className="flex items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2">
          <div
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border font-mono text-sm"
            style={{
              borderColor: 'var(--border-glow)',
              background: 'var(--bg-elevated)',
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
            <div className="truncate text-xs" style={{ color: 'var(--text-muted)' }}>
              扫码开盒 · 好友开局
            </div>
          </div>
        </div>
        <ThemeSwitcher />
      </header>

      <main className="my-auto py-6 fold:py-8">
        <motion.div
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          className="cyber-card-glow rounded-3xl p-5 xs:p-6 fold:p-8 lg:p-10"
        >
          <div className="grid grid-cols-1 gap-6 fold:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] fold:items-center fold:gap-8 lg:gap-10">
            <div>
              <div
                className="mb-4 inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs"
                style={{
                  borderColor: 'var(--border-glow)',
                  color: 'var(--accent-primary)'
                }}
              >
                <Sparkles className="h-3.5 w-3.5 shrink-0" />
                <span>多人线下聚会专用 · 免安装即开即玩</span>
              </div>

              <h1 className="mb-3 text-2xl xs:text-[26px] fold:text-3xl lg:text-4xl leading-tight tracking-tight">
                把发牌、裁判和词库，
                <br />
                <span style={{ color: 'var(--accent-primary)' }}>交给桌面上的每部手机</span>
              </h1>

              <p className="text-base leading-relaxed" style={{ color: 'var(--text-muted)' }}>
                本站点采用私密邀请制，不设公开大厅。请扫描房主现场出示的二维码，或直接点击群内分享的专属短链加入房间
              </p>
            </div>

            <div className="space-y-3">
              <div
                className="flex items-start gap-3 rounded-2xl border p-3.5 sm:p-4"
                style={{ borderColor: 'var(--border-subtle)', background: 'var(--bg-elevated)' }}
              >
                <QrCode className="mt-0.5 h-5 w-5 shrink-0" style={{ color: 'var(--accent-primary)' }} />
                <div className="min-w-0 text-sm leading-relaxed">
                  <div className="text-base">我是受邀玩家</div>
                  <div style={{ color: 'var(--text-muted)' }}>
                    使用微信 / 手机相机扫码，或打开房主发送的 <span className="font-mono">/j/...</span> 短链即可选头像进房
                  </div>
                </div>
              </div>

              <div
                className="flex items-start gap-3 rounded-2xl border p-3.5 sm:p-4"
                style={{ borderColor: 'var(--border-subtle)', background: 'var(--bg-elevated)' }}
              >
                <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0" style={{ color: 'var(--accent-gold)' }} />
                <div className="min-w-0 text-sm leading-relaxed">
                  <div className="text-base">支持锁房与断线重连</div>
                  <div style={{ color: 'var(--text-muted)' }}>
                    切微信、锁屏后重新打开原链接自动回到原座位，绝不中断对局
                  </div>
                </div>
              </div>

              <div
                className="hidden fold:flex flex-wrap items-center gap-2 rounded-2xl border px-4 py-3 text-xs"
                style={{ borderColor: 'var(--border-subtle)', background: 'var(--bg-elevated)' }}
              >
                <span style={{ color: 'var(--text-muted)' }}>内置桌游与工具：</span>
                {['谁是卧底', 'AI 海龟汤', '瞎掰王', '数字炸弹', '真心话大冒险', '聚会工具箱'].map((game) => (
                  <span
                    key={game}
                    className="rounded-full border px-2.5 py-0.5"
                    style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
                  >
                    {game}
                  </span>
                ))}
              </div>
            </div>
          </div>
        </motion.div>
      </main>

      <footer className="flex flex-wrap items-center justify-between gap-3 text-xs" style={{ color: 'var(--text-muted)' }}>
        <span>谁是卧底 · AI 海龟汤 · 瞎掰王 · 数字炸弹 · 真心话大冒险 · 聚会工具箱</span>
        <Link
          to="/admin"
          className="inline-flex min-h-9 items-center gap-1 rounded-lg border px-3 py-1.5 transition hover:opacity-90"
          style={{
            borderColor: 'var(--border-subtle)',
            background: 'var(--bg-elevated)',
            color: 'var(--text-primary)'
          }}
        >
          <Terminal className="h-3.5 w-3.5" style={{ color: 'var(--accent-primary)' }} />
          <span>工作台 / 登录开房</span>
        </Link>
      </footer>
    </div>
  );
}
