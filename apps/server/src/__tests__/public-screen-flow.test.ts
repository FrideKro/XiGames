import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import type { JoinRoomSuccess, JoinScreenSuccess, RoomPublicSnapshot } from '@xigames/shared';
import {
  GAME_LIST,
  getGameModule,
  type FakeArtistClientState,
  type NumberBombClientState,
  type OneNightWerewolfClientState,
  type SecretMissionsClientState,
  type TabooHeadClientState,
  type UndercoverClientState,
  type WavelengthClientState
} from '@xigames/games';
import { createApp, type AppInstance } from '../app.js';
import { RoomManager } from '../rooms/RoomManager.js';
import { createSocketPool, emitAck, waitFor } from './test-helpers.js';

describe('XiGames 聚会公屏（免入座、令牌鉴权、防泄密与广播同步）', () => {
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
        ADMIN_PASSWORD: 'screen-test-password',
        ADMIN_SESSION_SECRET: 'test-session-secret-longer-than-16-chars',
        DATABASE_PATH: ':memory:',
        AI_API_KEY: ''
      }
    });
    await app.start();

    const loginRes = await fetch(`${app.baseUrl}/api/admin/login`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ username: 'admin', password: 'screen-test-password' })
    });
    assert.equal(loginRes.status, 200);
    adminCookie = (loginRes.headers.get('set-cookie') ?? '').split(';')[0] ?? '';

    const createRes = await fetch(`${app.baseUrl}/api/admin/rooms`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', cookie: adminCookie },
      body: JSON.stringify({
        title: '客厅电视聚会局',
        gameId: 'undercover',
        config: { undercoverCount: 1, blankCount: 0, theme: '饮品' },
        entryPolicy: 'guest',
        password: '654321'
      })
    });
    assert.equal(createRes.status, 201);
    const created = (await createRes.json()) as {
      ok: boolean;
      room: { roomId: string; inviteCode: string };
    };
    roomId = created.room.roomId;
    inviteCode = created.room.inviteCode;
  });

  after(async () => {
    await app.close();
  });

  it('公屏免入座连接：无密码被拒、凭密码或 screenToken 直连、锁房兼容、不占席位且令牌可重置', async () => {
    const pool = createSocketPool();
    try {
      const host = await pool.connect(app.baseUrl, adminCookie);
      const hostJoin = await emitAck<JoinRoomSuccess>((ack) =>
        host.emit('room:join', { roomId, name: '房主', avatar: '🦊' }, ack)
      );
      assert.equal(hostJoin.ok, true);
      const initialScreenToken = hostJoin.data.snapshot.screenToken;
      assert.ok(initialScreenToken && initialScreenToken.length >= 16);

      // 普通玩家不应收到 screenToken
      const guest = await pool.connect(app.baseUrl);
      const guestJoin = await emitAck<JoinRoomSuccess>((ack) =>
        guest.emit(
          'room:join',
          { inviteCode, roomPassword: '654321', name: '玩家A', avatar: '🐼' },
          ack
        )
      );
      assert.equal(guestJoin.ok, true);
      assert.equal(guestJoin.data.snapshot.screenToken, undefined);

      // 未带密码和令牌连接有密房间被拒
      const unauthScreen = await pool.connect(app.baseUrl);
      const failNoPwd = await emitAck<JoinScreenSuccess>((ack) =>
        unauthScreen.emit('room:join-screen', { inviteCode }, ack)
      );
      assert.equal(failNoPwd.ok, false);
      assert.equal(failNoPwd.code, 'PASSWORD_REQUIRED');

      const failWrongPwd = await emitAck<JoinScreenSuccess>((ack) =>
        unauthScreen.emit('room:join-screen', { inviteCode, roomPassword: '000000' }, ack)
      );
      assert.equal(failWrongPwd.ok, false);
      assert.equal(failWrongPwd.code, 'INVALID_ROOM_PASSWORD');

      // 锁房后，凭 screenToken 依然可以免密直连公屏
      const lockRes = await emitAck((ack) => host.emit('room:toggle-lock', { locked: true }, ack));
      assert.equal(lockRes.ok, true);

      let latestHostSnap: RoomPublicSnapshot = hostJoin.data.snapshot;
      host.on('room:snapshot', (s: RoomPublicSnapshot) => {
        latestHostSnap = s;
      });

      const screenJoin = await emitAck<JoinScreenSuccess>((ack) =>
        unauthScreen.emit('room:join-screen', { inviteCode, screenToken: initialScreenToken }, ack)
      );
      assert.equal(screenJoin.ok, true);
      const snap = screenJoin.data.snapshot;
      assert.equal(snap.isPublicScreen, true);
      assert.equal(snap.selfPlayerId, '');
      assert.equal(snap.isSelfAdmin, false);
      assert.equal(snap.roomPassword, undefined);
      assert.equal(snap.screenToken, undefined);
      assert.equal(snap.inviteCode, inviteCode); // 大厅阶段允许展示扫码邀请码
      assert.equal(snap.players.length, 2); // 公屏不占玩家席位
      assert.equal(snap.screenCount, 1);

      await waitFor(() => latestHostSnap.screenCount === 1);

      // 公屏无法执行房主或游戏操作
      const screenStartAttempt = await emitAck((ack) => unauthScreen.emit('room:start', ack));
      assert.equal(screenStartAttempt.ok, false);

      // 重置公屏令牌会踢出旧公屏，旧令牌失效，新令牌可连
      let kickedReason = '';
      unauthScreen.on('room:kicked', (p: { reason: string }) => {
        kickedReason = p.reason;
      });
      const resetRes = await emitAck<{ screenToken: string }>((ack) =>
        host.emit('room:reset-screen-token', ack)
      );
      assert.equal(resetRes.ok, true);
      assert.notEqual(resetRes.data.screenToken, initialScreenToken);
      await waitFor(() => kickedReason.includes('重置公屏'));

      const screen2 = await pool.connect(app.baseUrl);
      const oldTokenRetry = await emitAck<JoinScreenSuccess>((ack) =>
        screen2.emit('room:join-screen', { inviteCode, screenToken: initialScreenToken }, ack)
      );
      assert.equal(oldTokenRetry.ok, false);
      assert.equal(oldTokenRetry.code, 'INVALID_SCREEN_TOKEN');

      // 即使房间清除密码，已失效的旧 screenToken 也必须被拒，不得静默降级放行
      const clearPwdRes = await emitAck((ack) =>
        host.emit('room:update-password', { password: null }, ack)
      );
      assert.equal(clearPwdRes.ok, true);
      const oldTokenNoPwd = await emitAck<JoinScreenSuccess>((ack) =>
        screen2.emit('room:join-screen', { inviteCode, screenToken: initialScreenToken }, ack)
      );
      assert.equal(oldTokenNoPwd.ok, false);
      assert.equal(oldTokenNoPwd.code, 'INVALID_SCREEN_TOKEN');

      const newTokenJoin = await emitAck<JoinScreenSuccess>((ack) =>
        screen2.emit(
          'room:join-screen',
          { inviteCode, screenToken: resetRes.data.screenToken },
          ack
        )
      );
      assert.equal(newTokenJoin.ok, true);

      // 解锁以便后续用例复用
      await emitAck((ack) => host.emit('room:toggle-lock', { locked: false }, ack));
    } finally {
      pool.disconnectAll();
    }
  });

  it('全部 14 款游戏在局中对公屏严格脱敏（重点拦截害你在心口难开与秘密任务）', () => {
    const manager = new RoomManager();
    const seeds = [
      { id: 'p1', name: '甲', avatar: '🦊', isAdmin: true },
      { id: 'p2', name: '乙', avatar: '🐼', isAdmin: false },
      { id: 'p3', name: '丙', avatar: '🐸', isAdmin: false },
      { id: 'p4', name: '丁', avatar: '🦁', isAdmin: false }
    ];

    for (const meta of GAME_LIST) {
      const created = manager.createRoom({
        title: `防泄密校验-${meta.id}`,
        gameId: meta.id,
        ownerUserId: 'usr_root_admin',
        ownerName: 'admin',
        ownerRole: 'admin'
      });
      assert.equal(created.ok, true);
      const room = created.room;

      const mod = getGameModule(meta.id);
      const config = mod.configSchema.parse(mod.defaultConfig);
      room.phase = 'playing';
      room.gameState = mod.createInitialState({
        players: seeds,
        config,
        now: Date.now()
      });

      const screenSnap = manager.buildSnapshotForScreen(room);
      assert.equal(screenSnap.isPublicScreen, true);
      assert.equal(screenSnap.selfPlayerId, '');
      assert.equal(screenSnap.isSelfAdmin, false);
      assert.equal(screenSnap.inviteCode, undefined, `${meta.id} 局中不应下发邀请码`);
      assert.equal(screenSnap.screenToken, undefined);
      assert.equal(screenSnap.roomPassword, undefined);

      // 逐款核心防泄密断言（校验公屏快照不包含真实底牌/词卡/秘密任务/禁忌词）
      const serialized = JSON.stringify(screenSnap.gameState);
      if (meta.id === 'undercover') {
        const gs = screenSnap.gameState as UndercoverClientState;
        const raw = room.gameState as { civilianWord: string; undercoverWord: string };
        assert.equal(gs.myWord, null);
        assert.equal(serialized.includes(raw.civilianWord), false, '卧底局中公屏不应包含平民词');
        assert.equal(serialized.includes(raw.undercoverWord), false, '卧底局中公屏不应包含卧底词');
      } else if (meta.id === 'one-night-werewolf') {
        const gs = screenSnap.gameState as OneNightWerewolfClientState;
        assert.equal(gs.myInitialRole, null);
      } else if (meta.id === 'fake-artist') {
        const gs = screenSnap.gameState as FakeArtistClientState;
        const raw = room.gameState as { secretWord: string };
        assert.equal(gs.myWord, null);
        assert.equal(gs.isMyTurn, false);
        assert.equal(serialized.includes(raw.secretWord), false, '卧底画画局中公屏不应包含真词');
      } else if (meta.id === 'wavelength') {
        const gs = screenSnap.gameState as WavelengthClientState;
        assert.equal(gs.myPartnerChoice ?? null, null);
      } else if (meta.id === 'number-bomb') {
        const gs = screenSnap.gameState as NumberBombClientState;
        assert.equal(gs.stage, 'playing');
      } else if (meta.id === 'taboo-head') {
        const gs = screenSnap.gameState as TabooHeadClientState;
        const raw = room.gameState as {
          players: Record<string, { currentCard?: { content?: string } | null }>;
        };
        for (const slot of Object.values(gs.players)) {
          assert.equal(slot.currentCard, null, '公屏绝不能泄露任何玩家的禁忌词');
        }
        for (const rawSlot of Object.values(raw.players)) {
          const content = rawSlot.currentCard?.content;
          if (content) {
            assert.equal(serialized.includes(content), false, '公屏快照不得含禁忌词正文');
          }
        }
      } else if (meta.id === 'secret-missions') {
        const gs = screenSnap.gameState as SecretMissionsClientState;
        const raw = room.gameState as {
          missions: Record<string, { title?: string } | null>;
        };
        assert.equal(gs.myMission, null, '公屏绝不能泄露任何玩家的秘密任务');
        for (const mission of Object.values(raw.missions)) {
          if (mission?.title) {
            assert.equal(serialized.includes(mission.title), false, '公屏快照不得含秘密任务标题');
          }
        }
      }
    }
  });
});
