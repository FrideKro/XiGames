import { describe, expect, it } from 'vitest';
import { resolveUndercoverRoleCounts, undercoverModule } from './index.js';

const PLAYERS = [
  { id: 'p1', name: '甲', avatar: '🦊', isAdmin: true },
  { id: 'p2', name: '乙', avatar: '🐼', isAdmin: false },
  { id: 'p3', name: '丙', avatar: '🐯', isAdmin: false },
  { id: 'p4', name: '丁', avatar: '🐨', isAdmin: false }
];

describe('undercoverModule', () => {
  it('所有合法人数与身份配置都满足首轮投对后平民占多数，优先保留卧底且不超过配置', () => {
    for (let n = 3; n <= 12; n++) {
      for (let undercoverCount = 1; undercoverCount <= 3; undercoverCount++) {
        for (let blankCount = 0; blankCount <= 2; blankCount++) {
          const counts = resolveUndercoverRoleCounts(n, { undercoverCount, blankCount });
          const special = counts.undercoverCount + counts.blankCount;
          const civilians = n - special;
          expect(special - 1).toBeLessThan(civilians);
          expect(counts.undercoverCount).toBe(Math.min(undercoverCount, special));
          expect(special).toBe(Math.min(undercoverCount + blankCount, Math.floor(n / 2)));
          // 投到只剩一名潜伏者时，存活人数仍高于潜伏阵营胜利阈值
          expect(civilians + 1).toBeGreaterThan(n >= 6 ? 3 : 2);
        }
      }
    }
  });

  it('5 人配置 3 卧底时缩至 2 人，连续投对即可让平民获胜', () => {
    const players = [...PLAYERS, { ...PLAYERS[3]!, id: 'p5', name: '戊' }];
    const host = { playerId: 'p1', isAdmin: true, players, now: 1000 };
    let state = undercoverModule.createInitialState({
      players,
      config: { ...undercoverModule.defaultConfig, undercoverCount: 3 },
      now: 0
    });
    const spies = players.filter((p) => state.rolesByPlayer[p.id]?.role === 'undercover');
    expect(spies).toHaveLength(2);
    for (const spy of spies) {
      if (state.stage === 'vote-result') {
        state = undercoverModule.reduce(state, { type: 'next-round' }, host).state;
      }
      state = undercoverModule.reduce(state, { type: 'start-voting' }, host).state;
      for (const playerId of state.alivePlayerIds) {
        const targetPlayerId =
          playerId === spy.id ? state.alivePlayerIds.find((id) => id !== spy.id) : spy.id;
        state = undercoverModule.reduce(
          state,
          { type: 'submit-vote', payload: { targetPlayerId } },
          { ...host, playerId, isAdmin: playerId === 'p1' }
        ).state;
      }
    }
    expect(state.winner).toBe('civilian');
  });

  it('发词后按玩家视角严格脱敏，仅返回个人词卡', () => {
    const config = undercoverModule.configSchema.parse({
      undercoverCount: 1,
      blankCount: 0
    });
    const state = undercoverModule.createInitialState({
      players: PLAYERS,
      config,
      now: 1000,
      seed: {
        civilianWord: '珍珠奶茶',
        undercoverWord: '芝士奶盖',
        category: '休闲饮品',
        wordOrigin: 'builtin'
      }
    });

    const p1View = undercoverModule.projectState(state, 'p1');
    expect(p1View.kind).toBe('undercover');
    expect(p1View.revealedSummary).toBeUndefined();
    expect(['珍珠奶茶', '芝士奶盖']).toContain(p1View.myWord);

    const words = PLAYERS.map((p) => undercoverModule.projectState(state, p.id).myWord);
    expect(words.filter((w) => w === '芝士奶盖')).toHaveLength(1);
    expect(words.filter((w) => w === '珍珠奶茶')).toHaveLength(3);
  });

  it('投出全部卧底后平民阵营获胜并结算 revealedSummary', () => {
    const config = undercoverModule.configSchema.parse({
      undercoverCount: 1,
      blankCount: 0
    });
    let state = undercoverModule.createInitialState({
      players: PLAYERS,
      config,
      now: 1000,
      seed: {
        civilianWord: '火锅',
        undercoverWord: '麻辣烫',
        category: '日常美食',
        wordOrigin: 'builtin'
      }
    });

    const undercoverId = PLAYERS.find((p) => state.rolesByPlayer[p.id]?.role === 'undercover')!.id;
    const civilians = PLAYERS.filter((p) => p.id !== undercoverId);

    // 房主开启投票
    state = undercoverModule.reduce(
      state,
      { type: 'start-voting' },
      { playerId: 'p1', isAdmin: true, players: PLAYERS, now: 1100 }
    ).state;
    expect(state.stage).toBe('voting');

    // 所有平民投给卧底，卧底投给第一位平民
    for (const c of civilians) {
      const res = undercoverModule.reduce(
        state,
        { type: 'submit-vote', payload: { targetPlayerId: undercoverId } },
        { playerId: c.id, isAdmin: c.isAdmin, players: PLAYERS, now: 1200 }
      );
      state = res.state;
    }

    const finalRes = undercoverModule.reduce(
      state,
      { type: 'submit-vote', payload: { targetPlayerId: civilians[0]!.id } },
      { playerId: undercoverId, isAdmin: undercoverId === 'p1', players: PLAYERS, now: 1300 }
    );

    expect(finalRes.ended).toBe(true);
    expect(finalRes.state.stage).toBe('finished');
    expect(finalRes.state.winner).toBe('civilian');

    const view = undercoverModule.projectState(finalRes.state, 'p1');
    expect(view.revealedSummary?.winner).toBe('civilian');
    expect(view.revealedSummary?.civilianWord).toBe('火锅');
    expect(view.revealedSummary?.undercoverWord).toBe('麻辣烫');
  });
});

