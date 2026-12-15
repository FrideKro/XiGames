import { describe, expect, it, vi } from 'vitest';
import type { GamePlayerSeed } from '@xigames/shared';
import { fakeArtistModule, parseFakeArtistCategories } from './index.js';

const PLAYERS: GamePlayerSeed[] = [
  { id: 'p1', name: '甲', avatar: '🦊', isAdmin: true },
  { id: 'p2', name: '乙', avatar: '🐼', isAdmin: false },
  { id: 'p3', name: '丙', avatar: '🐸', isAdmin: false },
  { id: 'p4', name: '丁', avatar: '🦁', isAdmin: false }
];

describe('fakeArtistModule', () => {
  it('parseFakeArtistCategories 能拆解大类并忽略任意类标记', () => {
    expect(parseFakeArtistCategories('')).toEqual([]);
    expect(parseFakeArtistCategories('任意大类')).toEqual([]);
    expect(parseFakeArtistCategories('动物、美食 / 动物')).toEqual(['动物', '美食']);
  });

  it('开局分配 1 名卧底与专属画笔色，且视角裁剪严禁向卧底泄密', () => {
    const state = fakeArtistModule.createInitialState({
      players: PLAYERS,
      config: fakeArtistModule.defaultConfig,
      now: 1000,
      seed: { word: '长颈鹿', category: '动物', wordOrigin: 'builtin' }
    });

    expect(state.stage).toBe('drawing');
    expect(state.turnOrder).toHaveLength(4);
    expect(Object.keys(state.playerColors)).toHaveLength(4);

    for (const p of PLAYERS) {
      const client = fakeArtistModule.projectState(state, p.id);
      if (p.id === state.fakePlayerId) {
        expect(client.myRole).toBe('fake');
        expect(client.myWord).toBeNull();
      } else {
        expect(client.myRole).toBe('artist');
        expect(client.myWord).toBe('长颈鹿');
      }
      expect(client.revealedSummary).toBeUndefined();
      expect(client.caughtFakePlayerId).toBeNull();
    }
  });

  it('仅允许当前轮次画手落笔，且严格校验并钳位笔画点位', () => {
    let state = fakeArtistModule.createInitialState({
      players: PLAYERS,
      config: { ...fakeArtistModule.defaultConfig, rounds: 1, turnSeconds: 30 },
      now: 1000,
      seed: { word: '火锅', category: '美食', wordOrigin: 'builtin' }
    });

    const firstDrawer = state.turnOrder[0]!;
    const wrongDrawer = state.turnOrder[1]!;

    // 非当前画手落笔被拒绝
    const wrongRes = fakeArtistModule.reduce(
      state,
      {
        type: 'submit-stroke',
        payload: {
          points: [
            [100, 100],
            [200, 200]
          ]
        }
      },
      { playerId: wrongDrawer, isAdmin: false, players: PLAYERS, now: 2000 }
    );
    expect(wrongRes.state.strokes).toHaveLength(0);
    expect(wrongRes.toast?.level).toBe('warn');

    // 非法坐标点被拒绝
    const badPointsRes = fakeArtistModule.reduce(
      state,
      { type: 'submit-stroke', payload: { points: [['bad', 100]] } },
      { playerId: firstDrawer, isAdmin: false, players: PLAYERS, now: 2000 }
    );
    expect(badPointsRes.state.strokes).toHaveLength(0);
    expect(badPointsRes.toast?.level).toBe('error');

    // 合法落笔，越界点位自动钳位至 0..1000
    const okRes = fakeArtistModule.reduce(
      state,
      {
        type: 'submit-stroke',
        payload: {
          points: [
            [-10, 50.4],
            [1200, 999.6]
          ],
          width: 10
        }
      },
      { playerId: firstDrawer, isAdmin: false, players: PLAYERS, now: 2500 }
    );
    state = okRes.state;
    expect(state.strokes).toHaveLength(1);
    expect(state.strokes[0]?.points).toEqual([
      [0, 50],
      [1000, 1000]
    ]);
    expect(state.strokes[0]?.width).toBe(10);
    expect(state.currentTurnIndex).toBe(1);
  });

  it('两轮作画后进入投票，投出卧底且卧底反猜命中可绝地翻盘', () => {
    let state = fakeArtistModule.createInitialState({
      players: PLAYERS,
      config: { ...fakeArtistModule.defaultConfig, rounds: 1, allowFakeGuess: true },
      now: 1000,
      seed: { word: '奥特曼', category: '人物角色', wordOrigin: 'ai' }
    });

    // 4 人依次画完 1 轮
    for (let i = 0; i < 4; i += 1) {
      const drawer = state.turnOrder[state.currentTurnIndex]!;
      const res = fakeArtistModule.reduce(
        state,
        {
          type: 'submit-stroke',
          payload: {
            points: [
              [100, 100],
              [300, 300]
            ]
          }
        },
        { playerId: drawer, isAdmin: drawer === 'p1', players: PLAYERS, now: 2000 + i * 100 }
      );
      state = res.state;
    }

    expect(state.stage).toBe('voting');

    const fakeId = state.fakePlayerId;
    const artists = PLAYERS.map((p) => p.id).filter((id) => id !== fakeId);

    // 3 名平民投卧底，卧底投第 1 名平民
    for (const artistId of artists) {
      state = fakeArtistModule.reduce(
        state,
        { type: 'submit-vote', payload: { targetPlayerId: fakeId } },
        { playerId: artistId, isAdmin: artistId === 'p1', players: PLAYERS, now: 3000 }
      ).state;
    }

    const finalVoteRes = fakeArtistModule.reduce(
      state,
      { type: 'submit-vote', payload: { targetPlayerId: artists[0]! } },
      { playerId: fakeId, isAdmin: fakeId === 'p1', players: PLAYERS, now: 3100 }
    );
    state = finalVoteRes.state;
    expect(state.stage).toBe('fake-guess');
    expect(finalVoteRes.ended).toBe(false);

    // 卧底阶段向卧底仍不暴露 secretWord
    const fakeClient = fakeArtistModule.projectState(state, fakeId);
    expect(fakeClient.myWord).toBeNull();
    expect(fakeClient.caughtFakePlayerId).toBe(fakeId);

    // 卧底反猜命中（忽略大小写与空白）
    const guessRes = fakeArtistModule.reduce(
      state,
      { type: 'submit-fake-guess', payload: { guess: ' 奥特曼！ ' } },
      { playerId: fakeId, isAdmin: fakeId === 'p1', players: PLAYERS, now: 3500 }
    );
    expect(guessRes.ended).toBe(true);
    expect(guessRes.state.stage).toBe('finished');
    expect(guessRes.state.winner).toBe('fake');

    const summary = fakeArtistModule.extractRecordSummary?.(guessRes.state, PLAYERS);
    expect(summary?.winnerSummary).toBe('卧底画家获胜');
    expect(summary?.topicSummary).toContain('奥特曼');
  });

  it('未投出卧底时直接判定卧底获胜，且反猜失败则画家获胜', () => {
    let state = fakeArtistModule.createInitialState({
      players: PLAYERS,
      config: { ...fakeArtistModule.defaultConfig, rounds: 1, allowFakeGuess: true },
      now: 1000,
      seed: { word: '热气球', category: '交通工具', wordOrigin: 'builtin' }
    });

    // 通过房主跳过所有回合快速进入投票
    for (let i = 0; i < 4; i += 1) {
      state = fakeArtistModule.reduce(
        state,
        { type: 'skip-turn' },
        { playerId: 'p1', isAdmin: true, players: PLAYERS, now: 2000 + i * 100 }
      ).state;
    }
    expect(state.stage).toBe('voting');

    const fakeId = state.fakePlayerId;
    const wrongTarget = PLAYERS.find((p) => p.id !== fakeId)!.id;

    // 所有人未投中卧底
    for (const p of PLAYERS) {
      const target = p.id === wrongTarget ? fakeId : wrongTarget;
      state = fakeArtistModule.reduce(
        state,
        { type: 'submit-vote', payload: { targetPlayerId: target } },
        { playerId: p.id, isAdmin: p.isAdmin, players: PLAYERS, now: 3000 }
      ).state;
    }

    expect(state.stage).toBe('finished');
    expect(state.winner).toBe('fake');
  });

  it.each([4, 8])('%i 人按实际模式及手动优先级等分卧底顺位', (count) => {
    const players = Array.from({ length: count }, (_, i) => ({
      ...PLAYERS[i % 4]!,
      id: `p${i}`,
      isAdmin: i === 0
    }));
    expect(fakeArtistModule.defaultConfig.avoidFirstFake).toBe('auto');
    expect(fakeArtistModule.configSchema.parse({}).avoidFirstFake).toBe('auto');
    const random = vi.spyOn(Math, 'random');
    try {
      for (const [mode, fakeWord, similar] of [
        ['classic', '斑马', false],
        ['similar-word', '斑马', true],
        ['similar-word', undefined, false],
        ['similar-word', ' 长 颈鹿！', false]
      ] as const) {
        for (const [avoidFirstFake, start] of [
          ['auto', similar ? 0 : 1],
          ['always', 1],
          ['off', 0],
          [true, 1],
          [false, 0]
        ] as const) {
          for (let index = start; index < count; index++) {
            // 取每个等宽区间的中点，按洗牌后的顺位断言
            random.mockReturnValue((index - start + 0.5) / (count - start));
            const state = fakeArtistModule.createInitialState({
              players,
              config: { ...fakeArtistModule.defaultConfig, mode, avoidFirstFake },
              now: 1000,
              seed: { word: '长颈鹿', category: '动物', fakeWord }
            });
            expect(state.mode).toBe(similar ? 'similar-word' : 'classic');
            expect(state.fakePlayerId).toBe(state.turnOrder[index]);
            expect(state.turnEndsAt).toBe(61000);
            const first = fakeArtistModule.projectState(state, state.turnOrder[0]!);
            expect(first.myRole).toBe(similar ? 'unknown' : index === 0 ? 'fake' : 'artist');
            expect(first.myWord).toBe(index === 0 ? (similar ? '斑马' : null) : '长颈鹿');
            expect(first.roundTurnOrder).toEqual(state.turnOrder);
            expect(first.currentDrawerId).toBe(state.turnOrder[0]);
            expect(first).not.toHaveProperty('fakePlayerId');
          }
        }
      }
    } finally {
      random.mockRestore();
    }
  });

  it('禁止提前投票，重复投票不多计，卧底并列最高票仍进入反猜', () => {
    let state = fakeArtistModule.createInitialState({
      players: PLAYERS,
      config: { ...fakeArtistModule.defaultConfig, rounds: 1 },
      now: 1000
    });
    const context = { playerId: 'p1', isAdmin: true, players: PLAYERS, now: 2000 };
    const vote = (i: number) =>
      fakeArtistModule.reduce(
        state,
        { type: 'submit-vote', payload: { targetPlayerId: PLAYERS[(i + 1) % 4]!.id } },
        { ...context, playerId: PLAYERS[i]!.id }
      ).state;
    expect(vote(0)).toBe(state);
    for (let i = 0; i < PLAYERS.length; i++)
      state = fakeArtistModule.reduce(state, { type: 'skip-turn' }, context).state;
    state = vote(0);
    state = vote(0);
    expect(state.votes).toEqual({ p1: 'p2' });
    for (const i of [1, 2, 3]) state = vote(i);
    expect(state.stage).toBe('fake-guess');
  });

  it('蛇形顺位在第 2 轮倒序作画', () => {
    let state = fakeArtistModule.createInitialState({
      players: PLAYERS,
      config: { ...fakeArtistModule.defaultConfig, rounds: 2, turnOrderMode: 'snake' },
      now: 1000,
      seed: { word: '火锅', category: '美食', wordOrigin: 'builtin' }
    });

    // 第 1 轮按 turnOrder 正序
    const round1Order: string[] = [];
    for (let i = 0; i < 4; i += 1) {
      const client = fakeArtistModule.projectState(state, 'p1');
      round1Order.push(client.currentDrawerId!);
      state = fakeArtistModule.reduce(
        state,
        { type: 'skip-turn' },
        { playerId: 'p1', isAdmin: true, players: PLAYERS, now: 2000 + i }
      ).state;
    }
    expect(round1Order).toEqual(state.turnOrder);
    expect(state.currentRound).toBe(2);

    // 第 2 轮按 turnOrder 倒序
    const round2Client = fakeArtistModule.projectState(state, 'p1');
    expect(round2Client.roundTurnOrder).toEqual([...state.turnOrder].reverse());
    expect(round2Client.currentDrawerId).toBe(state.turnOrder[3]);
  });

  it('蛇形交接时拒绝已过期的笔画，同一画手可正常提交新轮次的笔画', () => {
    let state = fakeArtistModule.createInitialState({
      players: PLAYERS,
      config: {
        ...fakeArtistModule.defaultConfig,
        rounds: 2,
        turnSeconds: 5,
        turnOrderMode: 'snake'
      },
      now: 0
    });
    const host = { playerId: 'p1', isAdmin: true, players: PLAYERS, now: 1000 };
    for (let i = 0; i < 3; i++) {
      state = fakeArtistModule.reduce(state, { type: 'skip-turn' }, host).state;
    }
    const playerId = state.turnOrder[3]!;
    const drawer = { ...host, playerId, isAdmin: playerId === 'p1', now: state.turnEndsAt! };
    const points = [
      [10, 20],
      [20, 30]
    ];
    const old = {
      type: 'submit-stroke',
      payload: { points, expectedRound: 1, expectedTurnIndex: 3 }
    } as const;
    expect(fakeArtistModule.reduce(state, old, drawer).state).toBe(state);
    state = fakeArtistModule.reduce(
      state,
      { type: 'timeout-turn' },
      { ...host, now: drawer.now }
    ).state;
    expect(state.currentRound).toBe(2);
    const next = { ...drawer, now: drawer.now + 10 };
    expect(fakeArtistModule.reduce(state, old, next).state).toBe(state);
    for (const expected of [{ expectedRound: 1 }, { expectedTurnIndex: 3 }]) {
      expect(
        fakeArtistModule.reduce(
          state,
          { type: 'submit-stroke', payload: { points, ...expected } },
          next
        ).state
      ).toBe(state);
    }
    state = fakeArtistModule.reduce(
      state,
      { type: 'submit-stroke', payload: { points, expectedRound: 2, expectedTurnIndex: 0 } },
      next
    ).state;
    expect(state.strokes).toMatchObject([{ round: 2, turnIndex: 0, playerId }]);
  });

  it('纯符号自定义词反猜只在符号一致时命中', () => {
    let state = fakeArtistModule.createInitialState({
      players: PLAYERS,
      config: { ...fakeArtistModule.defaultConfig, rounds: 1 },
      now: 0,
      seed: { word: '★', category: '符号', wordOrigin: 'custom' }
    });
    const host = { playerId: 'p1', isAdmin: true, players: PLAYERS, now: 1000 };
    for (let i = 0; i < PLAYERS.length; i++) {
      state = fakeArtistModule.reduce(state, { type: 'skip-turn' }, host).state;
    }
    const fake = state.fakePlayerId;
    for (const p of PLAYERS) {
      const targetPlayerId = p.id === fake ? state.turnOrder[0]! : fake;
      state = fakeArtistModule.reduce(
        state,
        { type: 'submit-vote', payload: { targetPlayerId } },
        { ...host, playerId: p.id, isAdmin: p.isAdmin }
      ).state;
    }
    const guessWinner = (guess: string) =>
      fakeArtistModule.reduce(
        state,
        { type: 'submit-fake-guess', payload: { guess } },
        { ...host, playerId: fake, isAdmin: fake === 'p1' }
      ).state.winner;
    expect(guessWinner('◆')).toBe('artists');
    expect(guessWinner(' ★ ')).toBe('fake');
  });

  it('设置单笔墨水上限时自动截断超长笔画', () => {
    const state = fakeArtistModule.createInitialState({
      players: PLAYERS,
      config: { ...fakeArtistModule.defaultConfig, rounds: 1, inkLimit: 500 },
      now: 1000,
      seed: { word: '雨伞', category: '日常物品', wordOrigin: 'builtin' }
    });
    const drawer = state.turnOrder[0]!;
    const res = fakeArtistModule.reduce(
      state,
      {
        type: 'submit-stroke',
        payload: {
          points: [
            [0, 0],
            [1000, 0],
            [1000, 1000]
          ]
        }
      },
      { playerId: drawer, isAdmin: drawer === 'p1', players: PLAYERS, now: 2000 }
    );
    expect(res.state.strokes).toHaveLength(1);
    const saved = res.state.strokes[0]!.points;
    // 500 * 1.08 = 540，应在第一段即截断
    expect(saved[saved.length - 1]![0]).toBeLessThanOrEqual(540);
    expect(saved[saved.length - 1]![1]).toBe(0);
  });

  it('相近词卧底模式下开局全员不自知身份，且战报保存精简画作与卧底词', () => {
    let state = fakeArtistModule.createInitialState({
      players: PLAYERS,
      config: {
        ...fakeArtistModule.defaultConfig,
        mode: 'similar-word',
        rounds: 1,
        allowFakeGuess: true
      },
      now: 1000,
      seed: { word: '火锅', fakeWord: '麻辣烫', category: '美食', wordOrigin: 'ai' }
    });

    expect(state.mode).toBe('similar-word');
    expect(state.fakeWord).toBe('麻辣烫');

    // 作画阶段全员 myRole === 'unknown'，卧底拿到相近词，平民拿到真词
    for (const p of PLAYERS) {
      const client = fakeArtistModule.projectState(state, p.id);
      expect(client.myRole).toBe('unknown');
      if (p.id === state.fakePlayerId) {
        expect(client.myWord).toBe('麻辣烫');
      } else {
        expect(client.myWord).toBe('火锅');
      }
    }

    // 4 人各画一笔
    for (let i = 0; i < 4; i += 1) {
      const drawer = fakeArtistModule.projectState(state, 'p1').currentDrawerId!;
      state = fakeArtistModule.reduce(
        state,
        {
          type: 'submit-stroke',
          payload: {
            points: [
              [100, 100],
              [200, 200]
            ]
          }
        },
        { playerId: drawer, isAdmin: drawer === 'p1', players: PLAYERS, now: 2000 + i }
      ).state;
    }

    // 全员投出卧底
    const fakeId = state.fakePlayerId;
    const firstArtist = PLAYERS.find((p) => p.id !== fakeId)!.id;
    for (const p of PLAYERS) {
      state = fakeArtistModule.reduce(
        state,
        {
          type: 'submit-vote',
          payload: { targetPlayerId: p.id === fakeId ? firstArtist : fakeId }
        },
        { playerId: p.id, isAdmin: p.isAdmin, players: PLAYERS, now: 3000 }
      ).state;
    }
    expect(state.stage).toBe('fake-guess');

    // 进入反猜阶段后，被抓卧底得知自己是 fake
    const fakeClient = fakeArtistModule.projectState(state, fakeId);
    expect(fakeClient.myRole).toBe('fake');
    expect(fakeClient.myWord).toBe('麻辣烫');

    // 服务端注入 AI 未命中但需要房主人工复核
    const pendingRes = fakeArtistModule.reduce(
      state,
      {
        type: 'apply-fake-guess-result',
        payload: {
          guess: '重庆火锅',
          correct: false,
          judgedBy: 'ai',
          feedback: '描述偏具体，建议房主确认',
          requireManualConfirm: true
        }
      },
      { playerId: fakeId, isAdmin: false, players: PLAYERS, now: 3500 }
    );
    expect(pendingRes.state.stage).toBe('fake-guess');
    expect(pendingRes.state.pendingFakeGuess?.guess).toBe('重庆火锅');

    // 房主裁定算猜中
    const judgedRes = fakeArtistModule.reduce(
      pendingRes.state,
      { type: 'judge-fake-guess', payload: { accepted: true } },
      { playerId: 'p1', isAdmin: true, players: PLAYERS, now: 4000 }
    );
    expect(judgedRes.ended).toBe(true);
    expect(judgedRes.state.winner).toBe('fake');
    expect(judgedRes.state.fakeGuess?.judgedBy).toBe('manual');

    const summary = fakeArtistModule.extractRecordSummary?.(judgedRes.state, PLAYERS);
    expect(summary?.topicSummary).toContain('麻辣烫');
    expect(Array.isArray(summary?.result.strokes)).toBe(true);
    expect((summary?.result.strokes as unknown[]).length).toBe(4);
  });
});
