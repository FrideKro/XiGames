import assert from 'node:assert/strict';
import { describe, it, type TestContext } from 'node:test';
import { CodenamesWordRepo } from '../db/codenamesWordRepo.js';
import { AppDatabase } from '../db/database.js';
import { FakeArtistWordRepo } from '../db/fakeArtistWordRepo.js';
import { BUILTIN_CODENAMES_WORDS, seedCodenamesWords } from '../db/seedCodenamesWords.js';
import { seedFakeArtistWords } from '../db/seedFakeArtistWords.js';
import { BUILTIN_TABOO_CARDS, seedTabooCards } from '../db/seedTabooCards.js';
import { BUILTIN_TRUTH_OR_DARE_PROMPTS, seedTruthOrDarePrompts } from '../db/seedTruthOrDare.js';
import { BUILTIN_UNDERCOVER_PAIRS, seedUndercoverWords } from '../db/seedUndercoverWords.js';
import { TabooCardRepo } from '../db/tabooCardRepo.js';
import { matchesTodScene, TruthOrDareRepo } from '../db/truthOrDareRepo.js';
import { makeGroupKey, WordPairRepo } from '../db/wordPairRepo.js';

function memoryDatabase(t: TestContext): AppDatabase {
  const database = new AppDatabase(':memory:');
  t.after(() => database.close());
  return database;
}

function seedAll(database: AppDatabase): number[] {
  return [
    seedUndercoverWords(database),
    seedTruthOrDarePrompts(database),
    seedTabooCards(database),
    seedCodenamesWords(database),
    seedFakeArtistWords(database)
  ];
}

const prefill = { initialUsedCount: 0 };

