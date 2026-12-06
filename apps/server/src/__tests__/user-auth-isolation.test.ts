import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type {
  AdminRoomSummary,
  AuthUserPublic,
  InviteCheckResponse,
  JoinRoomSuccess,
  RoomPublicSnapshot
} from '@xigames/shared';
import { createApp } from '../app.js';
import { createSocketPool, emitAck, waitFor } from './test-helpers.js';

function createTestEnv() {
  return {
    NODE_ENV: 'test',
    HOST: '127.0.0.1',
    PORT: '0',
    ADMIN_USERNAME: 'admin',
    ADMIN_PASSWORD: 'admin-password-123',
    ADMIN_SESSION_SECRET: 'test-session-secret-longer-than-16-chars',
    DATABASE_PATH: ':memory:',
    AI_API_KEY: ''
  };
}

async function loginAs(baseUrl: string, username: string, password: string): Promise<string> {
  const res = await fetch(`${baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ username, password })
  });
  assert.equal(res.status, 200);
  const cookie = (res.headers.get('set-cookie') ?? '').split(';')[0] ?? '';
  assert.ok(cookie.startsWith('xigames_admin='));
  return cookie;
}

describe('多用户管理、房间隔离与进房门槛测试', () => {
  it('管理员可创建/管理普通玩家，普通玩家间房间严格隔离且互不干扰', async () => {
    const app = await createApp({ envOverrides: createTestEnv() });
    await app.start();
    const pool = createSocketPool();

    try {
      const adminCookie = await loginAs(app.baseUrl, 'admin', 'admin-password-123');

      // 1. 管理员创建玩家 alice 与 bob
      const createAlice = await fetch(`${app.baseUrl}/api/admin/users`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', cookie: adminCookie },
        body: JSON.stringify({
          username: 'alice',
          password: 'alice-pass-123',
          displayName: '爱丽丝',
          avatar: '🦊'
        })
      });
      assert.equal(createAlice.status, 201);
      const aliceBody = (await createAlice.json()) as { ok: true; user: AuthUserPublic };
      assert.equal(aliceBody.user.role, 'user');

      const createBob = await fetch(`${app.baseUrl}/api/admin/users`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', cookie: adminCookie },
        body: JSON.stringify({
          username: 'bob',
          password: 'bob-pass-123',
          displayName: '鲍勃',
          avatar: '🐼'
        })
      });
      assert.equal(createBob.status, 201);

      const aliceCookie = await loginAs(app.baseUrl, 'alice', 'alice-pass-123');
      const bobCookie = await loginAs(app.baseUrl, 'bob', 'bob-pass-123');

      // 2. 普通用户不能访问管理员专属接口（用户管理/站点设置/题库统计）
      assert.equal(
        (await fetch(`${app.baseUrl}/api/admin/users`, { headers: { cookie: aliceCookie } }))
          .status,
        403
      );
      assert.equal(
        (await fetch(`${app.baseUrl}/api/admin/settings`, { headers: { cookie: aliceCookie } }))
          .status,
        403
      );
      assert.equal(
        (await fetch(`${app.baseUrl}/api/admin/stats`, { headers: { cookie: aliceCookie } }))
          .status,
        403
      );

      // 3. alice 和 bob 各自建房，房间列表彼此隔离
      const aliceRoomRes = await fetch(`${app.baseUrl}/api/rooms`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', cookie: aliceCookie },
        body: JSON.stringify({
          title: '爱丽丝的数字炸弹',
          gameId: 'number-bomb',
          entryPolicy: 'guest'
        })
      });
      assert.equal(aliceRoomRes.status, 201);
      const aliceRoom = (await aliceRoomRes.json()) as {
        room: { roomId: string; inviteCode: string };
      };

      const bobRoomRes = await fetch(`${app.baseUrl}/api/rooms`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', cookie: bobCookie },
        body: JSON.stringify({
          title: '鲍勃的私密房',
          gameId: 'number-bomb',
          entryPolicy: 'registered'
        })
      });
      assert.equal(bobRoomRes.status, 201);
      const bobRoom = (await bobRoomRes.json()) as {
        room: { roomId: string; inviteCode: string };
      };

      const aliceList = (await (
        await fetch(`${app.baseUrl}/api/rooms`, { headers: { cookie: aliceCookie } })
      ).json()) as { rooms: AdminRoomSummary[] };
      assert.equal(aliceList.rooms.length, 1);
      assert.equal(aliceList.rooms[0]?.roomId, aliceRoom.room.roomId);

      // 普通用户即使传 scope=all 也只能看到自己的房间
      const bobListAttemptAll = (await (
        await fetch(`${app.baseUrl}/api/rooms?scope=all`, { headers: { cookie: bobCookie } })
      ).json()) as { rooms: AdminRoomSummary[] };
      assert.equal(bobListAttemptAll.rooms.length, 1);
      assert.equal(bobListAttemptAll.rooms[0]?.roomId, bobRoom.room.roomId);

      // 管理员通过 scope=all 可看到全部房间
      const adminAll = (await (
        await fetch(`${app.baseUrl}/api/rooms?scope=all`, { headers: { cookie: adminCookie } })
      ).json()) as { rooms: AdminRoomSummary[] };
      assert.equal(adminAll.rooms.length, 2);

      // 4. bob 不能解散 alice 的房间
      const bobDeleteAlice = await fetch(`${app.baseUrl}/api/rooms/${aliceRoom.room.roomId}`, {
        method: 'DELETE',
        headers: { cookie: bobCookie }
      });
      assert.equal(bobDeleteAlice.status, 403);

      // 5. alice 进自己房是房主；admin 受邀进 alice 房时只是普通玩家，不可接管房控权
      const aliceSocket = await pool.connect(app.baseUrl, aliceCookie);
      const adminVisitorSocket = await pool.connect(app.baseUrl, adminCookie);

      const jAlice = await emitAck<JoinRoomSuccess>((ack) =>
        aliceSocket.emit('room:join', { roomId: aliceRoom.room.roomId }, ack)
      );
      assert.equal(jAlice.ok, true);
      if (!jAlice.ok) throw new Error('alice join failed');
      assert.equal(jAlice.data.snapshot.isSelfAdmin, true);
      assert.equal(jAlice.data.snapshot.ownerUserId, aliceBody.user.id);

      const jAdminInAlice = await emitAck<JoinRoomSuccess>((ack) =>
        adminVisitorSocket.emit('room:join', { inviteCode: aliceRoom.room.inviteCode }, ack)
      );
      assert.equal(jAdminInAlice.ok, true);
      if (!jAdminInAlice.ok) throw new Error('admin visitor join failed');
      assert.equal(jAdminInAlice.data.snapshot.isSelfAdmin, false);
      assert.equal(jAdminInAlice.data.snapshot.inviteCode, undefined);

      const hijackLock = await emitAck((ack) =>
        adminVisitorSocket.emit('room:toggle-lock', { locked: true }, ack)
      );
      assert.equal(hijackLock.ok, false);
      if (!hijackLock.ok) assert.equal(hijackLock.code, 'FORBIDDEN');

      // 6. 进房门槛 = registered 拦截游客，允许已登录玩家加入；切换门槛后既有游客仍可重连
      const guestInviteCheck = (await (
        await fetch(`${app.baseUrl}/api/invite/${bobRoom.room.inviteCode}`)
      ).json()) as InviteCheckResponse;
      assert.equal(guestInviteCheck.valid, true);
      assert.equal(guestInviteCheck.entryPolicy, 'registered');
      assert.equal(guestInviteCheck.requiresLogin, true);

      const aliceInviteCheck = (await (
        await fetch(`${app.baseUrl}/api/invite/${bobRoom.room.inviteCode}`, {
          headers: { cookie: aliceCookie }
        })
      ).json()) as InviteCheckResponse;
      assert.equal(aliceInviteCheck.requiresLogin, false);

      const guestSocket = await pool.connect(app.baseUrl);
      const guestJoinReg = await emitAck<JoinRoomSuccess>((ack) =>
        guestSocket.emit('room:join', { inviteCode: bobRoom.room.inviteCode, name: '游客甲' }, ack)
      );
      assert.equal(guestJoinReg.ok, false);
      if (!guestJoinReg.ok) assert.equal(guestJoinReg.code, 'AUTH_REQUIRED');

      // 游客先进入允许游客的 aliceRoom，随后 alice 切换为仅注册玩家，既有游客仍可用 reconnectToken 重连
      const guestJoinOpen = await emitAck<JoinRoomSuccess>((ack) =>
        guestSocket.emit(
          'room:join',
          { inviteCode: aliceRoom.room.inviteCode, name: '老游客' },
          ack
        )
      );
      assert.equal(guestJoinOpen.ok, true);
      if (!guestJoinOpen.ok) throw new Error('guest join open failed');
      const guestToken = guestJoinOpen.data.reconnectToken;

      const switchPolicyRes = await emitAck((ack) =>
        aliceSocket.emit('room:update-entry-policy', { entryPolicy: 'registered' }, ack)
      );
      assert.equal(switchPolicyRes.ok, true);

      const newGuestSocket = await pool.connect(app.baseUrl);
      const newGuestBlocked = await emitAck<JoinRoomSuccess>((ack) =>
        newGuestSocket.emit(
          'room:join',
          { inviteCode: aliceRoom.room.inviteCode, name: '新游客' },
          ack
        )
      );
      assert.equal(newGuestBlocked.ok, false);
      if (!newGuestBlocked.ok) assert.equal(newGuestBlocked.code, 'AUTH_REQUIRED');

      guestSocket.disconnect();
      const guestReconnectSocket = await pool.connect(app.baseUrl);
      const guestRejoined = await emitAck<JoinRoomSuccess>((ack) =>
        guestReconnectSocket.emit(
          'room:join',
          { inviteCode: aliceRoom.room.inviteCode, reconnectToken: guestToken },
          ack
        )
      );
      assert.equal(guestRejoined.ok, true);
    } finally {
      pool.disconnectAll();
      await app.close();
    }
  });

  it('禁用账号、管理员重置密码或用户自助改密后应立即吊销旧会话与房控权', async () => {
    const app = await createApp({ envOverrides: createTestEnv() });
    await app.start();
    const pool = createSocketPool();

    try {
      const adminCookie = await loginAs(app.baseUrl, 'admin', 'admin-password-123');
      const createRes = await fetch(`${app.baseUrl}/api/admin/users`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', cookie: adminCookie },
        body: JSON.stringify({
          username: 'carol',
          password: 'carol-pass-123',
          displayName: '卡罗尔'
        })
      });
      const { user: carol } = (await createRes.json()) as { user: AuthUserPublic };

      const carolCookie1 = await loginAs(app.baseUrl, 'carol', 'carol-pass-123');

      // carol 开房并在房内就座
      const roomRes = await fetch(`${app.baseUrl}/api/rooms`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', cookie: carolCookie1 },
        body: JSON.stringify({ title: '卡罗尔测试房', gameId: 'party-toolbox' })
      });
      const { room } = (await roomRes.json()) as { room: { roomId: string } };

      const carolSocket = await pool.connect(app.baseUrl, carolCookie1);
      let latestSnap: RoomPublicSnapshot | null = null;
      carolSocket.on('room:snapshot', (s) => {
        latestSnap = s;
      });
      const joined = await emitAck<JoinRoomSuccess>((ack) =>
        carolSocket.emit('room:join', { roomId: room.roomId }, ack)
      );
      assert.equal(joined.ok, true);

      // carol 自助改密：错旧密码被拒，正确旧密码签发新 cookie 并吊销旧 cookie
      const badProfile = await fetch(`${app.baseUrl}/api/auth/profile`, {
        method: 'PATCH',
        headers: { 'content-type': 'application/json', cookie: carolCookie1 },
        body: JSON.stringify({ currentPassword: 'wrong', newPassword: 'carol-new-pass' })
      });
      assert.equal(badProfile.status, 403);

      // 管理员关闭资料锁定后，carol 可同时改名与改密
      const unlockRes = await fetch(`${app.baseUrl}/api/admin/settings`, {
        method: 'PATCH',
        headers: { 'content-type': 'application/json', cookie: adminCookie },
        body: JSON.stringify({ lockPlayerProfile: false })
      });
      assert.equal(unlockRes.status, 200);

      const goodProfile = await fetch(`${app.baseUrl}/api/auth/profile`, {
        method: 'PATCH',
        headers: { 'content-type': 'application/json', cookie: carolCookie1 },
        body: JSON.stringify({
          displayName: '卡罗尔改名',
          currentPassword: 'carol-pass-123',
          newPassword: 'carol-new-pass'
        })
      });
      assert.equal(goodProfile.status, 200);
      const carolCookie2 = (goodProfile.headers.get('set-cookie') ?? '').split(';')[0] ?? '';
      assert.ok(carolCookie2.startsWith('xigames_admin='));

      // 旧 cookie1 与绑定旧 cookie1 的 socket 均立即失效
      const oldMe = (await (
        await fetch(`${app.baseUrl}/api/auth/me`, { headers: { cookie: carolCookie1 } })
      ).json()) as { authenticated: boolean };
      assert.equal(oldMe.authenticated, false);

      const staleControl = await emitAck((ack) =>
        carolSocket.emit('room:toggle-lock', { locked: true }, ack)
      );
      assert.equal(staleControl.ok, false);
      if (!staleControl.ok) assert.equal(staleControl.code, 'ADMIN_SESSION_EXPIRED');

      // 新 cookie2 有效
      const newMe = (await (
        await fetch(`${app.baseUrl}/api/auth/me`, { headers: { cookie: carolCookie2 } })
      ).json()) as { authenticated: boolean; user: AuthUserPublic };
      assert.equal(newMe.authenticated, true);
      assert.equal(newMe.user.displayName, '卡罗尔改名');

      // 管理员禁用 carol 后，新 cookie2 也失效且无法再登录
      const disableRes = await fetch(`${app.baseUrl}/api/admin/users/${carol.id}`, {
        method: 'PATCH',
        headers: { 'content-type': 'application/json', cookie: adminCookie },
        body: JSON.stringify({ status: 'disabled' })
      });
      assert.equal(disableRes.status, 200);

      const afterDisableMe = (await (
        await fetch(`${app.baseUrl}/api/auth/me`, { headers: { cookie: carolCookie2 } })
      ).json()) as { authenticated: boolean };
      assert.equal(afterDisableMe.authenticated, false);

      const disabledLogin = await fetch(`${app.baseUrl}/api/auth/login`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ username: 'carol', password: 'carol-new-pass' })
      });
      assert.equal(disabledLogin.status, 403);
      await waitFor(() => latestSnap !== null);
    } finally {
      pool.disconnectAll();
      await app.close();
    }
  });

  it('自定义图片头像支持增量版本同步、批量拉取与非法数据拦截', async () => {
    const app = await createApp({
      envOverrides: {
        NODE_ENV: 'test',
        HOST: '127.0.0.1',
        PORT: '0',
        ADMIN_USERNAME: 'admin',
        ADMIN_PASSWORD: 'admin-password-123',
        ADMIN_SESSION_SECRET: 'test-session-secret-longer-than-16-chars',
        DATABASE_PATH: ':memory:',
        AI_API_KEY: ''
      }
    });
    await app.start();

    try {
      const adminCookie = await loginAs(app.baseUrl, 'admin', 'admin-password-123');
      const createRes = await fetch(`${app.baseUrl}/api/admin/users`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', cookie: adminCookie },
        body: JSON.stringify({
          username: 'dave',
          password: 'dave-password-123',
          displayName: '戴夫',
          role: 'user'
        })
      });
      assert.equal(createRes.status, 201);
      const { user: dave } = (await createRes.json()) as { user: AuthUserPublic };
      assert.equal(dave.avatarVersion, 0);

      const daveCookie = await loginAs(app.baseUrl, 'dave', 'dave-password-123');

      const unlockRes = await fetch(`${app.baseUrl}/api/admin/settings`, {
        method: 'PATCH',
        headers: { 'content-type': 'application/json', cookie: adminCookie },
        body: JSON.stringify({ lockPlayerProfile: false })
      });
      assert.equal(unlockRes.status, 200);

      // 非法协议/格式头像拒绝 400
      const invalidAvatar = await fetch(`${app.baseUrl}/api/auth/profile`, {
        method: 'PATCH',
        headers: { 'content-type': 'application/json', cookie: daveCookie },
        body: JSON.stringify({ avatarData: 'data:image/svg+xml;base64,PHN2Zz4=' })
      });
      assert.equal(invalidAvatar.status, 400);

      // 上传合法 JPEG base64 头像，avatarVersion 递增为 1
      const sampleJpeg = 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQEASABIAAD/';
      const uploadRes = await fetch(`${app.baseUrl}/api/auth/profile`, {
        method: 'PATCH',
        headers: { 'content-type': 'application/json', cookie: daveCookie },
        body: JSON.stringify({ avatarData: sampleJpeg })
      });
      assert.equal(uploadRes.status, 200);
      const uploadBody = (await uploadRes.json()) as { user: AuthUserPublic };
      assert.equal(uploadBody.user.avatarVersion, 1);

      // GET /api/users/avatars 未登录返回 401
      const unauthAvatars = await fetch(`${app.baseUrl}/api/users/avatars?ids=${dave.id}`);
      assert.equal(unauthAvatars.status, 401);

      // 登录后批量拉取头像命中 version=1 与 data
      const batchRes = await fetch(`${app.baseUrl}/api/users/avatars?ids=${dave.id}`, {
        headers: { cookie: daveCookie }
      });
      assert.equal(batchRes.status, 200);
      const batchBody = (await batchRes.json()) as {
        ok: boolean;
        avatars: Record<string, { version: number; data: string | null }>;
      };
      assert.equal(batchBody.avatars[dave.id]?.version, 1);
      assert.equal(batchBody.avatars[dave.id]?.data, sampleJpeg);

      // 传 null 清空图片头像，version 递增为 2，data 为 null
      const clearRes = await fetch(`${app.baseUrl}/api/auth/profile`, {
        method: 'PATCH',
        headers: { 'content-type': 'application/json', cookie: daveCookie },
        body: JSON.stringify({ avatarData: null })
      });
      assert.equal(clearRes.status, 200);
      const clearBody = (await clearRes.json()) as { user: AuthUserPublic };
      assert.equal(clearBody.user.avatarVersion, 2);

      const batchAfterClear = (await (
        await fetch(`${app.baseUrl}/api/users/avatars?ids=${dave.id}`, {
          headers: { cookie: daveCookie }
        })
      ).json()) as { avatars: Record<string, { version: number; data: string | null }> };
      assert.equal(batchAfterClear.avatars[dave.id]?.version, 2);
      assert.equal(batchAfterClear.avatars[dave.id]?.data, null);
    } finally {
      await app.close();
    }
  });
});
