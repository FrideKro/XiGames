import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { loadServerEnv } from '../config/env.js';
import { AppDatabase } from '../db/database.js';
import { WordPairRepo } from '../db/wordPairRepo.js';
import { TurtleSoupRepo } from '../db/turtleSoupRepo.js';
import { BluffQuestionRepo } from '../db/bluffQuestionRepo.js';
import { TruthOrDareRepo } from '../db/truthOrDareRepo.js';
import { AiService } from '../ai/aiService.js';

function createTestRepos(db: AppDatabase) {
  return {
    wordPairs: new WordPairRepo(db),
    turtleSoups: new TurtleSoupRepo(db),
    bluffQuestions: new BluffQuestionRepo(db),
    truthOrDarePrompts: new TruthOrDareRepo(db)
  };
}

describe('AI_DISABLE_THINKING 配置与请求体透传', () => {
  it('loadServerEnv 应正确解析 AI_DISABLE_THINKING 的布尔语义', () => {
    const prevValue = process.env.AI_DISABLE_THINKING;
    try {
      delete process.env.AI_DISABLE_THINKING;
      assert.equal(loadServerEnv({ NODE_ENV: 'test' }).aiDisableThinking, false);
    } finally {
      if (prevValue === undefined) {
        delete process.env.AI_DISABLE_THINKING;
      } else {
        process.env.AI_DISABLE_THINKING = prevValue;
      }
    }

    for (const falsy of ['', 'false', 'FALSE', '0', 'no']) {
      const env = loadServerEnv({ NODE_ENV: 'test', AI_DISABLE_THINKING: falsy });
      assert.equal(env.aiDisableThinking, false, `预期 "${falsy}" 解析为 false`);
    }

    for (const truthy of ['true', 'TRUE', ' 1 ', 'yes', 'Yes']) {
      const env = loadServerEnv({ NODE_ENV: 'test', AI_DISABLE_THINKING: truthy });
      assert.equal(env.aiDisableThinking, true, `预期 "${truthy}" 解析为 true`);
    }
  });

  it('AI_DISABLE_THINKING=false 时非流式与流式请求均不包含 thinking 字段', async () => {
    const db = new AppDatabase(':memory:');
    const capturedBodies: Array<Record<string, unknown>> = [];

    try {
      const env = loadServerEnv({
        NODE_ENV: 'test',
        DATABASE_PATH: ':memory:',
        AI_API_KEY: 'sk-mock-key',
        AI_MODEL: 'mock-model',
        AI_DISABLE_THINKING: 'false'
      });

      const ai = new AiService(env, createTestRepos(db), {
        fetcher: async (_input, init) => {
          const body = JSON.parse(String(init?.body ?? '{}')) as Record<string, unknown>;
          capturedBodies.push(body);

          if (body.stream) {
            const encoder = new TextEncoder();
            const stream = new ReadableStream({
              start(controller) {
                controller.enqueue(
                  encoder.encode(
                    `data: ${JSON.stringify({
                      choices: [{ delta: { content: 'VERDICT: yes\nCLUE: NONE\nREPLY: 是的，方向正确。' } }]
                    })}\n\n`
                  )
                );
                controller.enqueue(encoder.encode('data: [DONE]\n\n'));
                controller.close();
              }
            });
            return new Response(stream, {
              status: 200,
              headers: { 'content-type': 'text/event-stream' }
            });
          }

          return new Response(
            JSON.stringify({
              choices: [
                {
                  message: {
                    content: JSON.stringify({
                      civilianWord: '咖啡',
                      undercoverWord: '红茶',
                      category: '饮品'
                    })
                  }
                }
              ]
            }),
            { status: 200, headers: { 'content-type': 'application/json' } }
          );
        }
      });

      const words = await ai.resolveUndercoverWordPair({
        roomId: 'test-room-off',
        wordSource: 'ai',
        theme: '饮品',
        excludeWords: [],
        excludeKeys: new Set()
      });
      assert.equal(words.wordOrigin, 'ai');

      const judge = await ai.judgeTurtleSoupQuestion({
        roomId: 'test-room-off',
        title: '测试汤',
        surface: '测试汤面',
        truth: '测试汤底',
        keyClues: ['关键线索'],
        qaHistory: [],
        question: '是这样吗？'
      });
      assert.equal(judge.usedAi, true);

      assert.equal(capturedBodies.length, 2);
      for (const body of capturedBodies) {
        assert.equal('thinking' in body, false);
      }
    } finally {
      db.close();
    }
  });

  it('AI_DISABLE_THINKING=true 时非流式与流式请求均附带 thinking: { type: "disabled" }', async () => {
    const db = new AppDatabase(':memory:');
    const capturedBodies: Array<Record<string, unknown>> = [];

    try {
      const env = loadServerEnv({
        NODE_ENV: 'test',
        DATABASE_PATH: ':memory:',
        AI_API_KEY: 'sk-mock-key',
        AI_MODEL: 'mock-model',
        AI_DISABLE_THINKING: 'true'
      });

      const ai = new AiService(env, createTestRepos(db), {
        fetcher: async (_input, init) => {
          const body = JSON.parse(String(init?.body ?? '{}')) as Record<string, unknown>;
          capturedBodies.push(body);

          if (body.stream) {
            const encoder = new TextEncoder();
            const stream = new ReadableStream({
              start(controller) {
                controller.enqueue(
                  encoder.encode(
                    `data: ${JSON.stringify({
                      choices: [{ delta: { content: 'VERDICT: yes\nCLUE: 关键线索\nREPLY: 是的！' } }]
                    })}\n\n`
                  )
                );
                controller.enqueue(encoder.encode('data: [DONE]\n\n'));
                controller.close();
              }
            });
            return new Response(stream, {
              status: 200,
              headers: { 'content-type': 'text/event-stream' }
            });
          }

          return new Response(
            JSON.stringify({
              choices: [
                {
                  message: {
                    content: JSON.stringify({
                      civilianWord: '豆浆',
                      undercoverWord: '米浆',
                      category: '饮品'
                    })
                  }
                }
              ]
            }),
            { status: 200, headers: { 'content-type': 'application/json' } }
          );
        }
      });

      const words = await ai.resolveUndercoverWordPair({
        roomId: 'test-room-on',
        wordSource: 'ai',
        theme: '饮品',
        excludeWords: [],
        excludeKeys: new Set()
      });
      assert.equal(words.wordOrigin, 'ai');
      assert.equal(words.civilianWord, '豆浆');

      const judge = await ai.judgeTurtleSoupQuestion({
        roomId: 'test-room-on',
        title: '测试汤',
        surface: '测试汤面',
        truth: '测试汤底',
        keyClues: ['关键线索'],
        qaHistory: [],
        question: '是这样吗？'
      });
      assert.equal(judge.usedAi, true);
      assert.equal(judge.verdict, 'yes');
      assert.equal(judge.matchedClue, '关键线索');

      assert.equal(capturedBodies.length, 2);
      for (const body of capturedBodies) {
        assert.deepEqual(body.thinking, { type: 'disabled' });
      }
    } finally {
      db.close();
    }
  });

  it('loadServerEnv 应正确解析与校验 AI_TIMEOUT_MS 默认值与边界', () => {
    const prevValue = process.env.AI_TIMEOUT_MS;
    try {
      delete process.env.AI_TIMEOUT_MS;
      assert.equal(loadServerEnv({ NODE_ENV: 'test' }).aiTimeoutMs, 15_000);
    } finally {
      if (prevValue === undefined) {
        delete process.env.AI_TIMEOUT_MS;
      } else {
        process.env.AI_TIMEOUT_MS = prevValue;
      }
    }

    for (const empty of ['', '   ']) {
      assert.equal(
        loadServerEnv({ NODE_ENV: 'test', AI_TIMEOUT_MS: empty }).aiTimeoutMs,
        15_000
      );
    }

    assert.equal(
      loadServerEnv({ NODE_ENV: 'test', AI_TIMEOUT_MS: '25000' }).aiTimeoutMs,
      25_000
    );

    for (const invalid of ['500', '200000', 'abc']) {
      assert.throws(() => loadServerEnv({ NODE_ENV: 'test', AI_TIMEOUT_MS: invalid }));
    }
  });

  it('AiService 应应用 env.aiTimeoutMs 并在超时后触发本地兜底', async () => {
    const db = new AppDatabase(':memory:');
    let aborted = false;

    try {
      const env = loadServerEnv({
        NODE_ENV: 'test',
        DATABASE_PATH: ':memory:',
        AI_API_KEY: 'sk-mock-key',
        AI_MODEL: 'mock-model',
        AI_TIMEOUT_MS: '1000'
      });

      const ai = new AiService(env, createTestRepos(db), {
        fetcher: async (_input, init) =>
          new Promise<Response>((_resolve, reject) => {
            const signal = init?.signal;
            if (signal?.aborted) {
              aborted = true;
              reject(signal.reason ?? new Error('aborted'));
              return;
            }
            signal?.addEventListener(
              'abort',
              () => {
                aborted = true;
                reject(signal.reason ?? new Error('aborted'));
              },
              { once: true }
            );
          })
      });

      const startedAt = Date.now();
      const words = await ai.resolveUndercoverWordPair({
        roomId: 'test-room-timeout',
        wordSource: 'ai',
        theme: '日常饮品',
        excludeWords: [],
        excludeKeys: new Set()
      });
      const elapsedMs = Date.now() - startedAt;

      assert.equal(aborted, true);
      assert.equal(words.wordOrigin, 'ai-fallback');
      assert.ok(elapsedMs >= 900 && elapsedMs < 4000, `实际耗时 ${elapsedMs}ms 超出预期窗口`);
    } finally {
      db.close();
    }
  });
});