describe('词库种子与抽取回归', () => {
  it('全新库直接抽到末尾主题和场景，重复启动不写库', (t) => {
    const database = memoryDatabase(t);
    assert.ok(seedAll(database).every((n) => n > 0));
    const board = new CodenamesWordRepo(database).pickBoardWords({ themes: ['婚恋成人'] });
    const themed = new Set(
      BUILTIN_CODENAMES_WORDS.filter((item) => item.theme === '婚恋成人').map((item) => item.word)
    );
    assert.equal(new Set(board).size, 25);
    assert.ok(board.every((word) => themed.has(word)));
    const cards = new TabooCardRepo(database).pickCards({
      count: 8,
      sceneRaw: '深夜熟人',
      cardMode: 'mixed'
    });
    assert.equal(cards.length, 8);
    assert.ok(cards.every((card) => card.scene === 'adult'));
    const artist = new FakeArtistWordRepo(database).pickWord({ categories: ['成年人梗'] });
    assert.equal(artist?.category, '成年人梗');

    const changes = database.db.prepare('SELECT total_changes() AS n');
    const before = changes.get()?.n;
    assert.deepEqual(seedAll(database), [0, 0, 0, 0, 0]);
    assert.equal(changes.get()?.n, before);
  });

  it('旧 AI 重复项吸收内置分类和提示，保留使用次数、原 ID 与无关 AI 记录', (t) => {
    const database = memoryDatabase(t);
    const { db } = database;
    const pair = BUILTIN_UNDERCOVER_PAIRS[0]!;
    const prompt = BUILTIN_TRUTH_OR_DARE_PROMPTS.find(
      (item) => item.online && item.choice === 'dare'
    )!;
    const card = BUILTIN_TABOO_CARDS.find(
      (item) => item.scene === 'adult' && item.kind === 'action'
    )!;
    const old = { initialUsedCount: 7 };
    const codes = new CodenamesWordRepo(database);
    codes.insertAiWords(['私房钱', '保留的原创词'], '旧主题', old);
    new FakeArtistWordRepo(database).insertAiWords([{ word: '私房钱', category: '旧分类' }], old);
    new TabooCardRepo(database).saveAiCards(
      [{ content: card.content, scene: 'icebreaker', kind: 'word', hint: '旧提示' }],
      old
    );
    const tod = new TruthOrDareRepo(database);
    tod.saveAiPrompt({
      choice: 'truth',
      relation: 'couple',
      intensity: 'intimate',
      content: prompt.content,
      ...old
    });
    db.prepare(
      `INSERT INTO word_pairs (civilian_word, undercover_word, category, theme, source, used_count, created_at)
                VALUES (?, ?, '旧分类', '旧主题', 'ai', 7, 123)`
    ).run(pair.undercoverWord, pair.civilianWord);

    const inserted = seedAll(database);
    assert.equal(inserted[0], BUILTIN_UNDERCOVER_PAIRS.length - 1);
    assert.equal(inserted[1], BUILTIN_TRUTH_OR_DARE_PROMPTS.length - 1);
    assert.equal(inserted[2], BUILTIN_TABOO_CARDS.length - 1);
    assert.equal(inserted[3], BUILTIN_CODENAMES_WORDS.length - 1);
    assert.equal(tod.findIntensityByContent(` ${prompt.content} `), prompt.intensity);
    assert.equal(tod.findIntensityByContent('不存在的题目'), undefined);
    assert.equal(codes.getStats().aiCount, 1);
    assert.deepEqual(seedAll(database), [0, 0, 0, 0, 0]);
    for (const [table, expected] of [
      ['codenames_words', { theme: '婚恋成人' }],
      ['fake_artist_words', { category: '成年人梗' }],
      ['taboo_cards', { scene: card.scene, kind: card.kind, hint: card.hint }],
      [
        'truth_or_dare_prompts',
        { choice: prompt.choice, relation: prompt.relation, intensity: prompt.intensity }
      ],
      [
        'word_pairs',
        {
          civilian_word: pair.civilianWord,
          undercover_word: pair.undercoverWord,
          theme: pair.theme,
          category: pair.category,
          group_key: makeGroupKey(pair.words!),
          created_at: 123
        }
      ]
    ] as const) {
      const row = db.prepare(`SELECT * FROM ${table} WHERE id = 1`).get();
      assert.ok(row);
      assert.equal(row.source, 'builtin', table);
      assert.equal(row.used_count, 7, table);
      for (const [key, value] of Object.entries(expected))
        assert.equal(row[key], value, `${table}.${key}`);
    }
  });

  it('乱序多词组与已存在的旧双词组只保留一条内置记录，次数只合并一次', (t) => {
    const database = memoryDatabase(t);
    const pairs = new WordPairRepo(database);
    const item = BUILTIN_UNDERCOVER_PAIRS[0]!;
    const old = { category: '旧', theme: '旧', initialUsedCount: 3 };
    pairs.saveAiWordPair({ ...old, words: [item.civilianWord, item.undercoverWord] });
    pairs.saveAiWordPair({ ...old, words: [...item.words!].reverse() });
    seedUndercoverWords(database);
    assert.equal(seedUndercoverWords(database), 0);
    assert.equal(pairs.getStats().total, BUILTIN_UNDERCOVER_PAIRS.length);
    assert.equal(
      database.db
        .prepare('SELECT used_count FROM word_pairs WHERE group_key = ?')
        .get(makeGroupKey(item.words!))?.used_count,
      6
    );
  });

  it('先按多主题、场景和大类过滤，再按使用次数抽取，支持大量排除、通用补齐和局内去重', (t) => {
    const database = memoryDatabase(t);
    const codes = new CodenamesWordRepo(database);
    const artist = new FakeArtistWordRepo(database);
    const taboo = new TabooCardRepo(database);
    const old = Array.from({ length: 720 }, (_, i) => `早期词${i}`);
    const excluded = new Set(old);
    const fresh = ['新词甲', '新词乙'];
    codes.insertAiWords(old, '早期', prefill);
    codes.insertAiWords(fresh, '新Jazz局');
    artist.insertAiWords(
      old.map((word) => ({ word, category: '早期' })),
      prefill
    );
    artist.insertAiWords([{ word: fresh[0]!, category: '新Jazz局' }]);
    taboo.saveAiCards(
      old.map((content) => ({ content, kind: 'action', scene: 'dinner' })),
      prefill
    );
    taboo.saveAiCards([
      { content: fresh[0]!, kind: 'action', scene: '新场景' },
      { content: fresh[1]!, kind: 'word', scene: '新场景' }
    ]);

    const board = codes.pickBoardWords({ themes: ['空主题', ' jazz '], count: 5 });
    assert.deepEqual(new Set(board.slice(0, 2)), new Set(fresh));
    assert.equal(new Set(board).size, 5);
    const cards = taboo.pickCards({ count: 4, cardMode: 'action', sceneRaw: '深夜熟人、新场景' });
    assert.equal(cards[0]?.content, fresh[0]);
    assert.ok(cards.every((card) => card.kind === 'action'));
    assert.equal(new Set(cards.map((card) => card.content)).size, 4);
    assert.equal(artist.pickWord({ categories: ['空分类', '新jazz局聚会'] })?.word, fresh[0]);

    const lastBoard = codes.pickBoardWords({ count: 3, excludeWords: excluded });
    assert.deepEqual(new Set(lastBoard.slice(0, 2)), new Set(fresh));
    assert.equal(new Set(lastBoard).size, 3);
    const lastCards = taboo.pickCards({
      count: 3,
      cardMode: 'mixed',
      sceneRaw: '任意',
      excludeContents: excluded
    });
    assert.deepEqual(new Set(lastCards.slice(0, 2).map((card) => card.content)), new Set(fresh));
    assert.equal(new Set(lastCards.map((card) => card.content)).size, 3);
    assert.equal(artist.pickWord({ excludeWords: excluded })?.word, fresh[0]);
    assert.equal(excluded.size, 720);
  });
});

