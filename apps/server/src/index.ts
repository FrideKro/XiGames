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

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.on(signal, async () => {
    await app.close();
    process.exit(0);
  });
}
