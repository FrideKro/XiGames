import { describe, expect, it } from 'vitest';
import type { GamePlayerSeed } from '@xigames/shared';
import { desireMatchModule } from './index.js';

const DUO_PLAYERS: GamePlayerSeed[] = [
  { id: 'p1', name: '小夏', avatar: '🌸', isAdmin: true },
  { id: 'p2', name: '阿林', avatar: '🌙', isAdmin: false }
];

describe('desire-match（双盲欲望单）游戏引擎', () => {
  it('双端联机模式：严格双盲防偷看、禁区静默屏蔽与共振分级揭晓', () => {
    let state = desireMatchModule.createInitialState({
      players: DUO_PLAYERS,
      config: {
        playMode: 'online',
        scene: 'both',
        maxTemperature: 'intimate',
        theme: 'all',
        cardCount: 10,
        curiosityChips: 2
      },
      now: 1000
    });

    expect(state.stage).toBe('consent');
    expect(state.playMode).toBe('online');

    // p1 屏蔽 kissing，p2 屏蔽 roleplay，互相看不到对方勾选的标签
    state = desireMatchModule.reduce(
      state,
      { type: 'toggle-boundary', payload: { tag: 'kissing' } },
      { playerId: 'p1', isAdmin: true, players: DUO_PLAYERS, now: 1100 }
    ).state;
    state = desireMatchModule.reduce(
      state,
      { type: 'toggle-boundary', payload: { tag: 'roleplay' } },
      { playerId: 'p2', isAdmin: false, players: DUO_PLAYERS, now: 1200 }
    ).state;

    const p1ConsentView = desireMatchModule.projectState(state, 'p1');
    const p2ConsentView = desireMatchModule.projectState(state, 'p2');
    expect(p1ConsentView.myBoundaries).toEqual(['kissing']);
    expect(p2ConsentView.myBoundaries).toEqual(['roleplay']);
    expect(p1ConsentView.mergedBoundaryCount).toBe(2);

    // 双方确认共识后进入 swiping，且牌堆不包含任何 kissing 或 roleplay 标签的卡
    state = desireMatchModule.reduce(
      state,
      { type: 'confirm-consent' },
      { playerId: 'p1', isAdmin: true, players: DUO_PLAYERS, now: 1300 }
    ).state;
    expect(state.stage).toBe('consent');

    state = desireMatchModule.reduce(
      state,
      { type: 'confirm-consent' },
      { playerId: 'p2', isAdmin: false, players: DUO_PLAYERS, now: 1400 }
    ).state;
    expect(state.stage).toBe('swiping');
    for (const card of state.deck) {
      expect(card.boundaryTags ?? []).not.toContain('kissing');
      expect(card.boundaryTags ?? []).not.toContain('roleplay');
    }

    // 构造各种表态组合：
    // [0]: want + want -> strong 共振
    // [1]: want + maybe -> warm 共振
    // [2]: want + skip -> 单方面，绝不揭晓
    // [3]: maybe + maybe -> 双方观望，不揭晓
    // 其余: skip + skip
    const deck = state.deck;
    expect(deck.length).toBeGreaterThanOrEqual(4);

    for (let i = 0; i < deck.length; i += 1) {
      const cardId = deck[i]!.id;
      const p1Choice = i <= 2 ? 'want' : i === 3 ? 'maybe' : 'skip';
      state = desireMatchModule.reduce(
        state,
        { type: 'submit-choice', payload: { cardId, choice: p1Choice } },
        { playerId: 'p1', isAdmin: true, players: DUO_PLAYERS, now: 2000 + i }
      ).state;
    }

    // p1 完成全部表态后，p2 视角下看不到 p1 的任何单卡表态，只能看到进度
    const p2MidView = desireMatchModule.projectState(state, 'p2');
    const outsiderMidView = desireMatchModule.projectState(state, 'outsider');
    expect(p2MidView.stage).toBe('swiping');
    expect(p2MidView.progress.bottom.done).toBe(true);
    expect(p2MidView.myChoices).toEqual({});
    expect(p2MidView.resonances).toEqual([]);
    expect(outsiderMidView.myChoices).toEqual({});

    // p2 提交表态
    for (let i = 0; i < deck.length; i += 1) {
      const cardId = deck[i]!.id;
      const p2Choice = i === 0 ? 'want' : i === 1 || i === 3 ? 'maybe' : 'skip';
      state = desireMatchModule.reduce(
        state,
        { type: 'submit-choice', payload: { cardId, choice: p2Choice } },
        { playerId: 'p2', isAdmin: false, players: DUO_PLAYERS, now: 3000 + i }
      ).state;
    }

    expect(state.stage).toBe('reveal');

    // 校验双盲保护：仅揭晓 deck[0] (strong) 和 deck[1] (warm)，单方面 deck[2] 绝不出现
    const revealView = desireMatchModule.projectState(state, 'p1');
    expect(revealView.resonances.map((r) => r.card.id)).toEqual([deck[0]!.id, deck[1]!.id]);
    expect(revealView.resonances[0]!.level).toBe('strong');
    expect(revealView.resonances[1]!.level).toBe('warm');
    expect(revealView.resonances.some((r) => r.card.id === deck[2]!.id)).toBe(false);

    // 好奇信号筹码探查
    const targetCategory = deck[0]!.category;
    const chipRes = desireMatchModule.reduce(
      state,
      { type: 'use-curiosity-chip', payload: { category: targetCategory } },
      { playerId: 'p1', isAdmin: true, players: DUO_PLAYERS, now: 4000 }
    );
    state = chipRes.state;
    expect(state.curiosityChipsLeft.bottom).toBe(1);
    const p1AfterChip = desireMatchModule.projectState(state, 'p1');
    expect(p1AfterChip.myCuriosityPeeks.length).toBe(1);
    expect(p1AfterChip.myCuriosityPeeks[0]!.matchCount).toBeGreaterThanOrEqual(1);

    // 抽取今晚行动盲盒并标记已兑现
    state = desireMatchModule.reduce(
      state,
      { type: 'draw-blind-box' },
      { playerId: 'p1', isAdmin: true, players: DUO_PLAYERS, now: 4100 }
    ).state;
    expect(state.blindBoxCardId).toBeTruthy();

    state = desireMatchModule.reduce(
      state,
      { type: 'redeem-blind-box' },
      { playerId: 'p1', isAdmin: true, players: DUO_PLAYERS, now: 4200 }
    ).state;
    expect(state.redeemedCardIds).toContain(state.blindBoxCardId);

    // 结束并生成对局记录
    const endRes = desireMatchModule.reduce(
      state,
      { type: 'finish-session' },
      { playerId: 'p1', isAdmin: true, players: DUO_PLAYERS, now: 4300 }
    );
    expect(endRes.ended).toBe(true);
    const summary = desireMatchModule.extractRecordSummary?.(endRes.state, DUO_PLAYERS);
    expect(summary?.winnerSummary).toContain('2 项双向共振');
  });

  it('单机轮流持机（pass）模式：自动插入防偷看交机屏，且 online 场景过滤纯线下卡', () => {
    const soloPlayer = [DUO_PLAYERS[0]!];
    let state = desireMatchModule.createInitialState({
      players: soloPlayer,
      config: {
        playMode: 'auto',
        scene: 'online',
        maxTemperature: 'flirt',
        theme: 'all',
        cardCount: 8,
        curiosityChips: 1
      },
      now: 2000
    });

    expect(state.playMode).toBe('pass');
    // 单机模式不传 seatId 一次长按确认双方共识
    state = desireMatchModule.reduce(
      state,
      { type: 'confirm-consent' },
      { playerId: 'p1', isAdmin: true, players: soloPlayer, now: 2100 }
    ).state;
    expect(state.stage).toBe('swiping');
    for (const card of state.deck) {
      expect(card.scene).not.toBe('offline');
    }

    // bottom 完成全部表态后自动切到 handoff
    for (const card of state.deck) {
      state = desireMatchModule.reduce(
        state,
        { type: 'submit-choice', payload: { cardId: card.id, choice: 'want' } },
        { playerId: 'p1', isAdmin: true, players: soloPlayer, now: 2200 }
      ).state;
    }
    expect(state.stage).toBe('handoff');
    expect(state.activePassSeat).toBe('top');

    // 交机屏下不应暴露 bottom 的选择
    const handoffView = desireMatchModule.projectState(state, 'p1');
    expect(handoffView.myChoices).toEqual({});

    state = desireMatchModule.reduce(
      state,
      { type: 'confirm-handoff' },
      { playerId: 'p1', isAdmin: true, players: soloPlayer, now: 2300 }
    ).state;
    expect(state.stage).toBe('swiping');

    for (const card of state.deck) {
      state = desireMatchModule.reduce(
        state,
        { type: 'submit-choice', payload: { cardId: card.id, choice: 'want' } },
        { playerId: 'p1', isAdmin: true, players: soloPlayer, now: 2400 }
      ).state;
    }
    expect(state.stage).toBe('reveal');
    const revealView = desireMatchModule.projectState(state, 'p1');
    expect(revealView.resonances.length).toBe(state.deck.length);
  });
});