describe('真心话大冒险同档和连麦约束', () => {
  it('所有关系、档位和题型都有多道独立语音题，排除耗尽或空库保底时仍不越界', (t) => {
    const database = memoryDatabase(t);
    const repo = new TruthOrDareRepo(database);
    const empty = new TruthOrDareRepo(memoryDatabase(t));
    seedTruthOrDarePrompts(database);
    for (const relation of ['friends', 'besties', 'couple', 'drinking'] as const) {
      for (const intensity of ['mild', 'flirt', 'spicy', 'intimate'] as const) {
        for (const choice of ['truth', 'dare'] as const) {
          const params = { relation, intensity, choice, scene: 'online' } as const;
          const allowed = BUILTIN_TRUTH_OR_DARE_PROMPTS.filter(
            (item) =>
              item.relation === relation &&
              item.intensity === intensity &&
              item.choice === choice &&
              item.online
          ).map((item) => item.content);
          assert.ok(allowed.length >= 2, `${relation}/${intensity}/${choice}`);
          assert.ok(allowed.includes(empty.pickPrompt(params).content));
          const excludeContents = new Set<string>();
          for (let i = 0; i < allowed.length; i += 1) {
            const result = repo.pickPrompt({ ...params, excludeContents });
            assert.ok(result.id > 0);
            assert.ok(allowed.includes(result.content), result.content);
            assert.ok(matchesTodScene(result.content, 'online'));
            assert.ok(!excludeContents.has(result.content));
            excludeContents.add(result.content);
          }
          const repeated = repo.pickPrompt({ ...params, excludeContents });
          assert.ok(excludeContents.has(repeated.content));
          assert.equal(repeated.intensity, intensity);
          assert.equal(repeated.relation, relation);
        }
      }
    }
  });

  it('不借用其他关系或档位，语音限制优先于排除和较低使用次数', (t) => {
    const database = memoryDatabase(t);
    const repo = new TruthOrDareRepo(database);
    const params = {
      choice: 'dare',
      relation: 'friends',
      intensity: 'mild',
      scene: 'online'
    } as const;
    repo.saveAiPrompt({
      ...params,
      intensity: 'intimate',
      content: '用气音说一句深夜台词',
      ...prefill
    });
    repo.saveAiPrompt({
      ...params,
      relation: 'couple',
      content: '说出你们交往的纪念日',
      ...prefill
    });
    for (let i = 0; i < 320; i++) {
      repo.saveAiPrompt({ ...params, content: `和右手边的人对视后说一句话${i}`, ...prefill });
    }
    assert.equal(repo.pickPrompt(params).id, 0);
    const voice = '用播音腔念一段逃单的借口';
    repo.saveAiPrompt({ ...params, content: voice, initialUsedCount: 9 });
    assert.equal(repo.pickPrompt(params).content, voice);
    assert.equal(repo.pickPrompt({ ...params, excludeContents: new Set([voice]) }).content, voice);
    assert.match(repo.pickPrompt({ ...params, scene: 'offline' }).content, /右手边/);
    database.db.exec(
      `DELETE FROM truth_or_dare_prompts WHERE relation = 'friends' AND intensity = 'mild'`
    );
    for (const scene of ['offline', 'both', undefined] as const) {
      const result = repo.pickPrompt({ ...params, scene });
      assert.equal(result.id, 0);
      assert.equal(result.intensity, 'mild');
      assert.doesNotMatch(result.content, /纪念日|深夜台词/);
    }
  });

  it('AI 场景校验拒绝夹带动作、镜头、消息和酒罚的口述任务', () => {
    for (const text of [
      '牵手十秒再说句话',
      '对视后用气音说一句情话',
      '打开摄像头读一段台词',
      '给老友发一条语音消息说晚安',
      '拍照后说出此刻的心情',
      '唱一首歌，跑调罚酒',
      '用眼神向邻座表白',
      '用手势比划一句台词',
      '拿出手机念出最新一笔转账'
    ]) {
      assert.equal(matchesTodScene(text, 'online'), false, text);
      for (const scene of ['offline', 'both', undefined] as const)
        assert.ok(matchesTodScene(text, scene));
    }
    assert.ok(matchesTodScene('用气音说一句最让人心动的晚安', 'online'));
    assert.ok(matchesTodScene('你在饭局上最尴尬的一次经历是什么？', 'online'));
  });
});

