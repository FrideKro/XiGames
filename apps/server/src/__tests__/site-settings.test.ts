import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, it } from 'node:test';
import type { JoinRoomSuccess } from '@xigames/shared';
import { createApp } from '../app.js';
import { AppDatabase } from '../db/database.js';
import { SiteSettingsRepo } from '../db/siteSettingsRepo.js';
import { createSocketPool, emitAck } from './test-helpers.js';

function createTempWebDist(): string {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'xigames-stealth-dist-'));
  mkdirSync(path.join(dir, 'assets'), { recursive: true });
  writeFileSync(
    path.join(dir, 'index.html'),
    `<!doctype html>
<html lang="zh-CN">
  <head>
    <meta charset="UTF-8" />
    <link rel="icon" type="image/svg+xml" href="/favicon.svg" />
    <link rel="manifest" href="/manifest.webmanifest" />
    <meta name="apple-mobile-web-app-title" content="嘻游宝盒" />
    <title>嘻游宝盒 · XiGames</title>
  </head>
  <body>
    <div id="root"></div>
    <script type="module" src="/assets/index.js"></script>
  </body>
</html>`,
    'utf8'
  );
  writeFileSync(path.join(dir, 'manifest.webmanifest'), '{"name":"嘻游宝盒 · XiGames"}', 'utf8');
  writeFileSync(
    path.join(dir, 'favicon.svg'),
    '<svg xmlns="http://www.w3.org/2000/svg"></svg>',
    'utf8'
  );
  writeFileSync(path.join(dir, 'assets', 'index.js'), 'console.log("ok");\n', 'utf8');
  return dir;
}

