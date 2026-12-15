import { describe, expect, it } from 'vitest';
import type { GamePlayerSeed } from '@xigames/shared';
import {
  tabooHeadModule,
  type TabooHeadConfig,
  type TabooHeadAction,
  type TabooHeadServerState
} from './index.js';

const PLAYERS: GamePlayerSeed[] = [
  { id: 'p1', name: '甲', avatar: '🦊', isAdmin: true },
  { id: 'p2', name: '乙', avatar: '🐼', isAdmin: false },
  { id: 'p3', name: '丙', avatar: '🐸', isAdmin: false }
];

describe('tabooHeadModule', () => {
  it('参与者看不到自己卡面但可看他人卡面，非参与者看不到任何人的当前禁忌卡', () => {
    const state = tabooHeadModule.createInitialState({
      players: PLAYERS,
      config: tabooHeadModule.defaultConfig,
      now: 1000
    });

    const p1View = tabooHeadModule.projectState(state, 'p1');
    expect(p1View.mySlot.currentCard).toBeNull();
    expect(p1View.players.p2?.currentCard).not.toBeNull();

    const outsiderView = tabooHeadModule.projectState(state, 'outsider');
    for (const slot of Object.values(outsiderView.players)) {
      expect(slot.currentCard).toBeNull();
    }
  });
});

function start(options: Partial<TabooHeadConfig> = {}) {
  return tabooHeadModule.createInitialState({
    players: PLAYERS,
    now: 1000,
    config: { ...tabooHeadModule.defaultConfig, mode: 'points', ...options },
    seed: {
      origin: 'builtin',
      cards: [1, 2, 3, 4, 4, 5].map((n) => ({
        id: `id${n}`,
        content: `卡面${n}`,
        kind: 'word',
        scene: 'dinner',
        origin: 'builtin'
      }))
    }
  });
}
function act(state: TabooHeadServerState, playerId: string, action: TabooHeadAction, now = 2000) {
  return tabooHeadModule.reduce(state, action, {
    playerId,
    players: PLAYERS,
    now,
    isAdmin: playerId === 'p1'
  }).state;
}
const accuse = (state: TabooHeadServerState) =>
  ({
    type: 'accuse',
    payload: {
      matchId: state.matchId,
      targetPlayerId: 'p2',
      cardVersion: state.players.p2!.cardVersion
    }
  }) as const;
const approve = (state: TabooHeadServerState) =>
  ({
    type: 'vote-accusation',
    payload: { matchId: state.matchId, vote: 'approve', accusationId: state.activeAccusation!.id }
  }) as const;
const confess = (state: TabooHeadServerState) =>
  ({
    type: 'self-confess',
    payload: { matchId: state.matchId, cardVersion: state.players.p2!.cardVersion }
  }) as const;
const end = (state: TabooHeadServerState) =>
  ({ type: 'end-game', payload: { matchId: state.matchId } }) as const;