describe('AI 重复计数', () => {
  it('AI 出题命中内置词时只加一次，预扩库不改次数或分类', (t) => {
    const database = memoryDatabase(t);
    seedAll(database);
    const pairs = new WordPairRepo(database);
    const tod = new TruthOrDareRepo(database);
    const cards = new TabooCardRepo(database);
    const pair = BUILTIN_UNDERCOVER_PAIRS[0]!;
    const prompt = BUILTIN_TRUTH_OR_DARE_PROMPTS[0]!;
    const card = BUILTIN_TABOO_CARDS[0]!;
    for (const options of [{}, prefill]) {
      assert.equal(pairs.saveAiWordPair({ ...pair, theme: '新主题', ...options }), false);
      assert.equal(tod.saveAiPrompt({ ...prompt, intensity: 'intimate', ...options }), false);
      assert.equal(cards.saveAiCards([{ ...card, scene: '新场景' }], options), 0);
    }
    const { db } = database;
    for (const [table, key, expected] of [
      ['word_pairs', 'theme', pair.theme],
      ['truth_or_dare_prompts', 'intensity', prompt.intensity],
      ['taboo_cards', 'scene', card.scene]
    ] as const) {
      const rows = db.prepare(`SELECT * FROM ${table} WHERE used_count > 0`).all();
      assert.equal(rows.length, 1);
      assert.equal(rows[0]?.source, 'builtin');
      assert.equal(rows[0]?.used_count, 1);
      assert.equal(rows[0]?.[key], expected);
    }
  });

  it('正常出题重复时原记录加一次，预扩库不增，返回值仍只报告新增条数', (t) => {
    const database = memoryDatabase(t);
    const pairs = new WordPairRepo(database);
    const tod = new TruthOrDareRepo(database);
    const cards = new TabooCardRepo(database);
    const group = { words: ['红葡萄酒', '威士忌', '金酒'], theme: '酒局', category: '酒类' };
    const prompt = {
      choice: 'truth',
      relation: 'friends',
      intensity: 'spicy',
      content: '说说你最近一次社死经历'
    } as const;
    const card = { kind: 'word', scene: 'banter', content: '别闹了' } as const;
    assert.equal(pairs.saveAiWordPair(group), true);
    assert.equal(tod.saveAiPrompt(prompt), true);
    assert.equal(cards.saveAiCards([card]), 1);
    for (const options of [prefill, {}]) {
      assert.equal(
        pairs.saveAiWordPair({ ...group, words: [...group.words].reverse(), ...options }),
        false
      );
      assert.equal(
        tod.saveAiPrompt({ ...prompt, content: ` ${prompt.content} `, ...options }),
        false
      );
      assert.equal(
        cards.saveAiCards([card, { ...card, content: ` ${card.content} ` }], options),
        0
      );
      for (const table of ['word_pairs', 'truth_or_dare_prompts', 'taboo_cards']) {
        const row = database.db.prepare(`SELECT used_count FROM ${table}`).get();
        assert.equal(row?.used_count, options === prefill ? 1 : 2, table);
      }
    }
    // 双词逆序命中多词组，以及不同多词组的前两词命中数据库唯一键
    assert.equal(pairs.saveAiWordPair({ ...group, words: ['威士忌', '红葡萄酒'] }), false);
    assert.equal(
      pairs.saveAiWordPair({ ...group, words: ['红葡萄酒', '威士忌', '朗姆酒'] }),
      false
    );
    assert.equal(database.db.prepare('SELECT used_count FROM word_pairs').get()?.used_count, 4);
  });
});
