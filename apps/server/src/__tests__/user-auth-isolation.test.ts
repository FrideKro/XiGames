import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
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
          entryPolicy: 'guest',
          password: '123456'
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
        adminVisitorSocket.emit(
          'room:join',
          { inviteCode: aliceRoom.room.inviteCode, roomPassword: '123456' },
          ack
        )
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

      // 6. 进房门槛 = registered 需输入昵称并匹配已注册玩家免登录入座，空昵称/游客拦截；切换门槛后既有游客仍可重连
      const guestInviteCheck = (await (
        await fetch(`${app.baseUrl}/api/invite/${bobRoom.room.inviteCode}`)
      ).json()) as InviteCheckResponse;
      assert.equal(guestInviteCheck.valid, true);
      assert.equal(guestInviteCheck.entryPolicy, 'registered');
      assert.equal(guestInviteCheck.requiresLogin, false);
      assert.equal(guestInviteCheck.hasPassword, false);

      // 游客房未登录且未填昵称被拦截 NICKNAME_REQUIRED
      const emptyGuestSocket = await pool.connect(app.baseUrl);
      const emptyGuestRes = await emitAck<JoinRoomSuccess>((ack) =>
        emptyGuestSocket.emit(
          'room:join',
          { inviteCode: aliceRoom.room.inviteCode, roomPassword: '123456' },
          ack
        )
      );
      assert.equal(emptyGuestRes.ok, false);
      if (!emptyGuestRes.ok) assert.equal(emptyGuestRes.code, 'NICKNAME_REQUIRED');

      // 不允许游客房：空昵称拦截、未注册昵称拦截
      const guestSocket = await pool.connect(app.baseUrl);
      const guestEmptyReg = await emitAck<JoinRoomSuccess>((ack) =>
        guestSocket.emit('room:join', { inviteCode: bobRoom.room.inviteCode }, ack)
      );
      assert.equal(guestEmptyReg.ok, false);
      if (!guestEmptyReg.ok) assert.equal(guestEmptyReg.code, 'NICKNAME_REQUIRED');

      const guestJoinReg = await emitAck<JoinRoomSuccess>((ack) =>
        guestSocket.emit('room:join', { inviteCode: bobRoom.room.inviteCode, name: '游客甲' }, ack)
      );
      assert.equal(guestJoinReg.ok, false);
      if (!guestJoinReg.ok) assert.equal(guestJoinReg.code, 'REGISTERED_PLAYER_NOT_FOUND');

      // 游客先进入允许游客的 aliceRoom，随后 alice 切换为仅注册玩家，既有游客仍可用 reconnectToken 重连
      const guestJoinOpen = await emitAck<JoinRoomSuccess>((ack) =>
        guestSocket.emit(
          'room:join',
          { inviteCode: aliceRoom.room.inviteCode, name: '老游客', roomPassword: '123456' },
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
          { inviteCode: aliceRoom.room.inviteCode, name: '新游客', roomPassword: '123456' },
          ack
        )
      );
      assert.equal(newGuestBlocked.ok, false);
      if (!newGuestBlocked.ok) assert.equal(newGuestBlocked.code, 'REGISTERED_PLAYER_NOT_FOUND');

      // 未登录在 registered 房间输入已注册启用玩家昵称（如 bob）可免登录入座，关联用户身份且非房主
      const bobVerifyRes = await fetch(
        `${app.baseUrl}/api/invite/${aliceRoom.room.inviteCode}/verify`,
        {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ name: 'bob', roomPassword: '123456' })
        }
      );
      assert.equal(bobVerifyRes.status, 200);
      const bobVerifyBody = (await bobVerifyRes.json()) as {
        ok: true;
        matchedUser?: { displayName: string; avatar: string };
      };
      assert.equal(bobVerifyBody.matchedUser?.displayName, 'bob');

      const unauthMatchedSocket = await pool.connect(app.baseUrl);
      const unauthMatchedJoin = await emitAck<JoinRoomSuccess>((ack) =>
        unauthMatchedSocket.emit(
          'room:join',
          { inviteCode: aliceRoom.room.inviteCode, name: 'bob', roomPassword: '123456' },
          ack
        )
      );
      assert.equal(unauthMatchedJoin.ok, true);
      if (!unauthMatchedJoin.ok) throw new Error('matched registered join failed');
      assert.equal(unauthMatchedJoin.data.snapshot.isSelfAdmin, false);
      const bobSelf = unauthMatchedJoin.data.snapshot.players.find(
        (p) => p.id === unauthMatchedJoin.data.playerId
      );
      assert.equal(bobSelf?.name, 'bob');
      assert.equal(bobSelf?.isGuest, false);
      assert.equal(bobSelf?.isAdmin, false);

      // 同一已注册玩家在线时重复加入被拒
      const dupBobSocket = await pool.connect(app.baseUrl);
      const dupBobRes = await emitAck<JoinRoomSuccess>((ack) =>
        dupBobSocket.emit(
          'room:join',
          { inviteCode: aliceRoom.room.inviteCode, name: 'bob', roomPassword: '123456' },
          ack
        )
      );
      assert.equal(dupBobRes.ok, false);
      if (!dupBobRes.ok) assert.equal(dupBobRes.code, 'PLAYER_ALREADY_IN_ROOM');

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

      const goodProfile = await fetch(`${app.baseUrl}/api/auth/profile`, {
        method: 'PATCH',
        headers: { 'content-type': 'application/json', cookie: carolCookie1 },
        body: JSON.stringify({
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

      // 管理员修改 carol 玩家昵称后，username 与 displayName 同步更新
      const adminRenameRes = await fetch(`${app.baseUrl}/api/admin/users/${carol.id}`, {
        method: 'PATCH',
        headers: { 'content-type': 'application/json', cookie: adminCookie },
        body: JSON.stringify({ username: '卡罗尔改名' })
      });
      assert.equal(adminRenameRes.status, 200);

      // 新 cookie2 有效
      const newMe = (await (
        await fetch(`${app.baseUrl}/api/auth/me`, { headers: { cookie: carolCookie2 } })
      ).json()) as { authenticated: boolean; user: AuthUserPublic };
      assert.equal(newMe.authenticated, true);
      assert.equal(newMe.user.username, '卡罗尔改名');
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
        body: JSON.stringify({ username: '卡罗尔改名', password: 'carol-new-pass' })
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

      // 管理员维护 dave 自定义图片头像：非法格式拒绝 400
      const invalidAvatar = await fetch(`${app.baseUrl}/api/admin/users/${dave.id}`, {
        method: 'PATCH',
        headers: { 'content-type': 'application/json', cookie: adminCookie },
        body: JSON.stringify({ avatarData: 'data:image/svg+xml;base64,PHN2Zz4=' })
      });
      assert.equal(invalidAvatar.status, 400);

      // 上传合法 JPEG base64 头像，avatarVersion 递增为 1
      const sampleJpeg = 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQEASABIAAD/';
      const uploadRes = await fetch(`${app.baseUrl}/api/admin/users/${dave.id}`, {
        method: 'PATCH',
        headers: { 'content-type': 'application/json', cookie: adminCookie },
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
      const clearRes = await fetch(`${app.baseUrl}/api/admin/users/${dave.id}`, {
        method: 'PATCH',
        headers: { 'content-type': 'application/json', cookie: adminCookie },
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

  it('房间密码可配置、校验、动态更新且仅向房主展示，重连与房主免输密码', async () => {
    const app = await createApp({ envOverrides: createTestEnv() });
    await app.start();
    const pool = createSocketPool();

    try {
      const adminCookie = await loginAs(app.baseUrl, 'admin', 'admin-password-123');
      // 创建禁用账号，校验 registered 房间不允许匹配禁用账号
      const disabledRes = await fetch(`${app.baseUrl}/api/admin/users`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', cookie: adminCookie },
        body: JSON.stringify({
          username: '禁用玩家',
          password: 'disabled-pass-123'
        })
      });
      assert.equal(disabledRes.status, 201);
      const { user: disabledUser } = (await disabledRes.json()) as { user: AuthUserPublic };
      await fetch(`${app.baseUrl}/api/admin/users/${disabledUser.id}`, {
        method: 'PATCH',
        headers: { 'content-type': 'application/json', cookie: adminCookie },
        body: JSON.stringify({ status: 'disabled' })
      });

      // 默认建房不开启密码
      const openRoomRes = await fetch(`${app.baseUrl}/api/rooms`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', cookie: adminCookie },
        body: JSON.stringify({ title: '无密码房间', gameId: 'party-toolbox' })
      });
      assert.equal(openRoomRes.status, 201);
      const openRoom = (await openRoomRes.json()) as {
        room: { roomId: string; hasPassword?: boolean; entryPolicy?: string };
      };
      assert.equal(openRoom.room.hasPassword, false);
      assert.equal(openRoom.room.entryPolicy, 'registered');

      // 无密码建房强行开启允许游客应被拒绝
      const noPwdGuestCreate = await fetch(`${app.baseUrl}/api/rooms`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', cookie: adminCookie },
        body: JSON.stringify({
          title: '无密码游客房',
          gameId: 'party-toolbox',
          entryPolicy: 'guest'
        })
      });
      assert.equal(noPwdGuestCreate.status, 400);
      const noPwdGuestBody = (await noPwdGuestCreate.json()) as { ok: false; code?: string };
      assert.equal(noPwdGuestBody.code, 'PASSWORD_REQUIRED_FOR_GUEST');

      // 建房时开启 6 位数字密码 + 不允许游客
      const pwdRoomRes = await fetch(`${app.baseUrl}/api/rooms`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', cookie: adminCookie },
        body: JSON.stringify({
          title: '密码保护房',
          gameId: 'number-bomb',
          entryPolicy: 'registered',
          password: '123456'
        })
      });
      assert.equal(pwdRoomRes.status, 201);
      const pwdRoom = (await pwdRoomRes.json()) as {
        room: { roomId: string; inviteCode: string; hasPassword?: boolean };
      };
      assert.equal(pwdRoom.room.hasPassword, true);

      // checkInvite 返回 hasPassword: true 且不泄露密码文本；房主返回 isOwner: true
      const guestCheck = (await (
        await fetch(`${app.baseUrl}/api/invite/${pwdRoom.room.inviteCode}`)
      ).json()) as InviteCheckResponse & { roomPassword?: string };
      assert.equal(guestCheck.valid, true);
      assert.equal(guestCheck.hasPassword, true);
      assert.equal(guestCheck.isOwner, false);
      assert.equal(guestCheck.roomPassword, undefined);

      const ownerCheck = (await (
        await fetch(`${app.baseUrl}/api/invite/${pwdRoom.room.inviteCode}`, {
          headers: { cookie: adminCookie }
        })
      ).json()) as InviteCheckResponse;
      assert.equal(ownerCheck.isOwner, true);

      // 创建活跃用户 Eve 用于匹配测试
      const eveRes = await fetch(`${app.baseUrl}/api/admin/users`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', cookie: adminCookie },
        body: JSON.stringify({
          username: '伊芙',
          password: 'eve-password-123',
          avatar: '🦉'
        })
      });
      assert.equal(eveRes.status, 201);

      // 房主本人免输密码即可进房，且快照可见 roomPassword
      const ownerSocket = await pool.connect(app.baseUrl, adminCookie);
      const ownerJoin = await emitAck<JoinRoomSuccess>((ack) =>
        ownerSocket.emit('room:join', { roomId: pwdRoom.room.roomId, name: '房主' }, ack)
      );
      assert.equal(ownerJoin.ok, true);
      if (!ownerJoin.ok) throw new Error('owner join failed');
      assert.equal(ownerJoin.data.snapshot.hasPassword, true);
      assert.equal(ownerJoin.data.snapshot.roomPassword, '123456');

      // 密码缺失或错误拦截
      const missingPwdVerify = await fetch(
        `${app.baseUrl}/api/invite/${pwdRoom.room.inviteCode}/verify`,
        {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ name: '伊芙' })
        }
      );
      assert.equal(missingPwdVerify.status, 403);

      const wrongPwdVerify = await fetch(
        `${app.baseUrl}/api/invite/${pwdRoom.room.inviteCode}/verify`,
        {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ name: '伊芙', roomPassword: '000000' })
        }
      );
      assert.equal(wrongPwdVerify.status, 403);

      // 禁用账号即使密码正确也不可匹配
      const disabledVerify = await fetch(
        `${app.baseUrl}/api/invite/${pwdRoom.room.inviteCode}/verify`,
        {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ name: '禁用玩家', roomPassword: '123456' })
        }
      );
      assert.equal(disabledVerify.status, 403);

      // 未登录通过错误密码入房被拒绝
      const eveSocket = await pool.connect(app.baseUrl);
      const eveWrongJoin = await emitAck<JoinRoomSuccess>((ack) =>
        eveSocket.emit(
          'room:join',
          { inviteCode: pwdRoom.room.inviteCode, name: '伊芙', roomPassword: '999999' },
          ack
        )
      );
      assert.equal(eveWrongJoin.ok, false);
      if (!eveWrongJoin.ok) assert.equal(eveWrongJoin.code, 'INVALID_ROOM_PASSWORD');

      // 正确密码 + 活跃玩家昵称入房成功，且非房主快照不包含 roomPassword
      const eveJoin = await emitAck<JoinRoomSuccess>((ack) =>
        eveSocket.emit(
          'room:join',
          { inviteCode: pwdRoom.room.inviteCode, name: '伊芙', roomPassword: '123456' },
          ack
        )
      );
      assert.equal(eveJoin.ok, true);
      if (!eveJoin.ok) throw new Error('eve join failed');
      assert.equal(eveJoin.data.snapshot.hasPassword, true);
      assert.equal(eveJoin.data.snapshot.roomPassword, undefined);

      // 非房主尝试修改房间密码被拦截 FORBIDDEN
      const eveUpdatePwd = await emitAck((ack) =>
        eveSocket.emit('room:update-password', { password: '654321' }, ack)
      );
      assert.equal(eveUpdatePwd.ok, false);
      if (!eveUpdatePwd.ok) assert.equal(eveUpdatePwd.code, 'FORBIDDEN');

      // 房主修改密码为 654321 后，旧密码失效、既有玩家断线重连免输密码
      const ownerUpdatePwd = await emitAck((ack) =>
        ownerSocket.emit('room:update-password', { password: '654321' }, ack)
      );
      assert.equal(ownerUpdatePwd.ok, true);

      eveSocket.disconnect();
      const eveReconnSocket = await pool.connect(app.baseUrl);
      const eveRejoin = await emitAck<JoinRoomSuccess>((ack) =>
        eveReconnSocket.emit(
          'room:join',
          { roomId: pwdRoom.room.roomId, reconnectToken: eveJoin.data.reconnectToken },
          ack
        )
      );
      assert.equal(eveRejoin.ok, true);

      // 房主关闭密码后，允许游客状态自动切回 registered；无密码时不允许手动开启允许游客
      const ownerClearPwd = await emitAck((ack) =>
        ownerSocket.emit('room:update-password', { password: null }, ack)
      );
      assert.equal(ownerClearPwd.ok, true);

      const guestWithoutPwdPolicy = await emitAck((ack) =>
        ownerSocket.emit('room:update-entry-policy', { entryPolicy: 'guest' }, ack)
      );
      assert.equal(guestWithoutPwdPolicy.ok, false);
      if (!guestWithoutPwdPolicy.ok) {
        assert.equal(guestWithoutPwdPolicy.code, 'PASSWORD_REQUIRED_FOR_GUEST');
      }

      const guestBlockedSocket = await pool.connect(app.baseUrl);
      const guestJoinNoPwd = await emitAck<JoinRoomSuccess>((ack) =>
        guestBlockedSocket.emit(
          'room:join',
          { inviteCode: pwdRoom.room.inviteCode, name: '免密游客' },
          ack
        )
      );
      assert.equal(guestJoinNoPwd.ok, false);
      if (!guestJoinNoPwd.ok) {
        assert.equal(guestJoinNoPwd.code, 'REGISTERED_PLAYER_NOT_FOUND');
      }

      // 房主重新开启密码后，可开启允许游客，游客凭新密码即可加入
      const ownerReenablePwd = await emitAck((ack) =>
        ownerSocket.emit('room:update-password', { password: '888888' }, ack)
      );
      assert.equal(ownerReenablePwd.ok, true);
      const ownerEnableGuest = await emitAck((ack) =>
        ownerSocket.emit('room:update-entry-policy', { entryPolicy: 'guest' }, ack)
      );
      assert.equal(ownerEnableGuest.ok, true);
      const guestJoinWithPwd = await emitAck<JoinRoomSuccess>((ack) =>
        guestBlockedSocket.emit(
          'room:join',
          { inviteCode: pwdRoom.room.inviteCode, name: '带密游客', roomPassword: '888888' },
          ack
        )
      );
      assert.equal(guestJoinWithPwd.ok, true);
      if (guestJoinWithPwd.ok) {
        assert.equal(guestJoinWithPwd.data.snapshot.hasPassword, true);
        assert.equal(guestJoinWithPwd.data.snapshot.entryPolicy, 'guest');
      }
    } finally {
      pool.disconnectAll();
      await app.close();
    }
  });

  it('禁止创建或提升其他管理员，ADMIN_PASSWORD 仅作初始密码且修改后重启不覆盖', async () => {
    const tempDir = mkdtempSync(path.join(tmpdir(), 'xigames-single-admin-'));
    const dbPath = path.join(tempDir, 'test.sqlite');

    try {
      const app1 = await createApp({
        envOverrides: {
          ...createTestEnv(),
          DATABASE_PATH: dbPath
        }
      });
      await app1.start();

      let updatedCookie = '';
      try {
        const adminCookie = await loginAs(app1.baseUrl, 'admin', 'admin-password-123');

        // 1. 禁止创建管理员账号
        const createAdminRes = await fetch(`${app1.baseUrl}/api/admin/users`, {
          method: 'POST',
          headers: { 'content-type': 'application/json', cookie: adminCookie },
          body: JSON.stringify({
            username: '二号超管',
            password: 'second-admin-pass',
            role: 'admin'
          })
        });
        assert.equal(createAdminRes.status, 403);
        const createAdminBody = (await createAdminRes.json()) as { code?: string };
        assert.equal(createAdminBody.code, 'ROLE_CHANGE_FORBIDDEN');

        // 2. 创建普通玩家并验证禁止提权为管理员
        const createPlayerRes = await fetch(`${app1.baseUrl}/api/admin/users`, {
          method: 'POST',
          headers: { 'content-type': 'application/json', cookie: adminCookie },
          body: JSON.stringify({
            username: '小陈',
            password: 'player-pass-123'
          })
        });
        assert.equal(createPlayerRes.status, 201);
        const { user: player } = (await createPlayerRes.json()) as { user: AuthUserPublic };

        const promoteRes = await fetch(`${app1.baseUrl}/api/admin/users/${player.id}`, {
          method: 'PATCH',
          headers: { 'content-type': 'application/json', cookie: adminCookie },
          body: JSON.stringify({ role: 'admin' })
        });
        assert.equal(promoteRes.status, 403);
        const promoteBody = (await promoteRes.json()) as { code?: string };
        assert.equal(promoteBody.code, 'ROLE_CHANGE_FORBIDDEN');

        // 3. 唯一管理员通过个人资料页修改密码，旧初始密码立即失效
        const changePwdRes = await fetch(`${app1.baseUrl}/api/auth/profile`, {
          method: 'PATCH',
          headers: { 'content-type': 'application/json', cookie: adminCookie },
          body: JSON.stringify({
            currentPassword: 'admin-password-123',
            newPassword: 'new-admin-password-456'
          })
        });
        assert.equal(changePwdRes.status, 200);
        updatedCookie = (changePwdRes.headers.get('set-cookie') ?? '').split(';')[0] ?? '';
        assert.ok(updatedCookie.startsWith('xigames_admin='));

        const oldLoginRes = await fetch(`${app1.baseUrl}/api/auth/login`, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ username: 'admin', password: 'admin-password-123' })
        });
        assert.equal(oldLoginRes.status, 401);

        await loginAs(app1.baseUrl, 'admin', 'new-admin-password-456');
      } finally {
        await app1.close();
      }

      // 4. 携带原 ADMIN_PASSWORD 重启应用，已修改的密码不会被覆盖
      const app2 = await createApp({
        envOverrides: {
          ...createTestEnv(),
          DATABASE_PATH: dbPath
        }
      });
      await app2.start();
      try {
        const oldLoginAfterRestart = await fetch(`${app2.baseUrl}/api/auth/login`, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ username: 'admin', password: 'admin-password-123' })
        });
        assert.equal(oldLoginAfterRestart.status, 401);

        await loginAs(app2.baseUrl, 'admin', 'new-admin-password-456');
      } finally {
        await app2.close();
      }
    } finally {
      rmSync(tempDir, { recursive: true, force: true });
    }
  });

  it('新建无密码玩家不可密码登录，但可通过游戏邀请与房间密码完成入房认证', async () => {
    const app = await createApp({ envOverrides: createTestEnv() });
    await app.start();
    const pool = createSocketPool();

    try {
      const adminCookie = await loginAs(app.baseUrl, 'admin', 'admin-password-123');

      // 1. 传入过短密码仍被拦截
      const shortPwdRes = await fetch(`${app.baseUrl}/api/admin/users`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', cookie: adminCookie },
        body: JSON.stringify({
          username: '短密玩家',
          password: '123',
          avatar: '🦊'
        })
      });
      assert.equal(shortPwdRes.status, 400);

      // 2. 不传密码或传空密码可成功创建免密玩家
      const noPwdRes = await fetch(`${app.baseUrl}/api/admin/users`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', cookie: adminCookie },
        body: JSON.stringify({
          username: '免密玩家',
          avatar: '🐼'
        })
      });
      assert.equal(noPwdRes.status, 201);
      const noPwdBody = (await noPwdRes.json()) as {
        ok: true;
        user: AuthUserPublic & { hasPassword?: boolean };
      };
      assert.equal(noPwdBody.user.hasPassword, false);

      const emptyPwdRes = await fetch(`${app.baseUrl}/api/admin/users`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', cookie: adminCookie },
        body: JSON.stringify({
          username: '空密玩家',
          password: '',
          avatar: '🦉'
        })
      });
      assert.equal(emptyPwdRes.status, 201);
      const emptyPwdBody = (await emptyPwdRes.json()) as {
        ok: true;
        user: AuthUserPublic & { hasPassword?: boolean };
      };
      assert.equal(emptyPwdBody.user.hasPassword, false);

      // 3. 无密码玩家不可通过账号密码登录
      const loginAttempt = await fetch(`${app.baseUrl}/api/auth/login`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ username: '免密玩家', password: 'any-password' })
      });
      assert.equal(loginAttempt.status, 401);

      // 4. 管理员创建不允许游客且带房间密码的房间，免密玩家可通过邀请与房间密码匹配入座
      const roomRes = await fetch(`${app.baseUrl}/api/rooms`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', cookie: adminCookie },
        body: JSON.stringify({
          title: '免密玩家邀请局',
          gameId: 'number-bomb',
          entryPolicy: 'registered',
          password: '654321'
        })
      });
      assert.equal(roomRes.status, 201);
      const roomBody = (await roomRes.json()) as {
        room: { roomId: string; inviteCode: string };
      };

      const verifyRes = await fetch(
        `${app.baseUrl}/api/invite/${roomBody.room.inviteCode}/verify`,
        {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ name: '免密玩家', roomPassword: '654321' })
        }
      );
      assert.equal(verifyRes.status, 200);
      const verifyBody = (await verifyRes.json()) as {
        ok: true;
        matchedUser?: { displayName: string; avatar: string };
      };
      assert.equal(verifyBody.matchedUser?.displayName, '免密玩家');
      assert.equal(verifyBody.matchedUser?.avatar, '🐼');

      const playerSocket = await pool.connect(app.baseUrl);
      const joined = await emitAck<JoinRoomSuccess>((ack) =>
        playerSocket.emit(
          'room:join',
          { inviteCode: roomBody.room.inviteCode, name: '免密玩家', roomPassword: '654321' },
          ack
        )
      );
      assert.equal(joined.ok, true);
      if (!joined.ok) throw new Error('passwordless user join failed');
      const seat = joined.data.snapshot.players.find((p) => p.name === '免密玩家');
      assert.ok(seat);
      assert.equal(seat.isGuest, false);
      assert.equal(seat.avatar, '🐼');

      // 5. 管理员后续为其设置密码后，可正常密码登录
      const setPwdRes = await fetch(`${app.baseUrl}/api/admin/users/${noPwdBody.user.id}`, {
        method: 'PATCH',
        headers: { 'content-type': 'application/json', cookie: adminCookie },
        body: JSON.stringify({ password: 'new-password-123' })
      });
      assert.equal(setPwdRes.status, 200);
      const setPwdBody = (await setPwdRes.json()) as {
        ok: true;
        user: AuthUserPublic & { hasPassword?: boolean };
      };
      assert.equal(setPwdBody.user.hasPassword, true);

      await loginAs(app.baseUrl, '免密玩家', 'new-password-123');
    } finally {
      pool.disconnectAll();
      await app.close();
    }
  });

  it('房间快照下发注册玩家 userId/avatarVersion，游客可通过 /api/rooms/:roomId/avatars 拉取同房头像且隔离房外用户', async () => {
    const app = await createApp({ envOverrides: createTestEnv() });
    await app.start();
    const pool = createSocketPool();

    try {
      const adminCookie = await loginAs(app.baseUrl, 'admin', 'admin-password-123');
      const sampleJpeg = 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQEASABIAAD/';

      // 创建房内注册玩家与房外注册玩家，并分别上传自定义头像
      const inUserRes = await fetch(`${app.baseUrl}/api/admin/users`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', cookie: adminCookie },
        body: JSON.stringify({
          username: 'inroom',
          displayName: '房内玩家',
          password: 'pass-inroom-1'
        })
      });
      const inUser = ((await inUserRes.json()) as { user: AuthUserPublic }).user;

      const outUserRes = await fetch(`${app.baseUrl}/api/admin/users`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', cookie: adminCookie },
        body: JSON.stringify({
          username: 'outroom',
          displayName: '房外玩家',
          password: 'pass-outroom-1'
        })
      });
      const outUser = ((await outUserRes.json()) as { user: AuthUserPublic }).user;

      await fetch(`${app.baseUrl}/api/admin/users/${inUser.id}`, {
        method: 'PATCH',
        headers: { 'content-type': 'application/json', cookie: adminCookie },
        body: JSON.stringify({ avatarData: sampleJpeg })
      });
      await fetch(`${app.baseUrl}/api/admin/users/${outUser.id}`, {
        method: 'PATCH',
        headers: { 'content-type': 'application/json', cookie: adminCookie },
        body: JSON.stringify({ avatarData: sampleJpeg })
      });

      const roomRes = await fetch(`${app.baseUrl}/api/rooms`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', cookie: adminCookie },
        body: JSON.stringify({
          title: '头像隔离测试房',
          gameId: 'undercover',
          entryPolicy: 'guest',
          password: '123456'
        })
      });
      assert.equal(roomRes.status, 201);
      const roomBody = (await roomRes.json()) as { room: { roomId: string; inviteCode: string } };

      const inCookie = await loginAs(app.baseUrl, 'inroom', 'pass-inroom-1');
      const inSocket = await pool.connect(app.baseUrl, inCookie);
      const inJoined = await emitAck<JoinRoomSuccess>((ack) =>
        inSocket.emit(
          'room:join',
          { inviteCode: roomBody.room.inviteCode, roomPassword: '123456' },
          ack
        )
      );
      assert.equal(inJoined.ok, true);

      const guestSocket = await pool.connect(app.baseUrl);
      const guestJoined = await emitAck<JoinRoomSuccess>((ack) =>
        guestSocket.emit(
          'room:join',
          {
            inviteCode: roomBody.room.inviteCode,
            name: '游客甲',
            avatar: '🦊',
            roomPassword: '123456'
          },
          ack
        )
      );
      assert.equal(guestJoined.ok, true);
      if (!guestJoined.ok) throw new Error('guest join failed');

      const regSeat = guestJoined.data.snapshot.players.find((p) => p.name === inUser.displayName);
      const guestSeat = guestJoined.data.snapshot.players.find((p) => p.name === '游客甲');
      assert.ok(regSeat);
      assert.equal(regSeat.userId, inUser.id);
      assert.equal(regSeat.avatarVersion, 1);
      assert.equal(guestSeat?.userId, null);
      assert.equal(guestSeat?.avatarVersion, 0);

      // 未登录游客可拉取同房注册玩家头像，但不会返回房外玩家头像
      const roomAvatarsRes = await fetch(
        `${app.baseUrl}/api/rooms/${roomBody.room.roomId}/avatars?ids=${inUser.id},${outUser.id}`
      );
      assert.equal(roomAvatarsRes.status, 200);
      const roomAvatars = (await roomAvatarsRes.json()) as {
        ok: boolean;
        avatars: Record<string, { version: number; data: string | null }>;
      };
      assert.equal(roomAvatars.avatars[inUser.id]?.version, 1);
      assert.equal(roomAvatars.avatars[inUser.id]?.data, sampleJpeg);
      assert.equal(roomAvatars.avatars[outUser.id], undefined);

      // 不存在的房间返回 404
      const notFoundRes = await fetch(
        `${app.baseUrl}/api/rooms/room_not_exists/avatars?ids=${inUser.id}`
      );
      assert.equal(notFoundRes.status, 404);
    } finally {
      pool.disconnectAll();
      await app.close();
    }
  });
});