describe('积分畅玩', () => {
  it('旧配置保持经典，抓中、存活和结算奖励不变', () => {
    const config = tabooHeadModule.configSchema.parse({ lives: 1 });
    expect(config.mode).toBe('classic');
    const pending = act(start(config), 'p1', { type: 'accuse', payload: { targetPlayerId: 'p2' } });
    const state = act(pending, 'p3', { type: 'vote-accusation', payload: { vote: 'approve' } });
    expect(state.players.p2?.eliminated).toBe(true);
    expect(act(state, 'p1', { type: 'end-game' }).players.p1?.score).toBe(7);
    expect(start().endsAt).toBeNull();
    expect(tabooHeadModule.configSchema.safeParse({ durationMinutes: '20' }).success).toBe(false);
  });
  it('确认只奖励发起人，重复及过期投票无效，指认中自首只扣本人', () => {
    const initial = start();
    const pending = act(initial, 'p1', accuse(initial));
    const hit = act(pending, 'p3', approve(pending));
    expect(hit.players.p1).toMatchObject({ score: 2, catchesCount: 1 });
    expect(hit.players.p2).toMatchObject({ score: -1, eliminated: false });
    expect(hit.players.p3?.score).toBe(0);
    expect(act(hit, 'p3', approve(pending))).toBe(hit);
    const next = act(hit, 'p1', accuse(hit), 3000);
    expect(act(next, 'p3', approve(pending))).toBe(next);
    const after = act(next, 'p2', confess(next));
    expect(act(after, 'p2', confess(next))).toBe(after);
    expect(after.players.p1?.score).toBe(2);
    expect(after.players.p2?.score).toBe(-2);
    expect(after.activeAccusation).toBeNull();
  });
  it('重开时即使时间、席位和卡版本相同，也拒绝上局动作及缺少版本的动作', () => {
    const old = start();
    const fresh = start();
    expect(fresh.matchId).not.toBe(old.matchId);
    expect(tabooHeadModule.projectState(fresh, 'p2').matchId).toBe(fresh.matchId);
    for (const stale of [
      confess(old),
      accuse(old),
      end(old),
      {
        type: 'replace-card',
        payload: accuse(old).payload
      },
      { type: 'end-game' },
      { type: 'self-confess', payload: { cardVersion: 0 } },
      { type: 'self-confess', payload: { matchId: fresh.matchId } },
      { type: 'accuse', payload: { matchId: fresh.matchId, targetPlayerId: 'p2' } }
    ] satisfies TabooHeadAction[]) {
      expect(act(fresh, stale.type === 'self-confess' ? 'p2' : 'p1', stale)).toBe(fresh);
    }
    const classic = start({ mode: 'classic' });
    expect(act(classic, 'p2', confess(old))).toBe(classic);
    expect(act(classic, 'p1', end(old))).toBe(classic);
    expect(act(fresh, 'p2', confess(fresh)).players.p2?.score).toBe(-1);
  });
  it('同毫秒撤回再指认，旧跟票不重新发起、也不转投新指认', () => {
    const initial = start();
    const first = act(initial, 'p1', accuse(initial));
    const vote = approve(first);
    const cancel = {
      type: 'cancel-accusation',
      payload: { matchId: first.matchId, accusationId: first.activeAccusation!.id }
    } as const;
    const cancelled = act(first, 'p1', cancel);
    expect(cancelled.activeAccusation).toBeNull();
    expect(act(cancelled, 'p3', vote)).toBe(cancelled);
    const second = act(cancelled, 'p1', accuse(cancelled));
    expect(second.activeAccusation!.id).not.toBe(first.activeAccusation!.id);
    expect(act(second, 'p3', vote)).toBe(second);
    expect(act(second, 'p1', cancel)).toBe(second);
    expect(
      act(second, 'p1', {
        type: 'host-resolve-accusation',
        payload: { ...cancel.payload, approve: true }
      })
    ).toBe(second);
    expect(act(second, 'p3', accuse(second))).toBe(second);
    expect(
      act(second, 'p3', {
        type: 'vote-accusation',
        payload: { matchId: second.matchId, vote: 'approve' }
      })
    ).toBe(second);
    const hit = act(second, 'p3', approve(second));
    expect(hit.players.p1?.score).toBe(2);
    expect(hit.players.p2?.score).toBe(-1);
  });
  it('仅房主裁定时，普通玩家不能裁定或提前结算', () => {
    const initial = start({ confirmRule: 'host' });
    const pending = act(initial, 'p3', accuse(initial));
    const resolve = {
      type: 'host-resolve-accusation',
      payload: {
        matchId: pending.matchId,
        accusationId: pending.activeAccusation!.id,
        approve: true
      }
    } as const;
    expect(act(pending, 'p3', resolve)).toBe(pending);
    expect(act(pending, 'p3', end(pending))).toBe(pending);
    const after = act(pending, 'p1', resolve);
    expect(after.players.p3?.score).toBe(2);
    expect(after.players.p1?.score).toBe(0);
    expect(after.players.p2?.score).toBe(-1);
  });
  it('连续 100 次触发后仍按离场先后回收、无同卡、隐藏本人历史回流并保留累计', () => {
    let state = start();
    for (let i = 0; i < 100; i++) {
      state = act(state, 'p2', confess(state), 3000 + i);
      const secret = state.players.p2!.currentCard!.content;
      expect(secret).toBe(['卡面4', '卡面5', '卡面2'][i % 3]);
      expect(new Set(Object.values(state.players).map((s) => s.currentCard?.content)).size).toBe(3);
      expect(JSON.stringify(tabooHeadModule.projectState(state, 'p2'))).not.toContain(secret);
    }
    expect(state.events).toHaveLength(40);
    expect(state.eventCount).toBe(100);
    expect(state.players.p2!.triggeredCards).toHaveLength(40);
    expect(state.players.p2).toMatchObject({ score: -100, triggersCount: 100 });
    const ended = act(state, 'p1', end(state));
    expect(tabooHeadModule.projectState(ended, 'p2').mySlot.triggeredCards).toHaveLength(40);
    expect(ended.winnerIds).toEqual(['p1', 'p3']);
    expect(tabooHeadModule.extractRecordSummary?.(ended, PLAYERS)?.result).toMatchObject({
      eventCount: 100,
      mode: 'points'
    });
  });
  it('回收旧卡时所有视角的历史都不删行、不含牌面，结算才揭晓', () => {
    let state = start();
    const firstCard = state.players.p2!.currentCard!;
    for (let i = 1; i <= 3; i++) {
      const result = tabooHeadModule.reduce(state, confess(state), {
        players: PLAYERS,
        playerId: 'p2',
        isAdmin: false,
        now: 2000 + i
      });
      state = result.state;
      expect(result.toast?.message).not.toContain('卡面');
      for (const viewer of ['p1', 'p2', 'p3']) {
        const view = tabooHeadModule.projectState(state, viewer);
        expect(view.events).toHaveLength(i);
        expect(view.events.every((e) => !('cardContent' in e) && !('cardKind' in e))).toBe(true);
        expect(view.players.p2!.triggeredCards).toEqual([]);
        expect(view.mySlot.triggeredCards).toEqual([]);
      }
    }
    expect(state.players.p2!.currentCard).toBe(firstCard);
    expect(tabooHeadModule.projectState(state, 'p1').players.p2?.currentCard).toBe(firstCard);
    const finished = tabooHeadModule.projectState(act(state, 'p1', end(state)), 'p2');
    expect(finished.mySlot.triggeredCards[0]?.card).toBe(firstCard);
    expect(finished.events[2]?.cardContent).toBe(firstCard.content);
  });
  it.each(['action', 'word'] as const)('8 人纯 %s 兜底可换卡且卡面唯一', (cardMode) => {
    const players = Array.from({ length: 8 }, (_, i) => ({ ...PLAYERS[0]!, id: `p${i}` }));
    const before = tabooHeadModule.createInitialState({
      players,
      config: { ...tabooHeadModule.defaultConfig, mode: 'points', cardMode },
      now: 1
    });
    const after = act(before, 'p1', { type: 'replace-card', payload: accuse(before).payload });
    expect(after.players.p2?.currentCard).not.toEqual(before.players.p2?.currentCard);
    expect(new Set(Object.values(after.players).map((s) => s.currentCard?.content)).size).toBe(8);
    expect(after.players.p2?.currentCard?.kind).toBe(cardMode);
  });
  it.each(['15', '30', '60'] as const)(
    '%s 分钟截止时最后一票与定时动作无论先后都只结算一次',
    (durationMinutes) => {
      const initial = start({ durationMinutes });
      const state = act(initial, 'p1', accuse(initial));
      const vote = approve(state);
      const deadline = 1000 + Number(durationMinutes) * 60000;
      expect(state.endsAt).toBe(deadline);
      const timeout = { type: 'timeout-taboo', payload: { expectedEndsAt: deadline } } as const;
      expect(act(state, 'p1', timeout, deadline - 1)).toBe(state);
      expect(
        act(
          state,
          'p1',
          { type: 'timeout-taboo', payload: { expectedEndsAt: deadline + 1 } },
          deadline
        )
      ).toBe(state);
      const voted = act(state, 'p3', vote, deadline - 1);
      expect(act(voted, 'p1', timeout, deadline).players.p1?.score).toBe(2);
      for (const first of [timeout, vote]) {
        const ended = act(state, 'p3', first, deadline);
        expect(ended.activeAccusation).toBeNull();
        expect(ended.winReason).toContain('未决指认已取消');
        expect(ended.winnerIds).toEqual(['p1', 'p2', 'p3']);
        expect(ended.players.p2?.score).toBe(0);
        expect(act(ended, 'p3', vote, deadline)).toBe(ended);
        expect(act(ended, 'p1', timeout, deadline)).toBe(ended);
      }
    }
  );
});
