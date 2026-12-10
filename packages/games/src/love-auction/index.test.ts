import { describe, expect, it } from 'vitest';
import { loveAuctionModule, type LoveAuctionConfig } from './index.js';
import type { GamePlayerSeed } from '@xigames/shared';

const hostPlayer: GamePlayerSeed = {
  id: 'p1',
  name: '阿青',
  avatar: '🦊',
  isAdmin: true
};

const partnerPlayer: GamePlayerSeed = {
  id: 'p2',
  name: '小满',
  avatar: '🐰',
  isAdmin: false
};

function makeConfig(overrides: Partial<LoveAuctionConfig> = {}): LoveAuctionConfig {
  return {
    ...loveAuctionModule.defaultConfig,
    ...overrides
  };
}

describe('loveAuctionModule', () => {
  it('单机上下分屏模式：隐藏未揭晓出价、赢家扣筹码、输家保留实力', () => {
    let state = loveAuctionModule.createInitialState({
      players: [hostPlayer],
      config: makeConfig({ rounds: 4, initialChips: 100, playMode: 'auto' }),
      now: 1000
    });

    expect(state.resolvedPlayMode).toBe('split');
    expect(state.stage).toBe('bidding');
    expect(state.chips.top).toBe(100);
    expect(state.chips.bottom).toBe(100);

    // 单机模式支持重命名座位
    state = loveAuctionModule.reduce(
      state,
      { type: 'rename-seat', payload: { seatId: 'top', name: '小桃' } },
      { playerId: 'p1', isAdmin: true, players: [hostPlayer], now: 1050 }
    ).state;
    expect(state.seats[0].name).toBe('小桃');

    // 下方先锁定出价 30
    state = loveAuctionModule.reduce(
      state,
      { type: 'submit-bid', payload: { seatId: 'bottom', amount: 30 } },
      { playerId: 'p1', isAdmin: true, players: [hostPlayer], now: 1100 }
    ).state;

    // 单机模式下未揭晓时严禁在 projectState 中泄露明文出价
    const snapMid = loveAuctionModule.projectState(state, 'p1');
    expect(snapMid.lockedSeatIds).toEqual(['bottom']);
    expect(snapMid.myBid).toBeNull();

    // 上方锁定出价 45，双方锁定后立刻结算进入 reveal
    state = loveAuctionModule.reduce(
      state,
      { type: 'submit-bid', payload: { seatId: 'top', amount: 45 } },
      { playerId: 'p1', isAdmin: true, players: [hostPlayer], now: 1200 }
    ).state;

    expect(state.stage).toBe('reveal');
    expect(state.lastRoundResult?.winnerSeatId).toBe('top');
    expect(state.lastRoundResult?.winningBid).toBe(45);
    expect(state.lastRoundResult?.outcome).toBe('sold');
    // 赢家扣筹码，输家保留实力不扣筹码
    expect(state.chips.top).toBe(55);
    expect(state.chips.bottom).toBe(100);
    expect(state.wonItems.top).toHaveLength(1);
    expect(state.wonItems.bottom).toHaveLength(0);
  });

  it('双人联机模式：严格视角裁剪防泄密，并支持平局加注博弈', () => {
    const players = [hostPlayer, partnerPlayer];
    let state = loveAuctionModule.createInitialState({
      players,
      config: makeConfig({ rounds: 4, initialChips: 100, playMode: 'auto', tieRule: 'tiebreak' }),
      now: 2000
    });

    expect(state.resolvedPlayMode).toBe('online');

    // p1 (bottom) 出价 25
    state = loveAuctionModule.reduce(
      state,
      { type: 'submit-bid', payload: { amount: 25 } },
      { playerId: 'p1', isAdmin: true, players, now: 2100 }
    ).state;

    const p1Snap = loveAuctionModule.projectState(state, 'p1');
    const p2Snap = loveAuctionModule.projectState(state, 'p2');
    expect(p1Snap.myBid?.amount).toBe(25);
    expect(p2Snap.myBid).toBeNull();
    expect(p2Snap.lockedSeatIds).toEqual(['bottom']);

    // p2 (top) 也出价 25 -> 触发加注博弈 tiebreak
    const tieRes = loveAuctionModule.reduce(
      state,
      { type: 'submit-bid', payload: { amount: 25 } },
      { playerId: 'p2', isAdmin: false, players, now: 2200 }
    );
    state = tieRes.state;
    expect(state.stage).toBe('tiebreak');
    expect(state.tiebreakBaseBids).toEqual({ top: 25, bottom: 25 });
    expect(state.chips.top).toBe(100);
    expect(state.chips.bottom).toBe(100);

    // 加注轮：p1 出 32，p2 出 28 -> p1 胜出并扣除 32
    state = loveAuctionModule.reduce(
      state,
      { type: 'submit-bid', payload: { amount: 32 } },
      { playerId: 'p1', isAdmin: true, players, now: 2300 }
    ).state;
    state = loveAuctionModule.reduce(
      state,
      { type: 'submit-bid', payload: { amount: 28 } },
      { playerId: 'p2', isAdmin: false, players, now: 2400 }
    ).state;

    expect(state.stage).toBe('reveal');
    expect(state.lastRoundResult?.outcome).toBe('sold-tiebreak');
    expect(state.lastRoundResult?.winnerSeatId).toBe('bottom');
    expect(state.lastRoundResult?.winningBid).toBe(32);
    expect(state.chips.bottom).toBe(68);
    expect(state.chips.top).toBe(100);
  });

  it('双 0 流拍、平局流拍、自定义拍品、更换拍品与战绩摘要', () => {
    const players = [hostPlayer, partnerPlayer];
    let state = loveAuctionModule.createInitialState({
      players,
      config: makeConfig({ rounds: 4, initialChips: 60, playMode: 'online', tieRule: 'pass' }),
      now: 3000
    });

    // 加入自定义拍品
    state = loveAuctionModule.reduce(
      state,
      {
        type: 'add-custom-card',
        payload: {
          title: '周末火锅锅底决定权',
          subtitle: '下次吃火锅由赢家全权决定锅底与第一份必点菜',
          category: '专属约定',
          suggestedBid: 30
        }
      },
      { playerId: 'p1', isAdmin: true, players, now: 3010 }
    ).state;
    expect(state.customQueue).toHaveLength(1);

    // 更换拍品应优先抽出自定义拍品
    state = loveAuctionModule.reduce(
      state,
      { type: 'reroll-card' },
      { playerId: 'p1', isAdmin: true, players, now: 3020 }
    ).state;
    expect(state.currentCard.title).toBe('周末火锅锅底决定权');
    expect(state.currentCard.isCustom).toBe(true);

    // 校验超出剩余筹码被拒绝
    expect(() =>
      loveAuctionModule.reduce(
        state,
        { type: 'submit-bid', payload: { amount: 61 } },
        { playerId: 'p1', isAdmin: true, players, now: 3030 }
      )
    ).toThrow(/剩余筹码/);

    // 第 1 轮：双 0 流拍
    state = loveAuctionModule.reduce(
      state,
      { type: 'submit-bid', payload: { amount: 0 } },
      { playerId: 'p1', isAdmin: true, players, now: 3040 }
    ).state;
    state = loveAuctionModule.reduce(
      state,
      { type: 'submit-bid', payload: { amount: 0 } },
      { playerId: 'p2', isAdmin: false, players, now: 3050 }
    ).state;
    expect(state.lastRoundResult?.outcome).toBe('passed-zero');

    // 走完剩余 3 轮直至 finished
    for (let r = 2; r <= 4; r += 1) {
      state = loveAuctionModule.reduce(
        state,
        { type: 'next-round' },
        { playerId: 'p1', isAdmin: true, players, now: 3100 + r * 10 }
      ).state;
      state = loveAuctionModule.reduce(
        state,
        { type: 'submit-bid', payload: { amount: 10 } },
        { playerId: 'p1', isAdmin: true, players, now: 3101 + r * 10 }
      ).state;
      state = loveAuctionModule.reduce(
        state,
        { type: 'submit-bid', payload: { amount: r === 2 ? 10 : 5 } },
        { playerId: 'p2', isAdmin: false, players, now: 3102 + r * 10 }
      ).state;
      if (r === 2) {
        expect(state.lastRoundResult?.outcome).toBe('passed-tie');
      }
    }

    const endRes = loveAuctionModule.reduce(
      state,
      { type: 'next-round' },
      { playerId: 'p1', isAdmin: true, players, now: 3500 }
    );
    expect(endRes.ended).toBe(true);
    expect(endRes.state.stage).toBe('finished');

    const summary = loveAuctionModule.extractRecordSummary?.(endRes.state, players);
    expect(summary).toBeTruthy();
    expect(summary?.result.soldCount).toBe(2);
    expect(summary?.result.passedCount).toBe(2);
  });

  it('拦截非参与者提交出价、更换拍品、添加自定义拍品与改名', () => {
    const state = loveAuctionModule.createInitialState({
      players: [hostPlayer],
      config: makeConfig({ rounds: 4, initialChips: 100, playMode: 'split' }),
      now: 4000
    });
    const spectatorCtx = { playerId: 'outsider', isAdmin: false, players: [hostPlayer], now: 4100 };

    expect(() =>
      loveAuctionModule.reduce(
        state,
        { type: 'submit-bid', payload: { seatId: 'bottom', amount: 10 } },
        spectatorCtx
      )
    ).toThrow(/无法提交出价/);
    expect(() =>
      loveAuctionModule.reduce(
        state,
        { type: 'rename-seat', payload: { seatId: 'top', name: '伪造' } },
        spectatorCtx
      )
    ).toThrow(/仅本局参与者/);
    expect(() =>
      loveAuctionModule.reduce(
        state,
        {
          type: 'add-custom-card',
          payload: { title: '非法拍品', subtitle: '测试旁观者注入' }
        },
        spectatorCtx
      )
    ).toThrow(/仅本局参与者/);
    expect(() => loveAuctionModule.reduce(state, { type: 'reroll-card' }, spectatorCtx)).toThrow(
      /仅本局参与者/
    );
  });
});