describe('隐藏站点设置与隐身访问流程测试', () => {
  it('开启隐藏站点后应隐藏公开首页元信息与目录，同时保留登录管理与受邀进房', async () => {
    const tempWebDist = createTempWebDist();
    const sockets = createSocketPool();
    let app: Awaited<ReturnType<typeof createApp>> | undefined;

    try {
      app = await createApp({
        envOverrides: {
          NODE_ENV: 'test',
          HOST: '127.0.0.1',
          PORT: '0',
          ADMIN_USERNAME: 'admin',
          ADMIN_PASSWORD: 'test-password',
          ADMIN_SESSION_SECRET: 'test-session-secret-longer-than-16-chars',
          DATABASE_PATH: ':memory:',
          AI_API_KEY: ''
        },
        webDistDir: tempWebDist
      });
      await app.start();

      // 1. 默认状态：hideSite = false，公开资源可访问，设置接口需鉴权
      const initialMe = (await (await fetch(`${app.baseUrl}/api/admin/me`)).json()) as {
        authenticated: boolean;
        hideSite: boolean;
      };
      assert.equal(initialMe.authenticated, false);
      assert.equal(initialMe.hideSite, false);

      const unauthGetSettings = await fetch(`${app.baseUrl}/api/admin/settings`);
      assert.equal(unauthGetSettings.status, 401);

      const unauthPatchSettings = await fetch(`${app.baseUrl}/api/admin/settings`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ hideSite: true })
      });
      assert.equal(unauthPatchSettings.status, 401);

      assert.equal((await fetch(`${app.baseUrl}/api/games`)).status, 200);
      assert.equal((await fetch(`${app.baseUrl}/manifest.webmanifest`)).status, 200);
      assert.equal((await fetch(`${app.baseUrl}/favicon.svg`)).status, 200);
      const publicHtml = await (await fetch(`${app.baseUrl}/`)).text();
      assert.ok(publicHtml.includes('嘻游宝盒 · XiGames'));
      assert.ok(publicHtml.includes('manifest.webmanifest'));

      // 2. 管理员登录并开启隐藏站点
      const loginRes = await fetch(`${app.baseUrl}/api/admin/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: 'admin', password: 'test-password' })
      });
      assert.equal(loginRes.status, 200);
      const adminCookie = (loginRes.headers.get('set-cookie') ?? '').split(';')[0] ?? '';
      assert.ok(adminCookie.startsWith('xigames_admin='));

      const patchRes = await fetch(`${app.baseUrl}/api/admin/settings`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          cookie: adminCookie
        },
        body: JSON.stringify({ hideSite: true })
      });
      assert.equal(patchRes.status, 200);
      const patchBody = (await patchRes.json()) as { ok: true; settings: { hideSite: boolean } };
      assert.equal(patchBody.settings.hideSite, true);

      // 创建房间用于后续验证邀请链路
      const createRoomRes = await fetch(`${app.baseUrl}/api/admin/rooms`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          cookie: adminCookie
        },
        body: JSON.stringify({ title: '隐身测试房', gameId: 'number-bomb' })
      });
      assert.equal(createRoomRes.status, 201);
      const createdRoom = (await createRoomRes.json()) as {
        room: { roomId: string; inviteCode: string };
      };

      // 3. 未登录状态：公开目录/清单/图标返回 404，robots.txt 禁止索引，HTML 剥离标题与图标
      const hiddenMe = (await (await fetch(`${app.baseUrl}/api/admin/me`)).json()) as {
        authenticated: boolean;
        hideSite: boolean;
      };
      assert.equal(hiddenMe.authenticated, false);
      assert.equal(hiddenMe.hideSite, true);

      assert.equal((await fetch(`${app.baseUrl}/api/games`)).status, 404);
      assert.equal((await fetch(`${app.baseUrl}/manifest.webmanifest`)).status, 404);
      assert.equal((await fetch(`${app.baseUrl}/favicon.svg`)).status, 404);

      const robotsRes = await fetch(`${app.baseUrl}/robots.txt`);
      assert.equal(robotsRes.status, 200);
      assert.equal(await robotsRes.text(), 'User-agent: *\nDisallow: /\n');

      for (const routePath of ['/', '/index.html', '/admin', '/unknown-path']) {
        const pageRes = await fetch(`${app.baseUrl}${routePath}`);
        assert.equal(pageRes.status, 200);
        assert.equal(pageRes.headers.get('x-robots-tag'), 'noindex, nofollow');
        assert.ok(String(pageRes.headers.get('cache-control') ?? '').includes('no-store'));
        const html = await pageRes.text();
        assert.ok(!html.includes('嘻游宝盒'));
        assert.ok(!html.includes('XiGames'));
        assert.ok(!html.includes('manifest.webmanifest'));
        assert.ok(!html.includes('favicon.svg'));
        assert.ok(html.includes('<title></title>'));
        assert.ok(html.includes('<meta name="robots" content="noindex, nofollow" />'));
      }

      // /api/health 保持可用
      assert.equal((await fetch(`${app.baseUrl}/api/health`)).status, 200);

      // 4. 已登录管理员仍可正常访问游戏目录、完整 HTML 与清单
      assert.equal(
        (await fetch(`${app.baseUrl}/api/games`, { headers: { cookie: adminCookie } })).status,
        200
      );
      assert.equal(
        (await fetch(`${app.baseUrl}/manifest.webmanifest`, { headers: { cookie: adminCookie } }))
          .status,
        200
      );
      const adminPageHtml = await (
        await fetch(`${app.baseUrl}/`, { headers: { cookie: adminCookie } })
      ).text();
      assert.ok(adminPageHtml.includes('嘻游宝盒 · XiGames'));

      // 5. 未登录受邀玩家持有效邀请链接仍可校验并进房游玩
      const inviteRes = await fetch(
        `${app.baseUrl}/api/invite/${encodeURIComponent(createdRoom.room.inviteCode)}`
      );
      assert.equal(inviteRes.status, 200);
      const inviteInfo = (await inviteRes.json()) as { valid: boolean; roomId?: string };
      assert.equal(inviteInfo.valid, true);
      assert.equal(inviteInfo.roomId, createdRoom.room.roomId);

      const playerSocket = await sockets.connect(app.baseUrl);
      const joinAck = await emitAck<JoinRoomSuccess>((ack) =>
        playerSocket.emit(
          'room:join',
          {
            roomId: createdRoom.room.roomId,
            inviteCode: createdRoom.room.inviteCode,
            name: '受邀玩家',
            avatar: '🦊'
          },
          ack
        )
      );
      assert.equal(joinAck.ok, true);
      if (joinAck.ok) {
        assert.equal(joinAck.data.snapshot.roomId, createdRoom.room.roomId);
      }

      // 6. 关闭隐藏站点后公开入口恢复
      const restoreRes = await fetch(`${app.baseUrl}/api/admin/settings`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          cookie: adminCookie
        },
        body: JSON.stringify({ hideSite: false })
      });
      assert.equal(restoreRes.status, 200);
      assert.equal((await fetch(`${app.baseUrl}/api/games`)).status, 200);
      assert.equal((await fetch(`${app.baseUrl}/manifest.webmanifest`)).status, 200);
      const restoredHtml = await (await fetch(`${app.baseUrl}/`)).text();
      assert.ok(restoredHtml.includes('嘻游宝盒 · XiGames'));
    } finally {
      sockets.disconnectAll();
      await app?.close();
      rmSync(tempWebDist, { recursive: true, force: true });
    }
  });

  it('SiteSettingsRepo 应正确持久化 hide_site 到 SQLite 并在重启后恢复', () => {
    const tempDir = mkdtempSync(path.join(os.tmpdir(), 'xigames-site-settings-db-'));
    const dbPath = path.join(tempDir, 'test.sqlite');

    try {
      const db1 = new AppDatabase(dbPath);
      const repo1 = new SiteSettingsRepo(db1);
      assert.equal(repo1.isSiteHidden(), false);
      repo1.updateSettings({ hideSite: true });
      assert.equal(repo1.isSiteHidden(), true);
      db1.close();

      const db2 = new AppDatabase(dbPath);
      const repo2 = new SiteSettingsRepo(db2);
      assert.equal(repo2.isSiteHidden(), true);
      assert.deepEqual(repo2.getSettings(), { hideSite: true });
      db2.close();
    } finally {
      rmSync(tempDir, { recursive: true, force: true });
    }
  });
});