describe('首轮延后与发言挑战', () => {
  const host = { playerId: 'p1', isAdmin: true, players: PLAYERS, now: 1 };
  const config = undercoverModule.defaultConfig;
  it.each([3, 4, 12])('%i 人连续延后后每席只发言一次', (n) => {
    const players = Array.from({ length: n }, (_, i) => ({
      ...PLAYERS[1]!,
      id: `p${i + 1}`,
      isAdmin: i === 0
    }));
    let state = undercoverModule.createInitialState({
      players,
      config: { ...config, blankCount: 1 },
      now: 0
    });
    const order = [...state.speakerOrder];
    const delay = (playerId: string) =>
      undercoverModule.reduce(
        state,
        { type: 'delay-speaker' },
        { ...host, players, playerId, isAdmin: playerId === 'p1' }
      ).state;
    expect(delay(order[1]!)).toBe(state);
    for (const id of order) {
      expect(undercoverModule.projectState(state, id).canDelaySpeaker).toBe(true);
      state = delay(id);
      expect(state.speakerOrder.at(-1)).toBe(id);
    }
    for (const id of order) {
      expect(state.speakerOrder[state.currentSpeakerIndex]).toBe(id);
      expect(delay(id)).toBe(state);
      const { speakerTurn } = undercoverModule.projectState(state, host.playerId);
      state = undercoverModule.reduce(
        state,
        { type: 'next-speaker', payload: { speakerTurn } },
        { ...host, players }
      ).state;
    }
    expect(state.currentSpeakerIndex).toBe(n - 1);
    state = { ...state, delayedSpeakerIds: [] };
    expect(delay(order.at(-1)!)).toBe(state);
  });
  it('延后和推进只有先到者生效，双击及全员延后后重放旧推进均不跳人', () => {
    const state = undercoverModule.createInitialState({ players: PLAYERS, config, now: 0 });
    const [first, second] = state.speakerOrder;
    const speaker = { ...host, playerId: first!, isAdmin: first === host.playerId };
    const payload = {
      speakerTurn: undercoverModule.projectState(state, host.playerId).speakerTurn
    };
    expect(payload.speakerTurn).toBeTruthy();
    const next = { type: 'next-speaker', payload } as const;
    const delay = { type: 'delay-speaker', payload } as const;
    const advanced = undercoverModule.reduce(state, next, host).state;
    expect(advanced.speakerOrder[advanced.currentSpeakerIndex]).toBe(second);
    expect(undercoverModule.reduce(advanced, next, host).state).toBe(advanced);
    expect(undercoverModule.reduce(advanced, delay, speaker).state).toBe(advanced);
    let delayed = undercoverModule.reduce(state, delay, speaker).state;
    expect(delayed.speakerOrder[0]).toBe(second);
    expect(undercoverModule.reduce(delayed, next, host).state).toBe(delayed);
    for (const playerId of state.speakerOrder.slice(1)) {
      delayed = undercoverModule.reduce(
        delayed,
        { type: 'delay-speaker' },
        { ...host, playerId }
      ).state;
    }
    expect(delayed.speakerOrder).toEqual(state.speakerOrder);
    expect(undercoverModule.reduce(delayed, next, host).state).toBe(delayed);
  });
  it('首轮延后前兼容旧推进，延后后要求房主用最新发言标识推进', () => {
    const state = undercoverModule.createInitialState({ players: PLAYERS, config, now: 0 });
    const legacy = { type: 'next-speaker' } as const;
    expect(undercoverModule.reduce(state, legacy, host).state.currentSpeakerIndex).toBe(1);
    const delayed = undercoverModule.reduce(
      state,
      { type: 'delay-speaker' },
      { ...host, playerId: state.speakerOrder[0]! }
    ).state;
    const rejected = undercoverModule.reduce(delayed, legacy, host);
    expect(rejected.state).toBe(delayed);
    expect(rejected.toast?.message).toContain('刷新');
    const { speakerTurn } = undercoverModule.projectState(delayed, host.playerId);
    const advanced = undercoverModule.reduce(
      delayed,
      { ...legacy, payload: { speakerTurn } },
      host
    );
    expect(advanced.state.currentSpeakerIndex).toBe(1);
    expect(undercoverModule.reduce(advanced.state, legacy, host).state).toBe(advanced.state);
  });
  it('旧状态缺少发言字段时仍能投影、延后和开启挑战', () => {
    const state = undercoverModule.createInitialState({ players: PLAYERS, config, now: 0 });
    for (const key of ['currentChallenge', 'challengeHistory', 'delayedSpeakerIds'])
      Reflect.deleteProperty(state, key);
    const playerId = state.speakerOrder[0]!;
    expect(undercoverModule.projectState(state, playerId)).toMatchObject({
      currentChallenge: null,
      canDelaySpeaker: true
    });
    const delayed = undercoverModule.reduce(
      state,
      { type: 'delay-speaker' },
      { ...host, playerId }
    ).state;
    expect(delayed.delayedSpeakerIds).toEqual([playerId]);
    const enabled = undercoverModule.reduce(
      delayed,
      { type: 'set-speaking-challenge', payload: { enabled: true } },
      host
    ).state;
    expect(enabled.currentChallenge).toBeTruthy();
  });
  it('关闭不消耗卡，重开与换卡均避开最近六张，越权无效', () => {
    let state = undercoverModule.createInitialState({
      players: PLAYERS,
      config: { ...config, speakingChallenge: false },
      now: 0
    });
    expect(state.currentChallenge).toBeNull();
    const change = { type: 'change-speaking-challenge' } as const;
    state = undercoverModule.reduce(
      state,
      { type: 'set-speaking-challenge', payload: { enabled: true } },
      host
    ).state;
    expect(undercoverModule.reduce(state, change, { ...host, isAdmin: false }).state).toBe(state);
    const drawn = [state.currentChallenge!];
    for (let i = 0; i < 20; i++) {
      const recent = drawn.slice(-6);
      if (i === 10) {
        state = undercoverModule.reduce(
          state,
          { type: 'set-speaking-challenge', payload: { enabled: false } },
          host
        ).state;
        expect(state.challengeHistory).toEqual(recent);
        state = undercoverModule.reduce(
          state,
          { type: 'set-speaking-challenge', payload: { enabled: true } },
          host
        ).state;
      } else {
        state = undercoverModule.reduce(state, change, host).state;
      }
      expect(state.currentChallenge).toBeTruthy();
      expect(recent).not.toContain(state.currentChallenge);
      drawn.push(state.currentChallenge!);
      expect(state.challengeHistory).toEqual(drawn.slice(-6));
    }
    const previous = drawn.slice(-6);
    state = undercoverModule.createInitialState({
      players: PLAYERS,
      config,
      now: 2,
      seed: { recentChallenges: previous }
    });
    expect(previous).not.toContain(state.currentChallenge);
    state = undercoverModule.reduce(
      state,
      { type: 'set-speaking-challenge', payload: { enabled: false } },
      host
    ).state;
    expect(state.currentChallenge).toBeNull();
    expect(undercoverModule.reduce(state, change, host).state).toBe(state);
  });
  it('主动开投后不能延后或换卡，次轮只排存活者', () => {
    let state = undercoverModule.createInitialState({ players: PLAYERS, config, now: 0 });
    const first = state.currentChallenge;
    const targetPlayerId = state.alivePlayerIds.find(
      (id) => state.rolesByPlayer[id]!.role === 'civilian' && id !== 'p1'
    )!;
    const delayedSpeakerId = state.speakerOrder[state.currentSpeakerIndex]!;
    state = undercoverModule.reduce(
      state,
      { type: 'delay-speaker' },
      { ...host, playerId: delayedSpeakerId }
    ).state;
    expect(state.delayedSpeakerIds).toContain(delayedSpeakerId);
    state = undercoverModule.reduce(state, { type: 'start-voting' }, host).state;
    expect(undercoverModule.reduce(state, { type: 'change-speaking-challenge' }, host).state).toBe(
      state
    );
    expect(
      undercoverModule.reduce(
        state,
        { type: 'delay-speaker' },
        { ...host, playerId: state.speakerOrder[0]! }
      ).state
    ).toBe(state);
    state = undercoverModule.reduce(
      state,
      { type: 'submit-vote', payload: { targetPlayerId } },
      host
    ).state;
    state = undercoverModule.reduce(state, { type: 'finalize-voting' }, host).state;
    state = undercoverModule.reduce(state, { type: 'next-round' }, host).state;
    expect(state.round).toBe(2);
    expect(state.currentChallenge).not.toBe(first);
    expect(state.speakerOrder).not.toContain(targetPlayerId);
    expect(new Set(state.speakerOrder)).toEqual(new Set(state.alivePlayerIds));
    expect(state.delayedSpeakerIds).toEqual([]);
    expect(undercoverModule.projectState(state, state.speakerOrder[0]!).canDelaySpeaker).toBe(
      false
    );
  });
});
