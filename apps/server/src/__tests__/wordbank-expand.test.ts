import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { createApp } from '../app.js';
import type { WordBankKey } from '../ai/aiService.js';

function createMockAiJsonResponse(payload: unknown): Response {
  return new Response(
    JSON.stringify({
      choices: [
        {
          message: {
            content: JSON.stringify(payload)
          }
        }
      ]
    }),
    {
      status: 200,
      headers: { 'Content-Type': 'application/json' }
    }
  );
}

describe('沉淀词库 AI 扩展接口集成测试', () => {
  it('未登录、非管理员及未配置 AI Key 时应正确拦截', async () => {
    const app = await createApp({
      envOverrides: {
        NODE_ENV: 'test',
        HOST: '127.0.0.1',
        PORT: '0',
        ADMIN_USERNAME: 'admin',
        ADMIN_PASSWORD: 'test-password',
        ADMIN_SESSION_SECRET: 'test-session-secret-longer-than-16-chars',
        DATABASE_PATH: ':memory:',
        AI_API_KEY: '',
        AI_BACKUP_API_KEY: ''
      }
    });
    await app.start();

    try {
      // 1. 未登录返回 401
      const unauthRes = await fetch(`${app.baseUrl}/api/admin/wordbank/expand`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ bank: 'wordPairs', count: 5 })
      });
      assert.equal(unauthRes.status, 401);

      // 2. 管理员登录
      const adminLogin = await fetch(`${app.baseUrl}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: 'admin', password: 'test-password' })
      });
      assert.equal(adminLogin.status, 200);
      const adminCookie = (adminLogin.headers.get('set-cookie') ?? '').split(';')[0] ?? '';

      // 3. 创建普通注册玩家并登录，验证 403 拦截
      const createUserRes = await fetch(`${app.baseUrl}/api/admin/users`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          cookie: adminCookie
        },
        body: JSON.stringify({
          username: 'player1',
          password: 'player-password-123',
          displayName: '普通玩家'
        })
      });
      assert.equal(createUserRes.status, 201);

      const playerLogin = await fetch(`${app.baseUrl}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: 'player1', password: 'player-password-123' })
      });
      assert.equal(playerLogin.status, 200);
      const playerCookie = (playerLogin.headers.get('set-cookie') ?? '').split(';')[0] ?? '';

      const playerExpand = await fetch(`${app.baseUrl}/api/admin/wordbank/expand`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          cookie: playerCookie
        },
        body: JSON.stringify({ bank: 'wordPairs', count: 5 })
      });
      assert.equal(playerExpand.status, 403);

      // 4. 管理员在未配置 AI_API_KEY 时调用返回 400
      const noKeyRes = await fetch(`${app.baseUrl}/api/admin/wordbank/expand`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          cookie: adminCookie
        },
        body: JSON.stringify({ bank: 'wordPairs', count: 5 })
      });
      assert.equal(noKeyRes.status, 400);
    } finally {
      await app.close();
    }
  });

  it('支持 6 类词库批量扩展、去重（含反向词对）、并发锁与上游异常返回', async () => {
    let mode: 'normal' | 'duplicate' | 'slow' | 'error' = 'normal';
    let releaseSlow!: () => void;

    const aiFetcher: typeof fetch = async (_url, init) => {
      if (mode === 'error') {
        return new Response('upstream error', { status: 500 });
      }
      if (mode === 'slow') {
        await new Promise<void>((resolve) => {
          releaseSlow = resolve;
        });
        return createMockAiJsonResponse({
          words: ['测试词甲', '测试词乙', '测试词丙', '测试词丁', '测试词戊']
        });
      }

      const body = JSON.parse(String(init?.body ?? '{}')) as {
        messages?: Array<{ role: string; content: string }>;
      };
      const sysPrompt = body.messages?.[0]?.content ?? '';

      if (sysPrompt.includes('谁是卧底')) {
        if (mode === 'duplicate') {
          return createMockAiJsonResponse({
            pairs: [
              { civilianWord: '星云奶绿', undercoverWord: '银河拿铁', category: '饮品' },
              { civilianWord: '星海慕斯', undercoverWord: '极光布丁', category: '甜点' }
            ]
          });
        }
        return createMockAiJsonResponse({
          pairs: [
            { civilianWord: '银河拿铁', undercoverWord: '星云奶绿', category: '饮品' },
            { civilianWord: '赛博可颂', undercoverWord: '量子贝果', category: '烘焙' }
          ]
        });
      }

      if (sysPrompt.includes('海龟汤')) {
        return createMockAiJsonResponse({
          soups: [
            {
              title: '凌晨三点的电梯镜子',
              surface: '男人深夜乘电梯回家，看到镜子后立刻报警。',
              truth: '镜子背面藏着破损的监控与求救字条，他发现被困在夹层的人。',
              keyClues: ['电梯镜子', '夹层求救', '深夜回家'],
              genre: 'urban'
            }
          ]
        });
      }

      if (sysPrompt.includes('瞎掰王')) {
        return createMockAiJsonResponse({
          questions: [
            {
              promptTitle: '生僻词释义',
              question: '古汉语中“朏”指的是什么自然现象？',
              realAnswer: '农历每月初三新月微明的样子。',
              questionType: 'rare-word'
            }
          ]
        });
      }

      if (sysPrompt.includes('真心话大冒险')) {
        return createMockAiJsonResponse({
          prompts: [
            {
              content: '分享一次你最社死但现在想起来很好笑的聚会经历',
              choice: 'truth',
              relation: 'friends',
              intensity: 'mild'
            },
            {
              content: '用夸张的广告配音腔朗读手边任意一件物品的说明书',
              choice: 'dare',
              relation: 'friends',
              intensity: 'mild'
            }
          ]
        });
      }

      if (sysPrompt.includes('害你在心口难开')) {
        return createMockAiJsonResponse({
          cards: [
            { content: '说“量子波动”', kind: 'word', scene: 'dinner', hint: '聊科幻话题引导' },
            { content: '比心眨眼三下', kind: 'action', scene: 'dinner', hint: '借口拍照引导' }
          ]
        });
      }

      return createMockAiJsonResponse({
        words: ['星际跃迁', '光年信标', '脉冲星云', '引力透镜', '曲率引擎'],
        themeLabel: '宇宙探索'
      });
    };

    const app = await createApp({
      envOverrides: {
        NODE_ENV: 'test',
        HOST: '127.0.0.1',
        PORT: '0',
        ADMIN_USERNAME: 'admin',
        ADMIN_PASSWORD: 'test-password',
        ADMIN_SESSION_SECRET: 'test-session-secret-longer-than-16-chars',
        DATABASE_PATH: ':memory:',
        AI_API_KEY: 'sk-test-expand',
        AI_MODEL: 'test-model'
      },
      aiFetcher
    });
    await app.start();

    try {
      const loginRes = await fetch(`${app.baseUrl}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: 'admin', password: 'test-password' })
      });
      const adminCookie = (loginRes.headers.get('set-cookie') ?? '').split(';')[0] ?? '';

      const beforeStats = (await (
        await fetch(`${app.baseUrl}/api/admin/stats`, { headers: { cookie: adminCookie } })
      ).json()) as Record<WordBankKey, { total: number; builtinCount: number; aiCount: number }>;

      const expandCases: Array<{
        payload: Record<string, unknown>;
        bank: WordBankKey;
        expectedInserted: number;
      }> = [
        {
          payload: { bank: 'wordPairs', count: 2, theme: '饮品甜点' },
          bank: 'wordPairs',
          expectedInserted: 2
        },
        {
          payload: { bank: 'turtleSoups', count: 1, theme: '都市日常' },
          bank: 'turtleSoups',
          expectedInserted: 1
        },
        {
          payload: { bank: 'bluffQuestions', count: 1, questionType: 'rare-word' },
          bank: 'bluffQuestions',
          expectedInserted: 1
        },
        {
          payload: {
            bank: 'truthOrDarePrompts',
            count: 2,
            choice: 'mixed',
            relation: 'friends',
            intensity: 'mild'
          },
          bank: 'truthOrDarePrompts',
          expectedInserted: 2
        },
        {
          payload: { bank: 'tabooCards', count: 2, cardMode: 'mixed', theme: '饭局聚餐' },
          bank: 'tabooCards',
          expectedInserted: 2
        },
        {
          payload: { bank: 'codenamesWords', count: 5, theme: '科技互联网' },
          bank: 'codenamesWords',
          expectedInserted: 5
        }
      ];

      for (const item of expandCases) {
        const res = await fetch(`${app.baseUrl}/api/admin/wordbank/expand`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            cookie: adminCookie
          },
          body: JSON.stringify(item.payload)
        });
        assert.equal(res.status, 200);
        const body = (await res.json()) as {
          ok: boolean;
          insertedCount: number;
          duplicateCount: number;
          preview: string[];
          stats: { total: number; aiCount: number };
        };
        assert.equal(body.ok, true);
        assert.equal(body.insertedCount, item.expectedInserted);
        assert.equal(body.duplicateCount, 0);
        assert.equal(body.preview.length, item.expectedInserted);
        assert.equal(body.stats.aiCount, beforeStats[item.bank].aiCount + item.expectedInserted);
      }

      // 反向词对去重验证（已有 乌龙奶茶/抹茶拿铁，再推 抹茶拿铁/乌龙奶茶 应跳过）
      mode = 'duplicate';
      const dupRes = await fetch(`${app.baseUrl}/api/admin/wordbank/expand`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          cookie: adminCookie
        },
        body: JSON.stringify({ bank: 'wordPairs', count: 2 })
      });
      assert.equal(dupRes.status, 200);
      const dupBody = (await dupRes.json()) as {
        insertedCount: number;
        duplicateCount: number;
        preview: string[];
      };
      assert.equal(dupBody.insertedCount, 1);
      assert.equal(dupBody.duplicateCount, 1);
      assert.equal(dupBody.preview.length, 1);

      // 同一词库并发锁验证（409）
      mode = 'slow';
      const firstReq = fetch(`${app.baseUrl}/api/admin/wordbank/expand`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          cookie: adminCookie
        },
        body: JSON.stringify({ bank: 'codenamesWords', count: 5 })
      });
      await new Promise((r) => setTimeout(r, 30));
      const secondReq = await fetch(`${app.baseUrl}/api/admin/wordbank/expand`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          cookie: adminCookie
        },
        body: JSON.stringify({ bank: 'codenamesWords', count: 5 })
      });
      assert.equal(secondReq.status, 409);
      releaseSlow();
      const firstRes = await firstReq;
      assert.equal(firstRes.status, 200);

      // 上游错误返回 502
      mode = 'error';
      const errRes = await fetch(`${app.baseUrl}/api/admin/wordbank/expand`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          cookie: adminCookie
        },
        body: JSON.stringify({ bank: 'turtleSoups', count: 1 })
      });
      assert.equal(errRes.status, 502);
    } finally {
      await app.close();
    }
  });
});
