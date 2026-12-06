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

      // 1. 默认状态：hideSite = false, lockPlayerProfile = true，公开资源可访问，设置接口需鉴权
      const initialMe = (await (await fetch(`${app.baseUrl}/api/admin/me`)).json()) as {
        authenticated: boolean;
        hideSite: boolean;
        lockPlayerProfile: boolean;
      };
      assert.equal(initialMe.authenticated, false);
      assert.equal(initialMe.hideSite, false);
      assert.equal(initialMe.lockPlayerProfile, true);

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

  it('SiteSettingsRepo 应正确持久化 hide_site 与 lock_player_profile 到 SQLite 并在重启后恢复', () => {
    const tempDir = mkdtempSync(path.join(os.tmpdir(), 'xigames-site-settings-db-'));
    const dbPath = path.join(tempDir, 'test.sqlite');

    try {
      const db1 = new AppDatabase(dbPath);
      const repo1 = new SiteSettingsRepo(db1);
      assert.equal(repo1.isSiteHidden(), false);
      assert.equal(repo1.isPlayerProfileLocked(), true);
      assert.deepEqual(repo1.getSettings(), { hideSite: false, lockPlayerProfile: true });
      repo1.updateSettings({ hideSite: true, lockPlayerProfile: false });
      assert.equal(repo1.isSiteHidden(), true);
      assert.equal(repo1.isPlayerProfileLocked(), false);
      db1.close();

      const db2 = new AppDatabase(dbPath);
      const repo2 = new SiteSettingsRepo(db2);
      assert.equal(repo2.isSiteHidden(), true);
      assert.equal(repo2.isPlayerProfileLocked(), false);
      assert.deepEqual(repo2.getSettings(), { hideSite: true, lockPlayerProfile: false });
      db2.close();
    } finally {
      rmSync(tempDir, { recursive: true, force: true });
    }
  });

  it('禁止玩家修改个人资料默认开启并限制普通玩家修改头像昵称，关闭后恢复', async () => {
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
        }
      });
      await app.start();

      // 1. 默认 lockPlayerProfile = true
      const meRes = (await (await fetch(`${app.baseUrl}/api/auth/me`)).json()) as {
        lockPlayerProfile: boolean;
      };
      assert.equal(meRes.lockPlayerProfile, true);

      const loginAdmin = await fetch(`${app.baseUrl}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: 'admin', password: 'test-password' })
      });
      assert.equal(loginAdmin.status, 200);
      const adminCookie = (loginAdmin.headers.get('set-cookie') ?? '').split(';')[0] ?? '';

      const settingsRes = await fetch(`${app.baseUrl}/api/admin/settings`, {
        headers: { cookie: adminCookie }
      });
      assert.equal(settingsRes.status, 200);
      const settingsBody = (await settingsRes.json()) as {
        ok: true;
        settings: { hideSite: boolean; lockPlayerProfile: boolean };
      };
      assert.deepEqual(settingsBody.settings, { hideSite: false, lockPlayerProfile: true });

      // 2. 创建普通玩家并登录
      const createUserRes = await fetch(`${app.baseUrl}/api/admin/users`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', cookie: adminCookie },
        body: JSON.stringify({
          username: 'player1',
          password: 'player1-pass',
          displayName: '一号玩家',
          avatar: '🦊',
          role: 'user'
        })
      });
      assert.equal(createUserRes.status, 201);

      const loginPlayer = await fetch(`${app.baseUrl}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: 'player1', password: 'player1-pass' })
      });
      assert.equal(loginPlayer.status, 200);
      let playerCookie = (loginPlayer.headers.get('set-cookie') ?? '').split(';')[0] ?? '';

      // 3. 锁定状态下，普通玩家修改昵称/头像/图片头像被拒，但仅改密放行
      for (const body of [
        { displayName: '新昵称' },
        { avatar: '🐼' },
        { avatarData: 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQEASABIAAD/' }
      ]) {
        const res = await fetch(`${app.baseUrl}/api/auth/profile`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json', cookie: playerCookie },
          body: JSON.stringify(body)
        });
        assert.equal(res.status, 403);
        const errBody = (await res.json()) as { ok: false; code: string };
        assert.equal(errBody.code, 'PROFILE_EDIT_LOCKED');
      }

      const pwdOnlyRes = await fetch(`${app.baseUrl}/api/auth/profile`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', cookie: playerCookie },
        body: JSON.stringify({
          currentPassword: 'player1-pass',
          newPassword: 'player1-pass-new'
        })
      });
      assert.equal(pwdOnlyRes.status, 200);
      playerCookie = (pwdOnlyRes.headers.get('set-cookie') ?? '').split(';')[0] ?? '';

      // 4. 管理员不受限制，可正常修改自身头像与昵称
      const adminProfileRes = await fetch(`${app.baseUrl}/api/auth/profile`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', cookie: adminCookie },
        body: JSON.stringify({ displayName: '主理人', avatar: '👑' })
      });
      assert.equal(adminProfileRes.status, 200);

      // 5. 锁定状态下入房与房内改名校验
      const roomRes = await fetch(`${app.baseUrl}/api/rooms`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', cookie: adminCookie },
        body: JSON.stringify({ title: '资料锁定房', gameId: 'number-bomb' })
      });
      assert.equal(roomRes.status, 201);
      const { room } = (await roomRes.json()) as {
        room: { roomId: string; inviteCode: string };
      };

      const adminSocket = await sockets.connect(app.baseUrl, adminCookie);
      const playerSocket = await sockets.connect(app.baseUrl, playerCookie);
      const guestSocket = await sockets.connect(app.baseUrl);

      const adminJoin = await emitAck<JoinRoomSuccess>((ack) =>
        adminSocket.emit(
          'room:join',
          { roomId: room.roomId, name: '临时房主名', avatar: '🎭' },
          ack
        )
      );
      assert.equal(adminJoin.ok, true);
      if (adminJoin.ok) {
        const self = adminJoin.data.snapshot.players.find((p) => p.id === adminJoin.data.playerId);
        assert.equal(self?.name, '临时房主名');
      }

      const playerJoin = await emitAck<JoinRoomSuccess>((ack) =>
        playerSocket.emit(
          'room:join',
          { inviteCode: room.inviteCode, name: '试图伪造昵称', avatar: '🐙' },
          ack
        )
      );
      assert.equal(playerJoin.ok, true);
      if (playerJoin.ok) {
        const self = playerJoin.data.snapshot.players.find(
          (p) => p.id === playerJoin.data.playerId
        );
        assert.equal(self?.name, '一号玩家');
        assert.equal(self?.avatar, '🦊');
      }

      const guestJoin = await emitAck<JoinRoomSuccess>((ack) =>
        guestSocket.emit(
          'room:join',
          { inviteCode: room.inviteCode, name: '游客小白', avatar: '🐱' },
          ack
        )
      );
      assert.equal(guestJoin.ok, true);
      if (guestJoin.ok) {
        const self = guestJoin.data.snapshot.players.find((p) => p.id === guestJoin.data.playerId);
        assert.equal(self?.name, '游客小白');
        assert.equal(self?.avatar, '🐱');
      }

      const playerUpdate = await emitAck((ack) =>
        playerSocket.emit('room:update-profile', { name: '房内改名', avatar: '🐺' }, ack)
      );
      assert.equal(playerUpdate.ok, false);
      if (!playerUpdate.ok) assert.equal(playerUpdate.code, 'PROFILE_EDIT_LOCKED');

      const guestUpdate = await emitAck((ack) =>
        guestSocket.emit('room:update-profile', { name: '游客改名', avatar: '🐺' }, ack)
      );
      assert.equal(guestUpdate.ok, false);
      if (!guestUpdate.ok) assert.equal(guestUpdate.code, 'PROFILE_EDIT_LOCKED');

      const adminUpdate = await emitAck((ack) =>
        adminSocket.emit('room:update-profile', { name: '房主新名字', avatar: '👑' }, ack)
      );
      assert.equal(adminUpdate.ok, true);

      // 6. 关闭禁止开关后，普通玩家恢复自助修改与入房自定义资料
      const unlockRes = await fetch(`${app.baseUrl}/api/admin/settings`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', cookie: adminCookie },
        body: JSON.stringify({ lockPlayerProfile: false })
      });
      assert.equal(unlockRes.status, 200);

      const meAfterUnlock = (await (await fetch(`${app.baseUrl}/api/auth/me`)).json()) as {
        lockPlayerProfile: boolean;
      };
      assert.equal(meAfterUnlock.lockPlayerProfile, false);

      const unlockedProfileRes = await fetch(`${app.baseUrl}/api/auth/profile`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', cookie: playerCookie },
        body: JSON.stringify({
          displayName: '一号改名',
          avatar: '🐼',
          avatarData: 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQEASABIAAD/'
        })
      });
      assert.equal(unlockedProfileRes.status, 200);

      const unlockedRoomUpdate = await emitAck((ack) =>
        playerSocket.emit('room:update-profile', { name: '房内自由改名', avatar: '🦄' }, ack)
      );
      assert.equal(unlockedRoomUpdate.ok, true);

      const room2Res = await fetch(`${app.baseUrl}/api/rooms`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', cookie: adminCookie },
        body: JSON.stringify({ title: '解锁后入房', gameId: 'number-bomb' })
      });
      const { room: room2 } = (await room2Res.json()) as {
        room: { roomId: string; inviteCode: string };
      };
      const playerSocket2 = await sockets.connect(app.baseUrl, playerCookie);
      const join2 = await emitAck<JoinRoomSuccess>((ack) =>
        playerSocket2.emit(
          'room:join',
          { inviteCode: room2.inviteCode, name: '自定义进房名', avatar: '🐸' },
          ack
        )
      );
      assert.equal(join2.ok, true);
      if (join2.ok) {
        const self = join2.data.snapshot.players.find((p) => p.id === join2.data.playerId);
        assert.equal(self?.name, '自定义进房名');
        assert.equal(self?.avatar, '🐸');
      }
    } finally {
      sockets.disconnectAll();
      await app?.close();
    }
  });
});
