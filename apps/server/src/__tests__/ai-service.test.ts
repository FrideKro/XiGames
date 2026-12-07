import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { parseTurtleSoupGenrePreference, parseUndercoverThemes } from '@xigames/games';
import { loadServerEnv } from '../config/env.js';
import { AppDatabase } from '../db/database.js';
import { seedTurtleSoups } from '../db/seedTurtleSoups.js';
import { seedUndercoverWords } from '../db/seedUndercoverWords.js';
import { makeGroupKey, WordPairRepo } from '../db/wordPairRepo.js';
import { TurtleSoupRepo } from '../db/turtleSoupRepo.js';
import { BluffQuestionRepo } from '../db/bluffQuestionRepo.js';
import { TruthOrDareRepo } from '../db/truthOrDareRepo.js';
import { TabooCardRepo } from '../db/tabooCardRepo.js';
import { CodenamesWordRepo } from '../db/codenamesWordRepo.js';
import { seedCodenamesWords } from '../db/seedCodenamesWords.js';
import { FakeArtistWordRepo } from '../db/fakeArtistWordRepo.js';
import { seedFakeArtistWords } from '../db/seedFakeArtistWords.js';
import { AiService } from '../ai/aiService.js';

function createTestRepos(db: AppDatabase) {
  return {
    wordPairs: new WordPairRepo(db),
    turtleSoups: new TurtleSoupRepo(db),
    bluffQuestions: new BluffQuestionRepo(db),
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
        wordSource: 'ai',
        theme: '饮品',
        excludeWords: [],
        excludeKeys: new Set()
      });
      assert.equal(words.wordOrigin, 'ai');
      assert.deepEqual(
        new Set([words.civilianWord, words.undercoverWord]),
        new Set(['豆浆', '米浆'])
      );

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
      assert.equal(loadServerEnv({ NODE_ENV: 'test', AI_TIMEOUT_MS: empty }).aiTimeoutMs, 15_000);
    }

    assert.equal(loadServerEnv({ NODE_ENV: 'test', AI_TIMEOUT_MS: '25000' }).aiTimeoutMs, 25_000);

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
        wordSource: 'ai',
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
        wordSource: 'ai',
        theme: '',
        excludeWords: ['火影忍者'],
        excludeKeys: new Set()
      });
      assert.match(userPrompts[1] ?? '', /任意类型（日常聚会热门，题材不限）/);
    } finally {
      db.close();
    }
  });
});

describe('《海龟汤》多题材与任意题材出题', () => {
  it('parseTurtleSoupGenrePreference 应支持中英文题材别名、多选去重、自定义题材与任意题材', () => {
    assert.deepEqual(parseTurtleSoupGenrePreference(''), { genres: [], customThemes: [] });
    assert.deepEqual(parseTurtleSoupGenrePreference('  任意题材 '), {
      genres: [],
      customThemes: []
    });
    assert.deepEqual(parseTurtleSoupGenrePreference('不限'), { genres: [], customThemes: [] });
    assert.deepEqual(parseTurtleSoupGenrePreference('urban'), {
      genres: ['urban'],
      customThemes: []
    });
    assert.deepEqual(
      parseTurtleSoupGenrePreference('本格推理、微恐脑洞, classic 古风悬疑 古风悬疑'),
      {
        genres: ['classic', 'thriller'],
        customThemes: ['古风悬疑']
      }
    );
  });

  it('TurtleSoupRepo 应支持多题材联合筛选与任意题材全库抽取', () => {
    const db = new AppDatabase(':memory:');
    try {
      seedTurtleSoups(db);
      const repo = new TurtleSoupRepo(db);
      const excludeTitles = new Set<string>();
      const pickedGenres = new Set<string>();

      for (let i = 0; i < 6; i += 1) {
        const picked = repo.pickSoup({
          genre: '都市日常、搞笑反转',
          excludeTitles
        });
        assert.ok(picked);
        assert.ok(
          picked.genre === 'urban' || picked.genre === 'comedy',
          `意外命中非指定题材: ${picked.genre}`
        );
        pickedGenres.add(picked.genre);
        excludeTitles.add(picked.title);
      }
      assert.equal(pickedGenres.size, 2, '多题材连续抽取应覆盖所选内置题材');

      const anyPicked = repo.pickSoup({ genre: '任意题材' });
      assert.ok(anyPicked);
    } finally {
      db.close();
    }
  });

  it('AiService 应正确处理海龟汤多选题材、任意题材与自定义题材提示词', async () => {
    const db = new AppDatabase(':memory:');
    const userPrompts: string[] = [];
    let callIdx = 0;

    try {
      const env = loadServerEnv({
        NODE_ENV: 'test',
        DATABASE_PATH: ':memory:',
        AI_API_KEY: 'sk-mock-key',
        AI_MODEL: 'mock-model'
      });

      const ai = new AiService(env, createTestRepos(db), {
        fetcher: async (_input, init) => {
          callIdx += 1;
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
                      title: `测试汤${callIdx}`,
                      surface: '这是一段用于测试多题材与任意题材的悬念汤面描述文字。',
                      truth: '这是一段完整且逻辑自洽的汤底解析，用于验证题材归属与存储。',
                      keyClues: ['关键线索一', '关键线索二']
                    })
                  }
                }
              ]
            }),
            { status: 200, headers: { 'content-type': 'application/json' } }
          );
        }
      });

      const multiSoup = await ai.resolveTurtleSoup({
        roomId: 'soup-multi',
        source: 'ai',
        genre: '本格推理、微恐脑洞',
        excludeTitles: new Set()
      });
      assert.equal(multiSoup.origin, 'ai');
      assert.ok(multiSoup.genre === 'classic' || multiSoup.genre === 'thriller');
      assert.match(userPrompts[0] ?? '', /从房主指定的多选偏好中随机抽取/);

      const anySoup = await ai.resolveTurtleSoup({
        roomId: 'soup-any',
        source: 'ai',
        genre: '',
        excludeTitles: new Set()
      });
      assert.equal(anySoup.origin, 'ai');
      assert.match(userPrompts[1] ?? '', /任意常见题材中随机创作/);

      const customSoup = await ai.resolveTurtleSoup({
        roomId: 'soup-custom',
        source: 'ai',
        genre: '古风悬疑',
        excludeTitles: new Set()
      });
      assert.equal(customSoup.origin, 'ai');
      assert.match(userPrompts[2] ?? '', /自定义题材【古风悬疑】/);
    } finally {
      db.close();
    }
  });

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
        source: 'ai',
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
        source: 'ai',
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
      assert.deepEqual(new Set([second.civilianWord, second.undercoverWord]), new Set(['台球', '斯诺克']));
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
        wordSource: 'ai',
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
        source: 'ai',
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
        source: 'ai',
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
