import { Link } from 'react-router';
import { QrCode, ShieldCheck, Sparkles, Terminal } from 'lucide-react';
import { motion } from 'motion/react';
import { ThemeSwitcher } from '../components/ThemeSwitcher';

export function HomePage() {
  return (
    <div className="mx-auto flex min-h-dvh max-w-md flex-col justify-between px-5 py-6">
      <header className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <div
            className="flex h-9 w-9 items-center justify-center rounded-xl border font-mono text-sm font-black"
            style={{
              borderColor: 'var(--border-glow)',
              background: 'var(--bg-elevated)',
              color: 'var(--accent-primary)'
            }}
          >
            XI
          </div>
          <div>
            <div className="text-sm font-bold tracking-wide">XiGames</div>
            <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
              私密聚会游戏盒子
            </div>
          </div>
        </div>
        <ThemeSwitcher />
      </header>

      <main className="my-auto py-8">
        <motion.div
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          className="cyber-card-glow rounded-3xl p-6"
        >
          <div
            className="mb-4 inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium"
            style={{
              borderColor: 'var(--border-glow)',
              color: 'var(--accent-primary)'
            }}
          >
            <Sparkles className="h-3.5 w-3.5" />
            <span>4-6 人线下聚会专用 · 免安装即开即玩</span>
          </div>

          <h1 className="mb-3 text-2xl font-extrabold leading-tight tracking-tight">
            把发牌、裁判和词库，
            <br />
            <span style={{ color: 'var(--accent-primary)' }}>交给桌面上的每部手机。</span>
          </h1>

          <p className="mb-6 text-sm leading-relaxed" style={{ color: 'var(--text-muted)' }}>
            本站点采用私密邀请制，不设公开大厅。请扫描房主现场出示的二维码，或直接点击群内分享的专属短链加入房间。
          </p>

          <div className="space-y-3">
            <div
              className="flex items-start gap-3 rounded-2xl border p-3.5"
              style={{ borderColor: 'var(--border-subtle)', background: 'var(--bg-elevated)' }}
            >
              <QrCode className="mt-0.5 h-5 w-5 shrink-0" style={{ color: 'var(--accent-primary)' }} />
              <div className="text-xs leading-relaxed">
                <div className="font-semibold">我是受邀玩家</div>
                <div style={{ color: 'var(--text-muted)' }}>
                  使用微信 / 手机相机扫码，或打开房主发送的 <span className="font-mono">/j/...</span> 短链即可选头像进房。
                </div>
              </div>
            </div>

            <div
              className="flex items-start gap-3 rounded-2xl border p-3.5"
              style={{ borderColor: 'var(--border-subtle)', background: 'var(--bg-elevated)' }}
            >
              <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0" style={{ color: 'var(--accent-gold)' }} />
              <div className="text-xs leading-relaxed">
                <div className="font-semibold">支持锁房与断线重连</div>
                <div style={{ color: 'var(--text-muted)' }}>
                  切微信、锁屏后重新打开原链接自动回到原座位，绝不中断对局。
                </div>
              </div>
            </div>
          </div>
        </motion.div>
      </main>

      <footer className="flex items-center justify-between text-xs" style={{ color: 'var(--text-muted)' }}>
        <span>谁是卧底 · AI 海龟汤 · 瞎掰王</span>
        <Link
          to="/admin"
          className="inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 font-medium transition hover:opacity-90"
          style={{
            borderColor: 'var(--border-subtle)',
            background: 'var(--bg-elevated)',
            color: 'var(--text-primary)'
          }}
        >
          <Terminal className="h-3.5 w-3.5" style={{ color: 'var(--accent-primary)' }} />
          <span>管理员控制台</span>
        </Link>
      </footer>
    </div>
  );
}
