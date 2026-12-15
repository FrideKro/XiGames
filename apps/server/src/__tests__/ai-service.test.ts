import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { parseUndercoverThemes } from '@xigames/games';
import { loadServerEnv } from '../config/env.js';
import { AppDatabase } from '../db/database.js';
import { seedUndercoverWords } from '../db/seedUndercoverWords.js';
import { makeGroupKey, WordPairRepo } from '../db/wordPairRepo.js';
import { TruthOrDareRepo } from '../db/truthOrDareRepo.js';
import { TabooCardRepo } from '../db/tabooCardRepo.js';
import { seedTabooCards } from '../db/seedTabooCards.js';
import { CodenamesWordRepo } from '../db/codenamesWordRepo.js';
import { seedCodenamesWords } from '../db/seedCodenamesWords.js';
import { FakeArtistWordRepo } from '../db/fakeArtistWordRepo.js';
import { seedFakeArtistWords } from '../db/seedFakeArtistWords.js';
import { AiConfigRepo, ENV_CHANNEL_ID, ENV_MODEL_ID } from '../db/aiConfigRepo.js';
import { AiService } from '../ai/aiService.js';
import { createApp } from '../app.js';

function createTestRepos(db: AppDatabase) {
  return {
    aiConfig: new AiConfigRepo(db),
    wordPairs: new WordPairRepo(db),
    truthOrDarePrompts: new TruthOrDareRepo(db),
    tabooCards: new TabooCardRepo(db),
    codenamesWords: new CodenamesWordRepo(db),
    fakeArtistWords: new FakeArtistWordRepo(db)
  };
}

