import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type {
  AuthUserPublic,
  PublicSharePayload,
  RecordStatsResponse,
  ShareLinkItem
} from '@xigames/shared';
import { createApp } from '../app.js';

function createTestEnv() {
  return {
    NODE_ENV: 'test',
    HOST: '127.0.0.1',
    PORT: '0',
    TRUST_PROXY: '1',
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
  return (res.headers.get('set-cookie') ?? '').split(';')[0] ?? '';
}

describe('战绩统计、趣味成就与免登录分享短链测试', () => {
  it('应按时间周期聚合统计与 4 项成就，严格剔除游客身份且支持免登录分享与防枚举限流', async () => {
    const app = await createApp({ envOverrides: createTestEnv() });
    await app.start();

    try {
      const adminCookie = await loginAs(app.baseUrl, 'admin', 'admin-password-123');

      const createUser = async (username: string, displayName: string, avatar: string) => {
        const res = await fetch(`${app.baseUrl}/api/admin/users`, {
          method: 'POST',
          headers: { 'content-type': 'application/json', cookie: adminCookie },
          body: JSON.stringify({
            username,
            password: `${username}-pass-123`,
            displayName,
            avatar,
            role: 'user'
          })
        });
        assert.equal(res.status, 201);
        return ((await res.json()) as { user: AuthUserPublic }).user;
      };

      const alice = await createUser('alice', '爱丽丝', '🦊');
      const bob = await createUser('bob', '鲍勃', '🐼');

      const now = Date.now();
      const oldTs = now - 60 * 24 * 60 * 60 * 1000; // 60 天前（不在今日/本月）

      // 局 1：60 天前，alice 胜、bob 负、游客全胜（游客不可进总榜与成就）
      app.gameRecordRepo.saveRecord({
        id: 'rec_old_1',
        roomId: 'rm_1',
        roomTitle: '跨月回忆局',
        ownerUserId: alice.id,
        ownerName: alice.displayName,
        gameId: 'undercover',
        gameName: '谁是卧底',
        entryPolicy: 'guest',
        startedAt: oldTs - 120_000,
        endedAt: oldTs,
        durationSec: 120,
        draft: {
          winnerSummary: '平民阵营获胜',
          topicSummary: '词条：牛奶 / 豆浆',
          result: { winner: 'civilian' },
          players: [
            { playerSeatId: 's1', roleLabel: '平民', isWinner: true },
            { playerSeatId: 's2', roleLabel: '卧底', isWinner: false },
            { playerSeatId: 's3', roleLabel: '平民', isWinner: true }
          ]
        },
        playersMeta: new Map([
          [
            's1',
            { userId: alice.id, nickname: alice.displayName, avatar: alice.avatar, isGuest: false }
          ],
          ['s2', { userId: bob.id, nickname: bob.displayName, avatar: bob.avatar, isGuest: false }],
          ['s3', { userId: null, nickname: '路人王游客', avatar: '🎭', isGuest: true }]
        ])
      });

      // 局 2 & 3：今天，alice 在卧底连胜 2 局，bob 胜 1 负 1，游客继续连胜
      for (const idx of [1, 2]) {
        app.gameRecordRepo.saveRecord({
          id: `rec_today_${idx}`,
          roomId: 'rm_2',
          roomTitle: '今晚开黑房',
          ownerUserId: alice.id,
          ownerName: alice.displayName,
          gameId: idx === 1 ? 'undercover' : 'number-bomb',
          gameName: idx === 1 ? '谁是卧底' : '数字炸弹',
          entryPolicy: 'guest',
          startedAt: now - (3 - idx) * 60_000,
          endedAt: now - (3 - idx) * 30_000,
          durationSec: 90,
          draft: {
            winnerSummary: idx === 1 ? '卧底阵营获胜' : '幸存者获胜',
            topicSummary: idx === 1 ? '词条：火锅 / 麻辣烫' : '炸弹 42',
            result: { round: idx },
            players: [
              { playerSeatId: 's1', roleLabel: '胜方', isWinner: true },
              { playerSeatId: 's2', roleLabel: '参与', isWinner: idx === 2 },
              { playerSeatId: 's3', roleLabel: '游客', isWinner: true }
            ]
          },
          playersMeta: new Map([
            [
              's1',
              {
                userId: alice.id,
                nickname: alice.displayName,
                avatar: alice.avatar,
                isGuest: false
              }
            ],
            [
              's2',
              { userId: bob.id, nickname: bob.displayName, avatar: bob.avatar, isGuest: false }
            ],
            ['s3', { userId: null, nickname: '路人王游客', avatar: '🎭', isGuest: true }]
          ])
        });
      }

      const aliceCookie = await loginAs(app.baseUrl, 'alice', 'alice-pass-123');

      // 1. 非法 period 应返回 400
      const badPeriod = await fetch(`${app.baseUrl}/api/records/stats?period=invalid`, {
        headers: { cookie: aliceCookie }
      });
      assert.equal(badPeriod.status, 400);

      // 2. period=today 统计：应仅含今天 2 局，且总榜不包含游客
      const todayRes = await fetch(`${app.baseUrl}/api/records/stats?period=today`, {
        headers: { cookie: aliceCookie }
      });
      assert.equal(todayRes.status, 200);
      const todayStats = (await todayRes.json()) as RecordStatsResponse;
      assert.equal(todayStats.totalGames, 2);
      assert.equal(todayStats.totalPlayers, 2);
      assert.equal(
        todayStats.leaderboard.some((p) => p.nickname === '路人王游客'),
        false
      );

      const aliceToday = todayStats.leaderboard.find((p) => p.userId === alice.id)!;
      assert.equal(aliceToday.wins, 2);
      assert.equal(aliceToday.winRate, 100);
      assert.equal(aliceToday.maxWinStreak, 2);

      // 3. period=all 统计：共 3 局，alice 3 连胜 + 卧底 2 胜
      const allRes = await fetch(`${app.baseUrl}/api/records/stats?period=all`, {
        headers: { cookie: aliceCookie }
      });
      const allStats = (await allRes.json()) as RecordStatsResponse;
      assert.equal(allStats.totalGames, 3);
      const streakAch = allStats.achievements.find((a) => a.id === 'streak-master');
      assert.equal(streakAch?.holders[0]?.userId, alice.id);
      assert.equal(streakAch?.metricLabel, '3 连胜');
      const ucAch = allStats.achievements.find((a) => a.id === 'undercover-ace');
      assert.equal(ucAch?.holders[0]?.userId, alice.id);
      assert.equal(ucAch?.metricLabel, '卧底 2 胜');

      // 4. 创建时段战报分享并免登录访问
      const createShareRes = await fetch(`${app.baseUrl}/api/shares`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', cookie: aliceCookie },
        body: JSON.stringify({
          title: '周五桌游夜战报',
          period: 'today',
          includeLeaderboard: true,
          includeRecords: true,
          includeAchievements: true,
          expiryMode: '7d'
        })
      });
      assert.equal(createShareRes.status, 201);
      const { share } = (await createShareRes.json()) as { share: ShareLinkItem };
      assert.equal(share.code.length, 10);

      // 无需 Cookie 访问 /api/s/:code
      const pubRes = await fetch(`${app.baseUrl}/api/s/${share.code}`);
      assert.equal(pubRes.status, 200);
      const pubBody = (await pubRes.json()) as PublicSharePayload;
      assert.equal(pubBody.share.title, '周五桌游夜战报');
      assert.equal(pubBody.stats?.totalGames, 2);
      assert.equal(pubBody.records?.length, 2);

      // 5. 创建单局分享并免登录查看复盘详情
      const singleShareRes = await fetch(`${app.baseUrl}/api/shares`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', cookie: aliceCookie },
        body: JSON.stringify({
          recordId: 'rec_today_1',
          expiryMode: 'today'
        })
      });
      assert.equal(singleShareRes.status, 201);
      const { share: singleShare } = (await singleShareRes.json()) as { share: ShareLinkItem };
      const pubSingle = (await (
        await fetch(`${app.baseUrl}/api/s/${singleShare.code}`)
      ).json()) as PublicSharePayload;
      assert.equal(pubSingle.record?.id, 'rec_today_1');

      // 6. 删除分享后立即返回 404
      const delRes = await fetch(`${app.baseUrl}/api/shares/${share.id}`, {
        method: 'DELETE',
        headers: { cookie: aliceCookie }
      });
      assert.equal(delRes.status, 200);
      const afterDel = await fetch(`${app.baseUrl}/api/s/${share.code}`);
      assert.equal(afterDel.status, 404);

      // 7. 无效短码同一 IP 连续请求 20 次后第 21 次触发 429
      for (let i = 0; i < 20; i += 1) {
        const miss = await fetch(`${app.baseUrl}/api/s/NOTEXIST99`, {
          headers: { 'x-forwarded-for': '198.51.100.66' }
        });
        assert.equal(miss.status, 404);
      }
      const rateLimited = await fetch(`${app.baseUrl}/api/s/NOTEXIST99`, {
        headers: { 'x-forwarded-for': '198.51.100.66' }
      });
      assert.equal(rateLimited.status, 429);
    } finally {
      await app.close();
    }
  });

  it('F04 聚会战报分享范围裁剪、撤回与脱敏 AI 总结回退', async () => {
    let capturedPromptBody = '';
    let mockMode: 'ok' | 'broken' = 'ok';

    const app = await createApp({
      envOverrides: {
        ...createTestEnv(),
        AI_API_KEY: 'test-mock-key',
        AI_BASE_URL: 'https://mock-ai.local/v1',
        AI_MODEL: 'mock-model'
      },
      aiFetcher: async (_url, init) => {
        capturedPromptBody = String(init?.body ?? '');
        if (mockMode === 'broken') {
          return new Response('invalid json response', { status: 500 });
        }
        return new Response(
          JSON.stringify({
            choices: [
              {
                message: {
                  content: JSON.stringify({
                    headline: '今晚席位1带飞全场',
                    paragraphs: ['席位1拿下MVP，全桌玩得非常尽兴']
                  })
                }
              }
            ]
          }),
          { status: 200, headers: { 'content-type': 'application/json' } }
        );
      }
    });
    await app.start();

    try {
      const adminCookie = await loginAs(app.baseUrl, 'admin', 'admin-password-123');
      const now = Date.now();
      const meBody = (await (
        await fetch(`${app.baseUrl}/api/auth/me`, { headers: { cookie: adminCookie } })
      ).json()) as { user: { id: string } };
      const adminId = meBody.user.id;

      // 准备一场包含 2 局已结算对局的聚会场次
      app.partySessionRepo.upsertSession({
        id: 'pty_f04_1',
        roomId: 'rm_f04',
        roomTitle: '老友酒局',
        ownerUserId: adminId,
        ownerName: '房主',
        title: '周五老友聚会',
        presetId: 'old-friends',
        status: 'ended',
        startedAt: now - 1_800_000,
        endedAt: now
      });

      for (const idx of [1, 2]) {
        app.gameRecordRepo.saveRecord({
          id: `rec_f04_${idx}`,
          matchId: `match_f04_${idx}`,
          partySessionId: 'pty_f04_1',
          partyStepId: `stp_${idx}`,
          roomId: 'rm_f04',
          roomTitle: '老友酒局',
          ownerUserId: adminId,
          ownerName: '房主',
          gameId: 'undercover',
          gameName: '谁是卧底',
          entryPolicy: 'guest',
          startedAt: now - 1_000_000 + idx * 100_000,
          endedAt: now - 800_000 + idx * 100_000,
          durationSec: 200,
          draft: {
            winnerSummary: '平民胜出',
            topicSummary: '机密词条不应外泄',
            result: { secretRawText: '绝密自由文本' },
            players: [{ playerSeatId: 'seat_host', isWinner: true, score: 10 }]
          },
          playersMeta: new Map([
            ['seat_host', { userId: null, nickname: '真实昵称张三', avatar: '🦊', isGuest: true }]
          ])
        });
      }

      // 1. 默认场次分享只公开统计与称号，绝不含 records / summary / artworks
      const defaultShareRes = await fetch(`${app.baseUrl}/api/shares`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', cookie: adminCookie },
        body: JSON.stringify({ partySessionId: 'pty_f04_1', expiryMode: '7d' })
      });
      assert.equal(defaultShareRes.status, 201);
      const { share: defaultShare } = (await defaultShareRes.json()) as { share: ShareLinkItem };
      const pubDefault = (await (
        await fetch(`${app.baseUrl}/api/s/${defaultShare.code}`)
      ).json()) as PublicSharePayload;
      assert.ok(pubDefault.partyReport);
      assert.ok(Array.isArray(pubDefault.partyReport.participants));
      assert.ok(Array.isArray(pubDefault.partyReport.awards));
      assert.equal(pubDefault.partyReport.records, undefined);
      assert.equal(pubDefault.partyReport.summary, undefined);
      assert.equal(pubDefault.partyReport.artworks, undefined);

      // 2. 自定义只选 records + summary，不选 stats / awards，且验证隐私词条不外泄
      const customShareRes = await fetch(`${app.baseUrl}/api/shares`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', cookie: adminCookie },
        body: JSON.stringify({
          partySessionId: 'pty_f04_1',
          shareOptions: {
            includeStats: false,
            includeAwards: false,
            includeRecords: true,
            includeSummary: true,
            includeArtworks: false
          }
        })
      });
      assert.equal(customShareRes.status, 201);
      const { share: customShare } = (await customShareRes.json()) as { share: ShareLinkItem };
      const pubCustomRes = await fetch(`${app.baseUrl}/api/s/${customShare.code}`);
      const pubCustomText = await pubCustomRes.text();
      assert.ok(!pubCustomText.includes('机密词条不应外泄'));
      assert.ok(!pubCustomText.includes('绝密自由文本'));
      const pubCustom = JSON.parse(pubCustomText) as PublicSharePayload;
      assert.equal(pubCustom.partyReport?.participants, undefined);
      assert.equal(pubCustom.partyReport?.awards, undefined);
      assert.equal(pubCustom.partyReport?.records?.length, 2);
      assert.ok(pubCustom.partyReport?.summary);

      // 3. 撤回分享后立即 404
      const revokeRes = await fetch(`${app.baseUrl}/api/shares/${customShare.id}`, {
        method: 'DELETE',
        headers: { cookie: adminCookie }
      });
      assert.equal(revokeRes.status, 200);
      assert.equal((await fetch(`${app.baseUrl}/api/s/${customShare.code}`)).status, 404);

      // 4. AI 战报总结：发给模型的提示词仅含席位代号不含真实昵称与隐私文本，返回后还原昵称
      mockMode = 'ok';
      const aiRes = await fetch(`${app.baseUrl}/api/party-sessions/pty_f04_1/summary`, {
        method: 'POST',
        headers: { cookie: adminCookie }
      });
      assert.equal(aiRes.status, 200);
      const aiBody = (await aiRes.json()) as {
        ok: true;
        summary: { source: string; headline: string; paragraphs: string[] };
      };
      assert.equal(aiBody.summary.source, 'ai');
      assert.ok(!capturedPromptBody.includes('真实昵称张三'));
      assert.ok(!capturedPromptBody.includes('机密词条不应外泄'));
      assert.ok(capturedPromptBody.includes('席位1'));
      assert.ok(aiBody.summary.headline.includes('真实昵称张三'));

      // 5. 模型失败时自动回退本地模板总结
      mockMode = 'broken';
      const fallbackRes = await fetch(`${app.baseUrl}/api/party-sessions/pty_f04_1/summary`, {
        method: 'POST',
        headers: { cookie: adminCookie }
      });
      assert.equal(fallbackRes.status, 200);
      const fallbackBody = (await fallbackRes.json()) as {
        ok: true;
        summary: { source: string; headline: string };
      };
      assert.equal(fallbackBody.summary.source, 'template');
      assert.ok(fallbackBody.summary.headline.includes('周五老友聚会'));
    } finally {
      await app.close();
    }
  });

  it('匿名访客可通过 /api/s/:code/avatars 获取分享内玩家自定义头像且不泄露分享外用户', async () => {
    const app = await createApp({ envOverrides: createTestEnv() });
    await app.start();
    try {
      const adminCookie = await loginAs(app.baseUrl, 'admin', 'admin-password-123');
      const sampleJpeg = 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQEASABIAAD/';

      const createAlice = await fetch(`${app.baseUrl}/api/admin/users`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', cookie: adminCookie },
        body: JSON.stringify({
          username: 'share_alice',
          displayName: '分享爱丽丝',
          password: 'pass-alice-1'
        })
      });
      const alice = ((await createAlice.json()) as { user: { id: string } }).user;

      const createOutsider = await fetch(`${app.baseUrl}/api/admin/users`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', cookie: adminCookie },
        body: JSON.stringify({
          username: 'share_outsider',
          displayName: '局外人',
          password: 'pass-out-1'
        })
      });
      const outsider = ((await createOutsider.json()) as { user: { id: string } }).user;

      await fetch(`${app.baseUrl}/api/admin/users/${alice.id}`, {
        method: 'PATCH',
        headers: { 'content-type': 'application/json', cookie: adminCookie },
        body: JSON.stringify({ avatarData: sampleJpeg })
      });
      await fetch(`${app.baseUrl}/api/admin/users/${outsider.id}`, {
        method: 'PATCH',
        headers: { 'content-type': 'application/json', cookie: adminCookie },
        body: JSON.stringify({ avatarData: sampleJpeg })
      });

      const now = Date.now();
      app.gameRecordRepo.saveRecord({
        id: 'rec_share_avatar_1',
        roomId: 'room_share_avatar_1',
        roomTitle: '头像分享房',
        ownerUserId: alice.id,
        ownerName: '分享爱丽丝',
        gameId: 'undercover',
        gameName: '谁是卧底',
        entryPolicy: 'guest',
        startedAt: now - 30_000,
        endedAt: now,
        durationSec: 30,
        draft: {
          winnerSummary: '平民阵营获胜',
          topicSummary: '苹果 vs 梨',
          result: {},
          players: [{ playerSeatId: 'p1', isWinner: true }]
        },
        playersMeta: new Map([
          ['p1', { userId: alice.id, nickname: '分享爱丽丝', avatar: '🦊', isGuest: false }]
        ])
      });

      const shareRes = await fetch(`${app.baseUrl}/api/shares`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', cookie: adminCookie },
        body: JSON.stringify({ title: '头像分享测试', recordId: 'rec_share_avatar_1' })
      });
      const shareBody = (await shareRes.json()) as { share: { code: string } };

      const publicAvatarsRes = await fetch(
        `${app.baseUrl}/api/s/${shareBody.share.code}/avatars?ids=${alice.id},${outsider.id}`
      );
      assert.equal(publicAvatarsRes.status, 200);
      const publicAvatars = (await publicAvatarsRes.json()) as {
        ok: boolean;
        avatars: Record<string, { version: number; data: string | null }>;
      };
      assert.equal(publicAvatars.avatars[alice.id]?.version, 1);
      assert.equal(publicAvatars.avatars[alice.id]?.data, sampleJpeg);
      assert.equal(publicAvatars.avatars[outsider.id], undefined);

      const invalidShareRes = await fetch(
        `${app.baseUrl}/api/s/INVALIDCODE/avatars?ids=${alice.id}`
      );
      assert.equal(invalidShareRes.status, 404);
    } finally {
      await app.close();
    }
  });
});
