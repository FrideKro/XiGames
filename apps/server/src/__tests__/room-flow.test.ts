import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { io as createClient, type Socket } from 'socket.io-client';
import type {
  AckResult,
  ClientToServerEvents,
  JoinRoomSuccess,
  RoomPublicSnapshot,
  ServerToClientEvents
} from '@xigames/shared';
import type { UndercoverClientState } from '@xigames/games';
import { createApp, type AppInstance } from '../app.js';

type TestSocket = Socket<ServerToClientEvents, ClientToServerEvents>;

function connectSocket(baseUrl: string, cookie?: string): Promise<TestSocket> {
  return new Promise((resolve, reject) => {
    const socket: TestSocket = createClient(baseUrl, {
      transports: ['websocket'],
      extraHeaders: cookie ? { cookie } : undefined
    });
    socket.once('connect', () => resolve(socket));
    socket.once('connect_error', (err) => reject(err));
  });
}

function emitAck<T = void>(
  fn: (ack: (res: AckResult<T>) => void) => void
): Promise<AckResult<T>> {
  return new Promise((resolve) => {
    fn((res) => resolve(res));
  });
}

describe('XiGames 房间安全底座与端到端流程', () => {
  let app: AppInstance;
  let adminCookie = '';
  let roomId = '';
  let inviteCode = '';

  before(async () => {
    app = await createApp({
      envOverrides: {
        NODE_ENV: 'test',
        HOST: '127.0.0.1',
        PORT: '0',
        ADMIN_USERNAME: 'admin',
        ADMIN_PASSWORD: 'secret-party-password',
        ADMIN_SESSION_SECRET: 'test-session-secret-longer-than-16-chars',
        DATABASE_PATH: ':memory:',
        AI_API_KEY: ''
      }
    });
    await app.start();
  });

  after(async () => {
    await app.close();
  });

  it('未登录不能访问管理员房间接口，错误密码被拒，正确账号口令返回 Cookie', async () => {
    const unauthRes = await fetch(`${app.baseUrl}/api/admin/rooms`);
    assert.equal(unauthRes.status, 401);

    const wrongRes = await fetch(`${app.baseUrl}/api/admin/login`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ username: 'admin', password: 'wrong' })
    });
    assert.equal(wrongRes.status, 401);

    const loginRes = await fetch(`${app.baseUrl}/api/admin/login`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ username: 'admin', password: 'secret-party-password' })
    });
    assert.equal(loginRes.status, 200);

    const setCookie = loginRes.headers.get('set-cookie');
    assert.ok(setCookie && setCookie.includes('xigames_admin='));
    adminCookie = setCookie.split(';')[0] ?? '';
  });

  it('管理员创建房间生成 10 位高熵邀请码并可通过 invite 接口校验', async () => {
    const createRes = await fetch(`${app.baseUrl}/api/admin/rooms`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        cookie: adminCookie
      },
      body: JSON.stringify({
        title: '周五桌游局',
        gameId: 'undercover',
        config: { undercoverCount: 1, blankCount: 0, theme: '饮品' }
      })
    });
    assert.equal(createRes.status, 201);
    const created = (await createRes.json()) as {
      ok: boolean;
      room: { roomId: string; inviteCode: string; inviteUrl: string };
    };
    assert.equal(created.ok, true);
    roomId = created.room.roomId;
    inviteCode = created.room.inviteCode;
    assert.equal(inviteCode.length, 10);

    const checkRes = await fetch(`${app.baseUrl}/api/invite/${inviteCode}`);
    const info = (await checkRes.json()) as {
      valid: boolean;
      roomId: string;
      roomTitle: string;
      locked: boolean;
    };
    assert.equal(info.valid, true);
    assert.equal(info.roomId, roomId);
    assert.equal(info.roomTitle, '周五桌游局');
    assert.equal(info.locked, false);
  });

  it('支持锁房拦截新人、原玩家锁房下断线重连、重置邀请码、切游戏与视角隔离发词', async () => {
    const adminSocket = await connectSocket(app.baseUrl, adminCookie);
    const aliceSocket = await connectSocket(app.baseUrl);
    const bobSocket = await connectSocket(app.baseUrl);

    try {
      // 1. 管理员和两名普通玩家入房
      const adminJoin = await emitAck<JoinRoomSuccess>((ack) =>
        adminSocket.emit('room:join', { roomId, name: '房主Admin', avatar: '👑' }, ack)
      );
      assert.equal(adminJoin.ok, true);
      assert.equal(adminJoin.data.snapshot.isSelfAdmin, true);
      assert.equal(adminJoin.data.snapshot.inviteCode, inviteCode);

      const aliceJoin = await emitAck<JoinRoomSuccess>((ack) =>
        aliceSocket.emit('room:join', { inviteCode, name: 'Alice', avatar: '🦊' }, ack)
      );
      assert.equal(aliceJoin.ok, true);
      assert.equal(aliceJoin.data.snapshot.isSelfAdmin, false);
      assert.equal(aliceJoin.data.snapshot.inviteCode, undefined);

      const bobJoin = await emitAck<JoinRoomSuccess>((ack) =>
        bobSocket.emit('room:join', { inviteCode, name: 'Bob', avatar: '🐼' }, ack)
      );
      assert.equal(bobJoin.ok, true);

      // 2. 管理员锁房后，新陌生玩家凭 inviteCode 被拦截
      const lockRes = await emitAck((ack) =>
        adminSocket.emit('room:toggle-lock', { locked: true }, ack)
      );
      assert.equal(lockRes.ok, true);

      const strangerSocket = await connectSocket(app.baseUrl);
      const strangerJoin = await emitAck<JoinRoomSuccess>((ack) =>
        strangerSocket.emit('room:join', { inviteCode, name: '陌生人' }, ack)
      );
      assert.equal(strangerJoin.ok, false);
      if (!strangerJoin.ok) {
        assert.equal(strangerJoin.code, 'ROOM_LOCKED');
      }
      strangerSocket.disconnect();

      // 3. 已入房玩家 Alice 断线后，在锁房状态下凭 reconnectToken 无感重连成功
      aliceSocket.disconnect();
      const aliceReconnectSocket = await connectSocket(app.baseUrl);
      const aliceRejoin = await emitAck<JoinRoomSuccess>((ack) =>
        aliceReconnectSocket.emit(
          'room:join',
          { roomId, reconnectToken: aliceJoin.data.reconnectToken },
          ack
        )
      );
      assert.equal(aliceRejoin.ok, true);
      assert.equal(aliceRejoin.data.playerId, aliceJoin.data.playerId);

      // 4. 谁是卧底开局，校验视角隔离（各人只看到自己的词，且没有 revealedSummary）
      let latestAdminSnap: RoomPublicSnapshot | null = null;
      let latestAliceSnap: RoomPublicSnapshot | null = null;
      let latestBobSnap: RoomPublicSnapshot | null = null;

      adminSocket.on('room:snapshot', (s) => {
        latestAdminSnap = s;
      });
      aliceReconnectSocket.on('room:snapshot', (s) => {
        latestAliceSnap = s;
      });
      bobSocket.on('room:snapshot', (s) => {
        latestBobSnap = s;
      });

      const startRes = await emitAck((ack) => adminSocket.emit('room:start', ack));
      assert.equal(startRes.ok, true);

      await new Promise((r) => setTimeout(r, 50));

      assert.ok(latestAdminSnap && latestAliceSnap && latestBobSnap);
      const sAdmin = latestAdminSnap as RoomPublicSnapshot<UndercoverClientState>;
      const sAlice = latestAliceSnap as RoomPublicSnapshot<UndercoverClientState>;
      const sBob = latestBobSnap as RoomPublicSnapshot<UndercoverClientState>;

      assert.equal(sAdmin.phase, 'playing');
      assert.equal(sAdmin.gameState?.kind, 'undercover');
      assert.equal(sAdmin.gameState?.stage, 'speaking');
      assert.equal(sAlice.gameState?.revealedSummary, undefined);
      assert.equal(sBob.gameState?.revealedSummary, undefined);
      assert.ok(sAdmin.gameState?.myWord);
      assert.ok(sAlice.gameState?.myWord);
      assert.ok(sBob.gameState?.myWord);

      const words = [
        sAdmin.gameState?.myWord,
        sAlice.gameState?.myWord,
        sBob.gameState?.myWord
      ];
      // 3人局1卧底2平民：正好有2个相同平民词和1个不同卧底词
      assert.equal(new Set(words).size, 2);

      // 5. 原班人马切换游戏（切到 AI 海龟汤 -> 再切到瞎掰王）
      const switchRes = await emitAck((ack) =>
        adminSocket.emit('room:switch-game', { gameId: 'turtle-soup' }, ack)
      );
      assert.equal(switchRes.ok, true);
      await new Promise((r) => setTimeout(r, 40));
      assert.equal((latestAliceSnap as RoomPublicSnapshot | null)?.gameId, 'turtle-soup');
      assert.equal((latestAliceSnap as RoomPublicSnapshot | null)?.phase, 'lobby');

      // 6. 重置邀请码后，旧邀请码失效、新邀请码生效
      const resetRes = await emitAck<{ inviteCode: string }>((ack) =>
        adminSocket.emit('room:reset-invite', ack)
      );
      assert.equal(resetRes.ok, true);
      const nextCode = resetRes.data.inviteCode;
      assert.notEqual(nextCode, inviteCode);

      const oldCheck = await (await fetch(`${app.baseUrl}/api/invite/${inviteCode}`)).json() as {
        valid: boolean;
      };
      const newCheck = await (await fetch(`${app.baseUrl}/api/invite/${nextCode}`)).json() as {
        valid: boolean;
      };
      assert.equal(oldCheck.valid, false);
      assert.equal(newCheck.valid, true);

      aliceReconnectSocket.disconnect();
    } finally {
      adminSocket.disconnect();
      bobSocket.disconnect();
    }
  });
});
