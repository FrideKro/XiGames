import { createApp } from './app.js';

const app = await createApp({ logger: false });
await app.start();

console.log(`[XiGames] Server listening on http://${app.env.host}:${app.port}`);
console.log(`[XiGames] Admin username: "${app.env.adminUsername}"`);
if (app.env.adminPasswordIsDefaultDev) {
  console.warn(
    '[XiGames] WARNING: ADMIN_PASSWORD 未设置，开发环境已临时回退为 "admin123"，请在 .env 中修改！'
  );
}
if (app.env.adminSessionSecretIsEphemeral && app.env.nodeEnv === 'production') {
  console.warn(
    '[XiGames] WARNING: ADMIN_SESSION_SECRET 未配置或长度不足，当前使用进程临时密钥，容器重启后管理员会话将失效。'
  );
}

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.on(signal, async () => {
    await app.close();
    process.exit(0);
  });
}
