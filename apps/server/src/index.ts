import { createApp } from './app.js';

const app = await createApp({ logger: false });
await app.start();

console.log(`[XiGames] Server listening on http://${app.env.host}:${app.port}`);
console.log(`[XiGames] Admin username: "${app.env.adminUsername}"`);
if (app.env.adminPasswordIsDefault) {
  console.warn(
    '[XiGames] WARNING: ADMIN_PASSWORD 未设置，当前使用默认初始密码（见 .env.example），首次登录后建议尽快修改！'
  );
}
if (app.env.adminSessionSecretIsEphemeral && app.env.nodeEnv === 'production') {
  console.warn(
    '[XiGames] WARNING: ADMIN_SESSION_SECRET 未配置或长度不足，当前使用进程临时密钥，容器重启后管理员会话将失效。'
  );
}
if (app.env.nodeEnv === 'production' && !process.env.TRUST_PROXY?.trim()) {
  console.info(
    '[XiGames] INFO: 生产环境未显式配置 TRUST_PROXY，当前默认信任 1 层反向代理；若直接暴露公网请显式设置 TRUST_PROXY=false。'
  );
}

let shuttingDown = false;
for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.on(signal, async () => {
    if (shuttingDown) return;
    shuttingDown = true;
    const forceTimer = setTimeout(() => {
      console.error('[XiGames] 停机超时，强制退出进程');
      process.exit(1);
    }, 5000);
    forceTimer.unref();
    try {
      await app.close();
      clearTimeout(forceTimer);
      process.exit(0);
    } catch (err) {
      console.error('[XiGames] 优雅停机失败:', err);
      process.exit(1);
    }
  });
}