describe('AI_DISABLE_THINKING 配置与请求体透传', () => {
  it('loadServerEnv 应正确解析 AI_DISABLE_THINKING 的布尔语义', () => {
    const prevValue = process.env.AI_DISABLE_THINKING;
    try {
      delete process.env.AI_DISABLE_THINKING;
      assert.equal(loadServerEnv({ NODE_ENV: 'test' }).aiDisableThinking, true);
    } finally {
      if (prevValue === undefined) {
        delete process.env.AI_DISABLE_THINKING;
      } else {
        process.env.AI_DISABLE_THINKING = prevValue;
      }
    }

    for (const empty of ['', '   ']) {
      const env = loadServerEnv({ NODE_ENV: 'test', AI_DISABLE_THINKING: empty });
      assert.equal(env.aiDisableThinking, true, `预期 "${empty}" 回退为默认 true`);
    }

    for (const falsy of ['false', 'FALSE', '0', 'no']) {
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
                      choices: [
                        { delta: { content: 'VERDICT: yes\nCLUE: NONE\nREPLY: 是的，方向正确。' } }
                      ]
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
        theme: '饮品',
        excludeWords: [],
        excludeKeys: new Set()
      });
      assert.equal(words.wordOrigin, 'ai');

      assert.equal(capturedBodies.length, 1);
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
                      choices: [
                        { delta: { content: 'VERDICT: yes\nCLUE: 关键线索\nREPLY: 是的！' } }
                      ]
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
        theme: '饮品',
        excludeWords: [],
        excludeKeys: new Set()
      });
      assert.equal(words.wordOrigin, 'ai');
      assert.deepEqual(
        new Set([words.civilianWord, words.undercoverWord]),
        new Set(['豆浆', '米浆'])
      );

      assert.equal(capturedBodies.length, 1);
      for (const body of capturedBodies) {
        assert.deepEqual(body.thinking, { type: 'disabled' });
        assert.equal('chat_template_kwargs' in body, false);
      }
    } finally {
      db.close();
    }
  });

  it('AI_DISABLE_THINKING=true 且节点为 agnes 时非流式与流式请求均附带 chat_template_kwargs.enable_thinking=false', async () => {
    const db = new AppDatabase(':memory:');

    try {
      const env = loadServerEnv({
        NODE_ENV: 'test',
        DATABASE_PATH: ':memory:',
        AI_BASE_URL: 'https://apihub.agnes-ai.com/v1',
        AI_API_KEY: 'sk-agnes-mock',
        AI_MODEL: 'agnes-3.0-flash',
        AI_DISABLE_THINKING: 'true'
      });

      const capturedBodies: Array<Record<string, unknown>> = [];
      const ai = new AiService(env, createTestRepos(db), {
        fetcher: async (_input, init) => {
          const parsed = JSON.parse(String(init?.body ?? '{}')) as Record<string, unknown>;
          capturedBodies.push(parsed);

          if (parsed.stream) {
            return new Response(
              JSON.stringify({
                choices: [
                  {
                    message: {
                      content: JSON.stringify({
                        verdict: 'yes',
                        answerText: '是',
                        matchedClue: '关键线索'
                      })
                    }
                  }
                ]
              }),
              { status: 200, headers: { 'content-type': 'application/json' } }
            );
          }

          return new Response(
            JSON.stringify({
              choices: [
                {
                  message: {
                    content: JSON.stringify({
                      civilianWord: '豆浆',
                      undercoverWord: '米浆',
                      theme: '饮品'
                    })
                  }
                }
              ]
            }),
            { status: 200, headers: { 'content-type': 'application/json' } }
          );
        }
      });

      await ai.resolveUndercoverWordPair({
        roomId: 'test-room-agnes',
        theme: '饮品',
        excludeWords: [],
        excludeKeys: new Set()
      });

      assert.equal(capturedBodies.length, 1);
      for (const body of capturedBodies) {
        assert.deepEqual(body.chat_template_kwargs, { enable_thinking: false });
        assert.equal('thinking' in body, false);
      }
    } finally {
      db.close();
    }
  });

  it('AiConfigRepo 策略应使用代码默认超时并支持 SQLite 覆写且在超时后触发本地兜底', async () => {
    const db = new AppDatabase(':memory:');
    let aborted = false;

    try {
      const repos = createTestRepos(db);
      assert.equal(repos.aiConfig.getPolicy().timeoutMs, 10_000);
      repos.aiConfig.updatePolicy({ timeoutMs: 1000 });
      assert.equal(repos.aiConfig.getPolicy().timeoutMs, 1000);

      const env = loadServerEnv({
        NODE_ENV: 'test',
        DATABASE_PATH: ':memory:',
        AI_API_KEY: 'sk-mock-key',
        AI_MODEL: 'mock-model'
      });

      const ai = new AiService(env, repos, {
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

describe('《谁是卧底》多主题与任意类型出词', () => {
  it('parseUndercoverThemes 应正确拆分多种分隔符、去重并识别任意类型关键字', () => {
    assert.deepEqual(parseUndercoverThemes(''), []);
    assert.deepEqual(parseUndercoverThemes('  任意类型  '), []);
    assert.deepEqual(parseUndercoverThemes('不限'), []);
    assert.deepEqual(parseUndercoverThemes('随机主题'), []);
    assert.deepEqual(parseUndercoverThemes('日常美食、休闲饮品, 二次元动漫/职场校园 美食 美食'), [
      '日常美食',
      '休闲饮品',
      '二次元动漫',
      '职场校园',
      '美食'
    ]);
  });

  it('WordPairRepo 应支持多主题联合筛选与任意类型全库抽取', () => {
    const db = new AppDatabase(':memory:');
    try {
      seedUndercoverWords(db);
      const repo = new WordPairRepo(db);
      const excludeKeys = new Set<string>();
      const pickedThemes = new Set<string>();

      for (let i = 0; i < 10; i += 1) {
        const picked = repo.pickWordPair({
          theme: '休闲饮品、二次元动漫',
          excludeKeys
        });
        assert.ok(picked);
        assert.ok(
          picked.theme === '休闲饮品' || picked.theme === '二次元动漫',
          `意外命中非指定主题: ${picked.theme}`
        );
        pickedThemes.add(picked.theme);
        excludeKeys.add(picked.groupKey);
      }
      assert.equal(pickedThemes.size, 2, '多主题连续抽取应均衡覆盖所选主题');

      const anyPicked = repo.pickWordPair({ theme: '任意类型' });
      assert.ok(anyPicked);
    } finally {
      db.close();
    }
  });

  it('AiService 多主题出词应从备选列表中选定单主题入库且不污染其他主题检索', async () => {
    const db = new AppDatabase(':memory:');
    const userPrompts: string[] = [];

    try {
      const env = loadServerEnv({
        NODE_ENV: 'test',
        DATABASE_PATH: ':memory:',
        AI_API_KEY: 'sk-mock-key',
        AI_MODEL: 'mock-model'
      });

      const ai = new AiService(env, createTestRepos(db), {
        random: () => 0.9,
        fetcher: async (_input, init) => {
          const body = JSON.parse(String(init?.body ?? '{}')) as {
            messages?: Array<{ role: string; content: string }>;
          };
          const userMsg = body.messages?.find((m) => m.role === 'user')?.content ?? '';
          userPrompts.push(userMsg);

          return new Response(
            JSON.stringify({
              choices: [
                {
                  message: {
                    content: JSON.stringify({
                      civilianWord: '火影忍者',
                      undercoverWord: '海贼王',
                      category: '热血动漫'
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
        roomId: 'multi-theme-room',
        theme: '日常美食、二次元动漫',
        excludeWords: [],
        excludeKeys: new Set()
      });

      assert.equal(words.wordOrigin, 'ai');
      assert.match(userPrompts[0] ?? '', /从房主指定的多主题「日常美食、二次元动漫」中随机抽取/);

      const saved = db.db
        .prepare('SELECT theme FROM word_pairs WHERE civilian_word = ?')
        .get('火影忍者') as { theme: string } | undefined;
      assert.ok(saved);
      assert.ok(saved.theme === '日常美食' || saved.theme === '二次元动漫');
      assert.equal(saved.theme.includes('、'), false);

      await ai.resolveUndercoverWordPair({
        roomId: 'any-theme-room',
        theme: '',
        excludeWords: ['火影忍者'],
        excludeKeys: new Set()
      });
      assert.match(userPrompts[1] ?? '', /任意类型（成年人饭局\/酒局热门/);
    } finally {
      db.close();
    }
  });
});

describe('《行动代号》与词库策略', () => {
  it('AiService 应支持《行动代号》AI 词板生成、降级与线索检验', async () => {
    const db = new AppDatabase(':memory:');
    seedCodenamesWords(db);

    try {
      const mockWords = Array.from({ length: 26 }, (_, idx) => `星际词汇${idx + 1}`);
      let callCount = 0;

      const env = loadServerEnv({
        NODE_ENV: 'test',
        DATABASE_PATH: ':memory:',
        AI_API_KEY: 'sk-mock-key',
        AI_MODEL: 'mock-model'
      });

      const ai = new AiService(env, createTestRepos(db), {
        fetcher: async () => {
          callCount += 1;
          if (callCount === 1) {
            return new Response(
              JSON.stringify({
                choices: [
                  {
                    message: {
                      content: JSON.stringify({
                        words: mockWords,
                        themeLabel: '科幻太空'
                      })
                    }
                  }
                ]
              }),
              { status: 200, headers: { 'content-type': 'application/json' } }
            );
          }
          if (callCount === 2) {
            return new Response(
              JSON.stringify({
                choices: [
                  {
                    message: {
                      content: JSON.stringify({
                        valid: false,
                        reason: '线索词与牌面存在谐音违规'
                      })
                    }
                  }
                ]
              }),
              { status: 200, headers: { 'content-type': 'application/json' } }
            );
          }
          return new Response(
            JSON.stringify({
              choices: [
                {
                  message: {
                    content: JSON.stringify({
                      valid: true
                    })
                  }
                }
              ]
            }),
            { status: 200, headers: { 'content-type': 'application/json' } }
          );
        }
      });

      const board = await ai.resolveCodenamesBoard({
        roomId: 'cn-room-1',
        themeRaw: '科幻太空'
      });
      assert.equal(board.origin, 'ai');
      assert.equal(board.words.length, 25);
      assert.equal(new Set(board.words).size, 25);

      const cards = board.words.map((word) => ({ word, revealed: false }));
      const rejected = await ai.checkCodenamesClue({
        roomId: 'cn-room-1',
        clueWord: '宇宙飞船',
        boardWords: cards
      });
      assert.equal(rejected.valid, false);
      assert.match(rejected.reason ?? '', /谐音/);

      const accepted = await ai.checkCodenamesClue({
        roomId: 'cn-room-1',
        clueWord: '银河',
        boardWords: cards
      });
      assert.equal(accepted.valid, true);

      // 无 Key 时安全降级本地词库与本地线索检验
      const offlineEnv = loadServerEnv({
        NODE_ENV: 'test',
        DATABASE_PATH: ':memory:',
        AI_API_KEY: ''
      });
      const offlineAi = new AiService(offlineEnv, createTestRepos(db));
      const fallbackBoard = await offlineAi.resolveCodenamesBoard({
        roomId: 'cn-room-2',
        themeRaw: '美食餐饮'
      });
      assert.equal(fallbackBoard.origin, 'ai-fallback');
      assert.equal(fallbackBoard.words.length, 25);
      assert.equal(new Set(fallbackBoard.words).size, 25);

      const degradedCheck = await offlineAi.checkCodenamesClue({
        roomId: 'cn-room-2',
        clueWord: '探索',
        boardWords: fallbackBoard.words.map((w) => ({ word: w, revealed: false }))
      });
      assert.equal(degradedCheck.valid, true);
      assert.equal(degradedCheck.degraded, true);
    } finally {
      db.close();
    }
  });

  it('WordPairRepo 应支持多词组随机配对、整组防重与已用单词避让', () => {
    const db = new AppDatabase(':memory:');
    try {
      const repo = new WordPairRepo(db);
      assert.equal(
        repo.saveAiWordPair({
          words: ['乒乓球', '羽毛球', '网球'],
          category: '球拍运动',
          theme: '体育',
          initialUsedCount: 0
        }),
        true
      );
      // 乱序同组词应被去重拒绝
      assert.equal(
        repo.saveAiWordPair({
          words: ['网球', '乒乓球', '羽毛球'],
          category: '球拍运动',
          theme: '体育',
          initialUsedCount: 0
        }),
        false
      );
      assert.equal(
        repo.saveAiWordPair({
          words: ['乒乓球', '台球', '斯诺克'],
          category: '球类运动',
          theme: '体育',
          initialUsedCount: 0
        }),
        true
      );

      const first = repo.pickWordPair({ theme: '体育' });
      assert.ok(first);
      assert.equal(first.words.length, 3);
      assert.notEqual(first.civilianWord, first.undercoverWord);
      assert.ok(first.words.includes(first.civilianWord));
      assert.ok(first.words.includes(first.undercoverWord));

      // 整组防重 + 单词避让：第一组被 excludeKeys 排除，第二组虽含“乒乓球”但会避开它
      const second = repo.pickWordPair({
        theme: '体育',
        excludeKeys: new Set([makeGroupKey(['乒乓球', '羽毛球', '网球'])]),
        excludeWords: ['乒乓球']
      });
      assert.ok(second);
      assert.equal(second.groupKey, makeGroupKey(['乒乓球', '台球', '斯诺克']));
      assert.ok(second.civilianWord !== '乒乓球' && second.undercoverWord !== '乒乓球');
      assert.deepEqual(
        new Set([second.civilianWord, second.undercoverWord]),
        new Set(['台球', '斯诺克'])
      );
    } finally {
      db.close();
    }
  });

  it('AiService 应支持生成与沉淀多词组格式并随机抽取两词开局', async () => {
    const db = new AppDatabase(':memory:');
    try {
      const env = loadServerEnv({
        NODE_ENV: 'test',
        DATABASE_PATH: ':memory:',
        AI_API_KEY: 'sk-mock-key',
        AI_MODEL: 'mock-model'
      });

      const ai = new AiService(env, createTestRepos(db), {
        fetcher: async () =>
          new Response(
            JSON.stringify({
              choices: [
                {
                  message: {
                    content: JSON.stringify({
                      words: ['乒乓球', '羽毛球', '网球'],
                      category: '球拍运动'
                    })
                  }
                }
              ]
            }),
            { status: 200, headers: { 'content-type': 'application/json' } }
          )
      });

      const pool = ['乒乓球', '羽毛球', '网球'];
      const res = await ai.resolveUndercoverWordPair({
        roomId: 'multi-group-room',
        theme: '体育',
        excludeWords: [],
        excludeKeys: new Set()
      });
      assert.equal(res.wordOrigin, 'ai');
      assert.equal(res.groupKey, makeGroupKey(pool));
      assert.ok(pool.includes(res.civilianWord));
      assert.ok(pool.includes(res.undercoverWord));
      assert.notEqual(res.civilianWord, res.undercoverWord);

      const samples = new WordPairRepo(db).listRecentSamples(5);
      assert.equal(samples[0], '乒乓球/羽毛球/网球');
    } finally {
      db.close();
    }
  });

  it('AiService 应支持《卧底画画》AI 出词与无 Key 本地降级', async () => {
    const db = new AppDatabase(':memory:');
    seedFakeArtistWords(db);

    try {
      const env = loadServerEnv({
        NODE_ENV: 'test',
        DATABASE_PATH: ':memory:',
        AI_API_KEY: 'sk-test-key',
        AI_MODEL: 'gpt-test'
      });

      const ai = new AiService(env, createTestRepos(db), {
        fetcher: async () =>
          new Response(
            JSON.stringify({
              choices: [
                {
                  message: {
                    content: JSON.stringify({ word: '潜水艇', category: '交通工具' })
                  }
                }
              ]
            }),
            { status: 200, headers: { 'content-type': 'application/json' } }
          )
      });

      const aiRes = await ai.resolveFakeArtistWord({
        roomId: 'room-fa-1',
        categoryRaw: '交通工具'
      });
      assert.equal(aiRes.word, '潜水艇');
      assert.equal(aiRes.category, '交通工具');
      assert.equal(aiRes.wordOrigin, 'ai');

      const offlineEnv = loadServerEnv({
        NODE_ENV: 'test',
        DATABASE_PATH: ':memory:',
        AI_API_KEY: ''
      });
      const offlineAi = new AiService(offlineEnv, createTestRepos(db));
      const fallbackRes = await offlineAi.resolveFakeArtistWord({
        roomId: 'room-fa-2',
        categoryRaw: '动物'
      });
      assert.ok(fallbackRes.word.length > 0);
      assert.equal(fallbackRes.category, '动物');
      assert.equal(fallbackRes.wordOrigin, 'ai-fallback');
    } finally {
      db.close();
    }
  });
});

describe('AI 多渠道/多模型、推理参数、排序与实时热更新', () => {
  it('ENV 模型只读不可修改或删除但可禁用与排序，自定义模型支持推理参数合并且拦截保留字段', async () => {
    const db = new AppDatabase(':memory:');
    seedFakeArtistWords(db);

    try {
      const repos = createTestRepos(db);
      const env = loadServerEnv({
        NODE_ENV: 'test',
        DATABASE_PATH: ':memory:',
        AI_BASE_URL: 'https://primary.example/v1',
        AI_API_KEY: 'sk-primary-secret',
        AI_MODEL: 'primary-model',
        AI_DISABLE_THINKING: 'true'
      });

      // ENV 渠道与模型不可改连接字段、不可删
      assert.throws(() => repos.aiConfig.updateChannel(ENV_CHANNEL_ID, { name: '改名' }));
      assert.throws(() => repos.aiConfig.deleteChannel(ENV_CHANNEL_ID));
      assert.throws(() => repos.aiConfig.updateModel(ENV_MODEL_ID, { model: 'hacked' }));
      assert.throws(() => repos.aiConfig.deleteModel(ENV_MODEL_ID));

      const ch = repos.aiConfig.createChannel({
        name: 'Agnes 渠道',
        baseUrl: 'https://agnes.example/v1/',
        apiKey: 'sk-agnes-secret'
      });
      assert.equal(ch.baseUrl, 'https://agnes.example/v1');

      // 保留字段 model/messages/stream 拦截
      assert.throws(() =>
        repos.aiConfig.createModel({
          channelId: ch.id,
          model: 'agnes-pro',
          extraParams: JSON.stringify({ model: 'evil' })
        })
      );

      const agnesModel = repos.aiConfig.createModel({
        channelId: ch.id,
        model: 'agnes-pro',
        label: 'Agnes 极速版',
        extraParams: JSON.stringify({ chat_template_kwargs: { enable_thinking: false } })
      });

      const calls: Array<{
        url: string;
        auth: string | null;
        body: Record<string, unknown>;
      }> = [];

      const ai = new AiService(env, repos, {
        fetcher: async (input, init) => {
          const url = String(input);
          const headers = new Headers(init?.headers);
          const body = JSON.parse(String(init?.body ?? '{}')) as Record<string, unknown>;
          calls.push({ url, auth: headers.get('authorization'), body });

          if (url.startsWith('https://primary.example')) {
            return new Response('upstream error', { status: 503 });
          }

          return new Response(
            JSON.stringify({
              choices: [
                {
                  message: {
                    content: JSON.stringify({ word: '热气球', category: '交通工具' })
                  }
                }
              ]
            }),
            { status: 200, headers: { 'content-type': 'application/json' } }
          );
        }
      });

      // 默认 priority: env-default-model (0) -> agnesModel (10)，主失败后切 agnes 并透传推理参数
      const res = await ai.resolveFakeArtistWord({
        roomId: 'room-failover-1',
        categoryRaw: '交通工具'
      });
      assert.equal(res.word, '热气球');
      assert.equal(res.wordOrigin, 'ai');
      assert.equal(calls.length, 2);

      assert.equal(calls[0]?.url, 'https://primary.example/v1/chat/completions');
      assert.equal(calls[0]?.auth, 'Bearer sk-primary-secret');
      assert.equal(calls[0]?.body.model, 'primary-model');
      assert.deepEqual(calls[0]?.body.thinking, { type: 'disabled' });

      assert.equal(calls[1]?.url, 'https://agnes.example/v1/chat/completions');
      assert.equal(calls[1]?.auth, 'Bearer sk-agnes-secret');
      assert.equal(calls[1]?.body.model, 'agnes-pro');
      assert.deepEqual(calls[1]?.body.chat_template_kwargs, { enable_thinking: false });

      const status = ai.getStatus();
      assert.equal(status.activeModelId, ENV_MODEL_ID);
      assert.equal(status.failoverActive, false);
      const envEp = status.endpoints.find((e) => e.id === ENV_MODEL_ID);
      const agnesEp = status.endpoints.find((e) => e.id === agnesModel.id);
      assert.equal(envEp?.health, 'degraded');
      assert.equal(envEp?.consecutiveFailures, 1);
      assert.equal(agnesEp?.health, 'healthy');

      // 禁用 ENV 模型并热更新，下一次请求直接走自定义模型，不再触碰 primary
      repos.aiConfig.updateModel(ENV_MODEL_ID, { enabled: false });
      ai.reloadConfig();
      const afterDisableStatus = ai.getStatus();
      assert.equal(afterDisableStatus.activeModelId, agnesModel.id);
      assert.equal(
        afterDisableStatus.endpoints.find((e) => e.id === ENV_MODEL_ID)?.health,
        'disabled'
      );

      await ai.resolveFakeArtistWord({
        roomId: 'room-failover-2',
        categoryRaw: '交通工具'
      });
      assert.equal(calls.length, 3);
      assert.equal(calls[2]?.url, 'https://agnes.example/v1/chat/completions');
    } finally {
      db.close();
    }
  });

  it('节点连续失败达到阈值后进入冷却期，到期后自动探活并支持回切', async () => {
    const db = new AppDatabase(':memory:');
    seedFakeArtistWords(db);

    try {
      let fakeNow = 1_000_000;
      let primaryShouldFail = true;
      let primaryCalls = 0;
      let backupCalls = 0;

      const repos = createTestRepos(db);
      repos.aiConfig.updatePolicy({
        failoverThreshold: 2,
        failoverCooldownMs: 60_000
      });
      const backupCh = repos.aiConfig.createChannel({
        name: '备用渠道',
        baseUrl: 'https://backup.example/v1',
        apiKey: 'sk-backup-secret'
      });
      const backupModel = repos.aiConfig.createModel({
        channelId: backupCh.id,
        model: 'backup-model'
      });

      const env = loadServerEnv({
        NODE_ENV: 'test',
        DATABASE_PATH: ':memory:',
        AI_BASE_URL: 'https://primary.example/v1',
        AI_API_KEY: 'sk-primary-secret',
        AI_MODEL: 'primary-model'
      });

      const ai = new AiService(env, repos, {
        now: () => fakeNow,
        fetcher: async (input) => {
          const url = String(input);
          if (url.startsWith('https://primary.example')) {
            primaryCalls += 1;
            if (primaryShouldFail) {
              return new Response('bad gateway', { status: 502 });
            }
            return new Response(
              JSON.stringify({
                choices: [
                  {
                    message: {
                      content: JSON.stringify({ word: '望远镜', category: '日常物品' })
                    }
                  }
                ]
              }),
              { status: 200, headers: { 'content-type': 'application/json' } }
            );
          }

          backupCalls += 1;
          return new Response(
            JSON.stringify({
              choices: [
                {
                  message: {
                    content: JSON.stringify({ word: '咖啡机', category: '日常物品' })
                  }
                }
              ]
            }),
            { status: 200, headers: { 'content-type': 'application/json' } }
          );
        }
      });

      const getEnvEp = () => ai.getStatus().endpoints.find((e) => e.id === ENV_MODEL_ID)!;

      // 第 1 次：主失败（1 次）-> 切备成功，主状态 degraded
      await ai.resolveFakeArtistWord({ roomId: 'r-cb-1', categoryRaw: '日常物品' });
      assert.equal(primaryCalls, 1);
      assert.equal(backupCalls, 1);
      assert.equal(getEnvEp().health, 'degraded');

      // 第 2 次：主再失败（达到阈值 2）-> 切备成功，主进入 cooldown
      fakeNow += 1000;
      await ai.resolveFakeArtistWord({ roomId: 'r-cb-2', categoryRaw: '日常物品' });
      assert.equal(primaryCalls, 2);
      assert.equal(backupCalls, 2);

      const cooldownStatus = ai.getStatus();
      assert.equal(cooldownStatus.activeModelId, backupModel.id);
      assert.equal(cooldownStatus.failoverActive, true);
      assert.equal(cooldownStatus.model, 'backup-model');
      assert.equal(getEnvEp().health, 'cooldown');
      assert.equal(getEnvEp().cooldownRemainingMs, 60_000);

      // 冷却期内请求应直连备节点，不触发主节点调用
      fakeNow += 30_000;
      await ai.resolveFakeArtistWord({ roomId: 'r-cb-3', categoryRaw: '日常物品' });
      assert.equal(primaryCalls, 2);
      assert.equal(backupCalls, 3);
      assert.equal(getEnvEp().cooldownRemainingMs, 30_000);

      // 冷却期满后若主节点仍失败，应探活一次后重新冷却并切备
      fakeNow += 30_001;
      await ai.resolveFakeArtistWord({ roomId: 'r-cb-4', categoryRaw: '日常物品' });
      assert.equal(primaryCalls, 3);
      assert.equal(backupCalls, 4);
      assert.equal(getEnvEp().health, 'cooldown');
      assert.equal(getEnvEp().cooldownRemainingMs, 60_000);

      // 主节点恢复后再次到期探活，应成功回切主节点
      primaryShouldFail = false;
      fakeNow += 60_001;
      const recovered = await ai.resolveFakeArtistWord({
        roomId: 'r-cb-5',
        categoryRaw: '日常物品'
      });
      assert.equal(recovered.word, '望远镜');
      assert.equal(primaryCalls, 4);
      assert.equal(backupCalls, 4);

      const recoveredStatus = ai.getStatus();
      assert.equal(recoveredStatus.activeModelId, ENV_MODEL_ID);
      assert.equal(recoveredStatus.failoverActive, false);
      assert.equal(recoveredStatus.model, 'primary-model');
      assert.equal(getEnvEp().health, 'healthy');
      assert.equal(getEnvEp().consecutiveFailures, 0);
    } finally {
      db.close();
    }
  });

  it('自动排序（稳健优先）应优先选择成功率高且延迟稳定的模型', async () => {
    const db = new AppDatabase(':memory:');
    seedFakeArtistWords(db);

    try {
      let fakeNow = 2_000_000;
      const repos = createTestRepos(db);
      repos.aiConfig.updatePolicy({ sortMode: 'auto', failoverThreshold: 5 });

      const ch = repos.aiConfig.createChannel({
        name: '稳健渠道',
        baseUrl: 'https://steady.example/v1',
        apiKey: 'sk-steady'
      });
      const steadyModel = repos.aiConfig.createModel({
        channelId: ch.id,
        model: 'steady-model'
      });

      const env = loadServerEnv({
        NODE_ENV: 'test',
        DATABASE_PATH: ':memory:',
        AI_BASE_URL: 'https://flaky.example/v1',
        AI_API_KEY: 'sk-flaky',
        AI_MODEL: 'flaky-model'
      });

      const calledUrls: string[] = [];
      const ai = new AiService(env, repos, {
        now: () => fakeNow,
        fetcher: async (input) => {
          const url = String(input);
          calledUrls.push(url);
          if (url.startsWith('https://flaky.example')) {
            fakeNow += 3000;
            return new Response('flaky error', { status: 500 });
          }
          fakeNow += 300;
          return new Response(
            JSON.stringify({
              choices: [
                {
                  message: {
                    content: JSON.stringify({ word: '指南针', category: '日常物品' })
                  }
                }
              ]
            }),
            { status: 200, headers: { 'content-type': 'application/json' } }
          );
        }
      });

      // 第 1 次：flaky 失败后切 steady 成功，steady 分数立刻领先
      await ai.resolveFakeArtistWord({ roomId: 'r-auto-1', categoryRaw: '日常物品' });
      assert.equal(ai.getStatus().activeModelId, steadyModel.id);

      // 第 2 次：在 auto 模式下即使 flaky 未冷却，也直接首选 steady
      calledUrls.length = 0;
      await ai.resolveFakeArtistWord({ roomId: 'r-auto-2', categoryRaw: '日常物品' });
      assert.deepEqual(calledUrls, ['https://steady.example/v1/chat/completions']);
    } finally {
      db.close();
    }
  });

  it('AI 管理接口应支持多渠道/多模型 CRUD、排序、测试连通实时生效且绝不泄露明文 API Key', async () => {
    const envKey = 'sk-super-secret-env-999';
    const customKey = 'sk-super-secret-custom-888';

    const app = await createApp({
      envOverrides: {
        NODE_ENV: 'test',
        HOST: '127.0.0.1',
        PORT: '0',
        DATABASE_PATH: ':memory:',
        ADMIN_USERNAME: 'admin',
        ADMIN_PASSWORD: 'test-admin-password',
        AI_BASE_URL: 'https://primary.example/v1',
        AI_API_KEY: envKey,
        AI_MODEL: 'primary-gpt'
      },
      aiFetcher: async (input, init) => {
        const url = String(input);
        if (url.endsWith('/models')) {
          return new Response(
            JSON.stringify({ data: [{ id: 'custom-fast' }, { id: 'custom-pro' }] }),
            { status: 200, headers: { 'content-type': 'application/json' } }
          );
        }
        const reqBody = JSON.parse(String(init?.body ?? '{}')) as Record<string, unknown>;
        return new Response(
          JSON.stringify({
            choices: [{ message: { content: `OK:${String(reqBody.model)}` } }]
          }),
          { status: 200, headers: { 'content-type': 'application/json' } }
        );
      }
    });

    try {
      await app.start();

      // 未登录应被拦截
      const unauthRes = await fetch(`${app.baseUrl}/api/admin/ai/config`);
      assert.equal(unauthRes.status, 401);

      const loginRes = await fetch(`${app.baseUrl}/api/auth/login`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ username: 'admin', password: 'test-admin-password' })
      });
      assert.equal(loginRes.status, 200);
      const cookie = loginRes.headers.get('set-cookie')?.split(';')[0] ?? '';

      // 1. 新建自定义渠道
      const createChRes = await fetch(`${app.baseUrl}/api/admin/ai/channels`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', cookie },
        body: JSON.stringify({
          name: 'OpenRouter',
          baseUrl: 'https://openrouter.example/v1',
          apiKey: customKey
        })
      });
      assert.equal(createChRes.status, 201);
      const createChRaw = await createChRes.text();
      assert.equal(createChRaw.includes(envKey), false);
      assert.equal(createChRaw.includes(customKey), false);
      const { channelId } = JSON.parse(createChRaw) as { channelId: string };

      // 2. 拉取渠道模型列表
      const discoverRes = await fetch(
        `${app.baseUrl}/api/admin/ai/channels/${channelId}/discover-models`,
        {
          method: 'POST',
          headers: { 'content-type': 'application/json', cookie },
          body: JSON.stringify({})
        }
      );
      assert.equal(discoverRes.status, 200);
      const discoverBody = (await discoverRes.json()) as { models: string[] };
      assert.deepEqual(discoverBody.models, ['custom-fast', 'custom-pro']);

      // 3. 新建自定义模型（附带推理参数）
      const createMdlRes = await fetch(`${app.baseUrl}/api/admin/ai/models`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', cookie },
        body: JSON.stringify({
          channelId,
          model: 'custom-fast',
          label: '高速模型',
          extraParams: JSON.stringify({ chat_template_kwargs: { enable_thinking: false } })
        })
      });
      assert.equal(createMdlRes.status, 201);
      const { modelId } = (await createMdlRes.json()) as { modelId: string };

      // 4. 手动将自定义模型排到 ENV 之前，实时生效
      const reorderRes = await fetch(`${app.baseUrl}/api/admin/ai/models/reorder`, {
        method: 'PUT',
        headers: { 'content-type': 'application/json', cookie },
        body: JSON.stringify({ orderedIds: [modelId, ENV_MODEL_ID] })
      });
      assert.equal(reorderRes.status, 200);
      assert.equal(app.aiService.getStatus().activeModelId, modelId);

      // 5. 测试连通
      const testRes = await fetch(`${app.baseUrl}/api/admin/ai/models/${modelId}/test`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', cookie },
        body: JSON.stringify({})
      });
      assert.equal(testRes.status, 200);
      const testBody = (await testRes.json()) as {
        result: { ok: boolean; replyPreview: string };
      };
      assert.equal(testBody.result.ok, true);
      assert.equal(testBody.result.replyPreview, 'OK:custom-fast');

      // 6. 校验 /api/admin/stats 脱敏与多模型摘要
      const statsRes = await fetch(`${app.baseUrl}/api/admin/stats`, {
        headers: { cookie }
      });
      assert.equal(statsRes.status, 200);
      const statsRaw = await statsRes.text();
      assert.equal(statsRaw.includes(envKey), false);
      assert.equal(statsRaw.includes(customKey), false);
      const statsBody = JSON.parse(statsRaw) as {
        ai: {
          configured: boolean;
          activeModelId: string;
          enabledCount: number;
          endpoints: Array<{ id: string }>;
        };
      };
      assert.equal(statsBody.ai.configured, true);
      assert.equal(statsBody.ai.activeModelId, modelId);
      assert.equal(statsBody.ai.enabledCount, 2);
      assert.equal(statsBody.ai.endpoints.length, 2);
    } finally {
      await app.close();
    }
  });
});

describe('AI 出题校验、冷却与词条消耗', () => {
  function setup(
    t: import('node:test').TestContext,
    options: { backup?: boolean; threshold?: number } = {}
  ) {
    const db = new AppDatabase(':memory:');
    t.after(() => db.close());
    const repos = createTestRepos(db);
    repos.aiConfig.updatePolicy({
      sortMode: 'manual',
      failoverThreshold: options.threshold ?? 5,
      failoverCooldownMs: 10_000
    });
    if (options.backup) {
      const channel = repos.aiConfig.createChannel({
        name: '备用',
        baseUrl: 'https://backup.example/v1',
        apiKey: 'mock'
      });
      repos.aiConfig.createModel({ channelId: channel.id, model: 'backup' });
    }
    const env = loadServerEnv({
      NODE_ENV: 'test',
      HOST: '127.0.0.1',
      PORT: '0',
      DATABASE_PATH: ':memory:',
      AI_BASE_URL: 'https://primary.example/v1',
      AI_API_KEY: 'mock',
      AI_MODEL: 'primary'
    });
    const calls: string[] = [];
    const replies: unknown[] = [];
    let now = 1_000_000;
    const ai = new AiService(env, repos, {
      now: () => now,
      random: () => 0.9,
      fetcher: async (_input, init) => {
        const { model } = JSON.parse(String(init?.body)) as { model: string };
        calls.push(model);
        const reply = replies.shift();
        if (reply instanceof Response) return reply;
        const content = typeof reply === 'string' ? reply : JSON.stringify(reply);
        return Response.json({ choices: [{ message: { content } }] });
      }
    });
    const count = (sql: string, ...args: string[]) =>
      (db.db.prepare(sql).get(...args) as { n: number }).n;
    return {
      db,
      repos,
      ai,
      calls,
      replies,
      count,
      advance: (ms: number) => {
        now += ms;
      }
    };
  }

  it('竞猜校验选项和场景，失败按档位降级，结构化题不写入开放题库', async (t) => {
    const { ai, replies, count, calls } = setup(t, { threshold: 20 });
    const params = {
      choice: 'truth',
      truthMode: 'guess',
      relation: 'friends',
      intensity: 'spicy',
      scene: 'online',
      roomId: 'guess',
      excludeContents: new Set<string>()
    } as const;
    const content = '你最可能把私房钱藏在哪里？';
    const options = ['银行卡', '现金', '电子钱包', '从不藏钱'];
    replies.push({ content, options });
    const good = await ai.resolveTruthOrDarePrompt(params);
    assert.equal(good.origin, 'ai');
    assert.deepEqual(good.options, options);
    const invalid = [
      {},
      { options: ['钱', ' 钱 '] },
      { options: ['一个'] },
      { options: [...options, '五'] },
      { options: ['', '好'] },
      { options, scene: 'offline' },
      { options, intensity: 'mild' }
    ];
    let currentText: string | undefined;
    for (const [i, bad] of invalid.entries()) {
      replies.push({ content, ...bad });
      const fallback = await ai.resolveTruthOrDarePrompt({
        ...params,
        currentText,
        roomId: `bad-${i}`
      });
      assert.notEqual(fallback.text, currentText);
      currentText = fallback.text;
      assert.equal(fallback.origin, 'ai-fallback');
      assert.equal(fallback.intensity, 'spicy');
      assert.ok(fallback.options && fallback.options.length >= 2 && fallback.options.length <= 4);
      assert.equal(new Set(fallback.options).size, fallback.options.length);
      if (i < 4) assert.ok(!params.excludeContents.has(fallback.text));
      params.excludeContents.add(fallback.text);
    }
    assert.equal(calls.length, invalid.length + 1);
    assert.equal(count('SELECT COUNT(*) n FROM truth_or_dare_prompts'), 0);
    replies.push({ content: '请用方言说一句情话' });
    const dare = await ai.resolveTruthOrDarePrompt({ ...params, choice: 'dare' });
    assert.equal(dare.origin, 'ai');
    assert.equal(dare.options, undefined);
  });

  it('无效 JSON、缺字段和重复相近词均在单模型内判失败，备用结果只计一次', async (t) => {
    const { ai, calls, replies, count } = setup(t, { backup: true });
    const good = { word: '狐狸', fakeWord: '小狗', category: '动物' };
    const params = {
      roomId: 'similar',
      mode: 'similar-word' as const,
      categoryRaw: '动物',
      excludeWords: new Set(['猫咪'])
    };
    for (const invalid of [
      '无效 JSON',
      { word: '小马', category: '动物' },
      { ...good, word: '猫咪' },
      { ...good, fakeWord: '猫咪' }
    ]) {
      replies.push(invalid, good);
      const seed = await ai.resolveFakeArtistWord(params);
      assert.equal(seed.wordOrigin, 'ai');
      assert.equal(seed.word, good.word);
      assert.equal(seed.fakeWord, good.fakeWord);
    }
    assert.deepEqual(calls, Array(4).fill(['primary', 'backup']).flat());
    const primary = ai.getStatus().endpoints.find((e) => e.id === ENV_MODEL_ID)!;
    assert.equal(primary.consecutiveFailures, 4);
    assert.equal(primary.lastSuccessAt, null);
    assert.equal(count('SELECT COUNT(*) n FROM fake_artist_words'), 1);
    assert.equal(count('SELECT used_count n FROM fake_artist_words WHERE word = ?', good.word), 4);
    replies.push({ word: '雨伞', category: '物品' });
    await ai.resolveFakeArtistWord({ roomId: 'classic', categoryRaw: '物品' });
    assert.equal(count('SELECT used_count n FROM fake_artist_words WHERE word = ?', '雨伞'), 1);
  });

  it('全池冷却期间直接降级且不消耗生成和扩库额度，到期后恢复调用', async (t) => {
    const { ai, calls, replies, advance } = setup(t, { threshold: 1 });
    const params = { roomId: 'cooling', categoryRaw: '物品' };
    replies.push(new Response(null, { status: 503 }));
    await ai.resolveFakeArtistWord({ ...params, roomId: 'trigger' });
    const status = ai.getStatus();
    assert.equal(status.configured, true);
    assert.equal(status.activeModelId, null);
    assert.equal(status.endpoints[0]?.activeRank, null);
    for (let i = 0; i < 6; i++) {
      assert.equal((await ai.resolveFakeArtistWord(params)).wordOrigin, 'ai-fallback');
      await assert.rejects(ai.expandWordBank({ bank: 'fakeArtistWords', count: 5 }), {
        code: 'AI_UPSTREAM_ERROR'
      });
    }
    assert.deepEqual(calls, ['primary']);
    advance(10_000);
    const word = { word: '雨伞', category: '物品' };
    for (let i = 0; i < 6; i++) {
      replies.push(word);
      assert.equal((await ai.resolveFakeArtistWord(params)).wordOrigin, 'ai');
    }
    assert.equal((await ai.resolveFakeArtistWord(params)).wordOrigin, 'ai-fallback');
    replies.push({ words: [word] });
    const expansion = await ai.expandWordBank({ bank: 'fakeArtistWords', count: 5 });
    assert.equal(expansion.duplicateCount, 1);
    assert.equal(calls.length, 8);
  });

  it('跨模型重试最多等待 120 秒，单节点沿用其策略并以剩余时间为限', async (t) => {
    const { ai, repos, calls, replies, advance } = setup(t, { backup: true });
    const fallback = ai.getStatus().endpoints.find((ep) => ep.model === 'backup')!;
    repos.aiConfig.createModel({ channelId: fallback.channelId, model: 'third' });
    repos.aiConfig.updatePolicy({ timeoutMs: 90_000 });
    ai.reloadConfig();
    const timeouts: number[] = [];
    t.mock.method(AbortSignal, 'timeout', (ms: number) => {
      timeouts.push(ms);
      advance(ms);
      return new AbortController().signal;
    });
    replies.push(new Response(null, { status: 503 }), new Response(null, { status: 503 }));
    const result = await ai.resolveFakeArtistWord({ roomId: 'deadline', categoryRaw: '物品' });
    assert.equal(result.wordOrigin, 'ai-fallback');
    assert.deepEqual(calls, ['primary', 'backup']);
    assert.deepEqual(timeouts, [90_000, 30_000]);
  });

  it('已冷却的主模型不会在备用模型出错后被再次调用', async (t) => {
    const { ai, calls, replies } = setup(t, { backup: true, threshold: 1 });
    replies.push(
      new Response(null, { status: 503 }),
      { word: '雨伞', category: '物品' },
      '无效 JSON'
    );
    const params = { roomId: 'cooldown', categoryRaw: '物品' };
    assert.equal((await ai.resolveFakeArtistWord(params)).wordOrigin, 'ai');
    assert.equal((await ai.resolveFakeArtistWord(params)).wordOrigin, 'ai-fallback');
    assert.deepEqual(calls, ['primary', 'backup', 'backup']);
    assert.equal(ai.getStatus().activeModelId, null);
  });

  it('真心话大冒险拒绝越档、线下动作与重复题，仅消费校验通过的题目', async (t) => {
    const { ai, calls, replies, count } = setup(t, { backup: true });
    const repeated = '说出你最近收到过的最有趣的一条消息';
    const params = {
      roomId: 'online',
      choice: 'dare' as const,
      relation: 'friends' as const,
      intensity: 'mild' as const,
      scene: 'online' as const,
      excludeContents: new Set([repeated])
    };
    const invalids = [
      { content: '唱一首最拿手的情歌', intensity: 'intimate' },
      { content: '和右手边的朋友喝一杯交杯酒' },
      { content: repeated }
    ];
    for (const [i, bad] of invalids.entries()) {
      const content = `连麦模仿一位老友的口头禅 ${i + 1} 次`;
      replies.push(bad, { content, intensity: 'mild' });
      const result = await ai.resolveTruthOrDarePrompt(params);
      assert.equal(result.text, content);
      assert.equal(result.intensity, 'mild');
      assert.equal(result.origin, 'ai');
    }
    assert.equal(calls.length, 6);
    assert.equal(count('SELECT COUNT(*) n FROM truth_or_dare_prompts'), 3);
    assert.equal(count('SELECT SUM(used_count) n FROM truth_or_dare_prompts'), 3);
  });

  it('真心话命中旧档同文或线上不可用时，只计入实际回退的同档语音题', async (t) => {
    const { ai, calls, replies, repos, count } = setup(t, { backup: true });
    const choice = 'dare';
    const relation = 'friends';
    const old = '用最夸张的语气念一段告白台词';
    const local = '用方言讲一个小时候的趣事';
    for (const [content, intensity] of [
      [old, 'spicy'],
      [local, 'mild']
    ] as const) {
      repos.truthOrDarePrompts.saveAiPrompt({
        choice,
        relation,
        intensity,
        content,
        initialUsedCount: 0
      });
    }
    replies.push({ content: old }, { content: '唱完后跟右手边的朋友碰杯' });
    const result = await ai.resolveTruthOrDarePrompt({
      roomId: 'fallback',
      choice,
      relation,
      intensity: 'mild',
      scene: 'online',
      excludeContents: new Set()
    });
    assert.deepEqual(calls, ['primary', 'backup']);
    assert.deepEqual(result, {
      choice,
      relation,
      intensity: 'mild',
      origin: 'ai-fallback',
      text: local
    });
    const query = 'SELECT used_count n FROM truth_or_dare_prompts WHERE content = ?';
    assert.equal(count(query, old), 0);
    assert.equal(count(query, local), 1);
    assert.equal(count('SELECT COUNT(*) n FROM truth_or_dare_prompts'), 2);
  });

  it('扩库和裁判同样在节点内校验，扩库不计消耗，复用已有题只计一次', async (t) => {
    const { ai, calls, replies, count } = setup(t, { backup: true });
    const content = '讲一件你小时候偷偷干过的趣事';
    const spec = {
      choice: 'truth' as const,
      relation: 'friends' as const,
      intensity: 'mild' as const
    };
    replies.push(
      { prompts: [{ content: '讲一段初恋经历', intensity: 'flirt' }] },
      { prompts: [{ ...spec, content }] }
    );
    const expanded = await ai.expandWordBank({ bank: 'truthOrDarePrompts', count: 1, ...spec });
    assert.equal(expanded.insertedCount, 1);
    assert.equal(count('SELECT SUM(used_count) n FROM truth_or_dare_prompts'), 0);
    replies.push({ content });
    const picked = await ai.resolveTruthOrDarePrompt({
      ...spec,
      roomId: 'reuse',
      excludeContents: new Set()
    });
    assert.equal(picked.origin, 'ai');
    assert.equal(
      count('SELECT used_count n FROM truth_or_dare_prompts WHERE content = ?', content),
      1
    );
    replies.push({ correct: 'true' }, { correct: true });
    const judged = await ai.judgeFakeArtistGuess({
      roomId: 'judge',
      secretWord: '大熊猫',
      category: '动物',
      guess: '熊猫'
    });
    assert.equal(judged.usedAi, true);
    assert.equal(judged.correct, true);
    assert.deepEqual(calls, ['primary', 'backup', 'primary', 'primary', 'backup']);
  });

  it('行动代号只计算上板词，候选余量不消费，本地补齐不重复计数', async (t) => {
    const { ai, db, replies, count } = setup(t);
    seedCodenamesWords(db);
    const words = Array.from({ length: 28 }, (_, i) => `星球${i}`);
    replies.push({ words });
    const board = await ai.resolveCodenamesBoard({ roomId: 'first', themeRaw: '星球' });
    assert.deepEqual(board.words, words.slice(0, 25));
    for (const [idx, word] of words.entries()) {
      assert.equal(
        count('SELECT used_count n FROM codenames_words WHERE word = ?', word),
        idx < 25 ? 1 : 0
      );
    }
    replies.push({ words: words.slice(0, 5) });
    const partial = await ai.resolveCodenamesBoard({ roomId: 'second', themeRaw: '星球' });
    assert.equal(new Set(partial.words).size, 25);
    assert.equal(count('SELECT SUM(used_count) n FROM codenames_words'), 50);
    assert.equal(count('SELECT used_count n FROM codenames_words WHERE word = ?', words[0]!), 2);
  });

  it('禁忌卡支持 7、8 人三命局并仅消费发给房间的卡片', async (t) => {
    const { ai, replies, count } = setup(t);
    for (const size of [24, 25, 28]) {
      replies.push({
        cards: Array.from({ length: size }, (_, i) => ({
          content: `动作${size}-${i}`,
          kind: 'action'
        }))
      });
      const result = await ai.resolveTabooCards({
        roomId: 'taboo',
        count: size,
        sceneRaw: '深夜熟人',
        cardMode: 'mixed'
      });
      assert.equal(result.origin, 'ai');
      assert.equal(result.cards.length, size);
    }
    assert.equal(count('SELECT SUM(used_count) n FROM taboo_cards'), 77);
  });
});

describe('任意偏好下的 50/50 混合概率分流', () => {
  it('偏好为任意且随机命中本地分流时，4 款游戏均应直接抽本地词库且不调用 AI', async () => {
    const db = new AppDatabase(':memory:');
    seedUndercoverWords(db);
    seedTabooCards(db);
    seedCodenamesWords(db);
    seedFakeArtistWords(db);

    try {
      let fetchCalls = 0;
      const env = loadServerEnv({
        NODE_ENV: 'test',
        DATABASE_PATH: ':memory:',
        AI_API_KEY: 'sk-mock-key',
        AI_MODEL: 'mock-model'
      });

      const ai = new AiService(env, createTestRepos(db), {
        random: () => 0.2,
        fetcher: async () => {
          fetchCalls += 1;
          throw new Error('命中本地词库分流时不应发起 AI 请求');
        }
      });

      const undercover = await ai.resolveUndercoverWordPair({
        roomId: 'split-local-1',
        theme: '',
        excludeWords: [],
        excludeKeys: new Set()
      });
      assert.equal(undercover.wordOrigin, 'builtin');

      const undercoverAnyToken = await ai.resolveUndercoverWordPair({
        roomId: 'split-local-1',
        theme: '任意类型',
        excludeWords: [],
        excludeKeys: new Set()
      });
      assert.equal(undercoverAnyToken.wordOrigin, 'builtin');

      const taboo = await ai.resolveTabooCards({
        roomId: 'split-local-3',
        count: 4,
        sceneRaw: '',
        cardMode: 'mixed'
      });
      assert.equal(taboo.origin, 'builtin');
      assert.equal(taboo.cards.length, 4);

      const codenames = await ai.resolveCodenamesBoard({
        roomId: 'split-local-4',
        themeRaw: '不限主题'
      });
      assert.equal(codenames.origin, 'builtin');
      assert.equal(codenames.words.length, 25);

      const fakeArtist = await ai.resolveFakeArtistWord({
        roomId: 'split-local-5',
        categoryRaw: ''
      });
      assert.equal(fakeArtist.wordOrigin, 'builtin');

      assert.equal(fetchCalls, 0);
    } finally {
      db.close();
    }
  });

  it('明确指定偏好时即使随机数低于 0.5 也不分流，仍走 AI 实时生成', async () => {
    const db = new AppDatabase(':memory:');
    seedUndercoverWords(db);
    seedFakeArtistWords(db);

    try {
      let fetchCalls = 0;
      const env = loadServerEnv({
        NODE_ENV: 'test',
        DATABASE_PATH: ':memory:',
        AI_API_KEY: 'sk-mock-key',
        AI_MODEL: 'mock-model'
      });

      const ai = new AiService(env, createTestRepos(db), {
        random: () => 0.1,
        fetcher: async () => {
          fetchCalls += 1;
          const payload =
            fetchCalls === 1
              ? { words: ['拿铁', '美式', '摩卡'], category: '咖啡' }
              : { word: '热气球', category: '交通工具' };
          return new Response(
            JSON.stringify({
              choices: [{ message: { content: JSON.stringify(payload) } }]
            }),
            { status: 200, headers: { 'content-type': 'application/json' } }
          );
        }
      });

      const undercover = await ai.resolveUndercoverWordPair({
        roomId: 'split-explicit-1',
        theme: '休闲饮品',
        excludeWords: [],
        excludeKeys: new Set()
      });
      assert.equal(undercover.wordOrigin, 'ai');

      const fakeArtist = await ai.resolveFakeArtistWord({
        roomId: 'split-explicit-2',
        categoryRaw: '交通工具'
      });
      assert.equal(fakeArtist.wordOrigin, 'ai');
      assert.equal(fakeArtist.word, '热气球');

      assert.equal(fetchCalls, 2);
    } finally {
      db.close();
    }
  });

  it('任意偏好在 random === 0.5 边界应走 AI，且命中本地分流不消耗房间 AI 配额', async () => {
    const db = new AppDatabase(':memory:');
    seedUndercoverWords(db);

    try {
      let currentRandom = 0.2;
      let fetchCalls = 0;
      const env = loadServerEnv({
        NODE_ENV: 'test',
        DATABASE_PATH: ':memory:',
        AI_API_KEY: 'sk-mock-key',
        AI_MODEL: 'mock-model'
      });

      const ai = new AiService(env, createTestRepos(db), {
        random: () => currentRandom,
        fetcher: async () => {
          fetchCalls += 1;
          return new Response(
            JSON.stringify({
              choices: [
                {
                  message: {
                    content: JSON.stringify({
                      words: ['冰美式', '冷萃咖啡', '手冲咖啡'],
                      category: '咖啡饮品'
                    })
                  }
                }
              ]
            }),
            { status: 200, headers: { 'content-type': 'application/json' } }
          );
        }
      });

      // 连续 8 次命中本地分流（超过单房 6 次/窗口的 AI 配额上限）
      for (let i = 0; i < 8; i += 1) {
        const localRes = await ai.resolveUndercoverWordPair({
          roomId: 'split-quota-room',
          theme: '',
          excludeWords: [],
          excludeKeys: new Set()
        });
        assert.equal(localRes.wordOrigin, 'builtin');
      }
      assert.equal(fetchCalls, 0);

      // 切到边界值 0.5：仍应走 AI 且未触发限流降级
      currentRandom = 0.5;
      const aiRes = await ai.resolveUndercoverWordPair({
        roomId: 'split-quota-room',
        theme: '',
        excludeWords: [],
        excludeKeys: new Set()
      });
      assert.equal(aiRes.wordOrigin, 'ai');
      assert.equal(fetchCalls, 1);
    } finally {
      db.close();
    }
  });
});
