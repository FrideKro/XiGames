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

describe('秘密狩猎与悬赏', () => {
  function hunterOfP2(state: TabooHeadServerState) {
    return state.playerOrder.find((id) => state.huntTargets[id] === 'p2')!;
  }

  function expectPrivateRing(state: TabooHeadServerState) {
    const alive = state.playerOrder.filter((id) => !state.players[id]!.eliminated);
    const visited = new Set<string>();
    let cursor = alive[0]!;
    for (const id of alive) {
      visited.add(cursor);
      cursor = state.huntTargets[cursor]!;
      const target = state.huntTargets[id]!;
      const view = tabooHeadModule.projectState(state, id);
      expect(view.myTargetId).toBe(target);
      expect(view.players[target]!.currentCard).toEqual(state.players[target]!.currentCard);
      expect(view.mySlot.currentCard).toBeNull();
      const serialized = JSON.stringify(view);
      expect(serialized).not.toContain(state.players[id]!.currentCard!.content);
      expect(serialized).not.toContain('huntTargets');
      expect(JSON.stringify(view.players)).not.toContain('TargetId');
    }
    expect(visited).toEqual(new Set(alive));
    expect(cursor).toBe(alive[0]);
    const outsider = tabooHeadModule.projectState(state, 'outsider');
    expect(outsider.myTargetId).toBeNull();
    expect(outsider).not.toHaveProperty('huntTargets');
  }

  it('旧配置默认关闭，开启后多人只看到自己的任务，所有席位构成单环', () => {
    expect(tabooHeadModule.defaultConfig.hunting).toBe(false);
    expect(tabooHeadModule.configSchema.parse({}).hunting).toBe(false);
    expect(tabooHeadModule.configSchema.safeParse({ hunting: 'true' }).success).toBe(false);
    expect(tabooHeadModule.projectState(start(), 'p1').myTargetId).toBeNull();
    const players = Array.from({ length: 8 }, (_, i) => ({ ...PLAYERS[1]!, id: `p${i + 1}` }));
    const config = tabooHeadModule.configSchema.parse({ hunting: true });
    expectPrivateRing(tabooHeadModule.createInitialState({ players, config, now: 1000 }));
  });

  it('经典指认中目标自首仅给基础抓人分，未决投影不暴露悬赏', () => {
    const initial = start({ mode: 'classic', hunting: true, lives: 2 });
    const hunter = hunterOfP2(initial);
    const pending = act(initial, hunter, accuse(initial));
    const view = tabooHeadModule.projectState(pending, 'p2');
    expect(view.activeAccusation).not.toHaveProperty('bounty');
    const hit = act(pending, 'p2', confess(pending));
    expect(hit.players[hunter]!.score).toBe(2);
    expect(hunterOfP2(hit)).not.toBe(hunter);
  });

  it('经典狩猎也强制校验局、卡片和指认版本', () => {
    const initial = start({ mode: 'classic', hunting: true });
    const { matchId } = initial;
    const targetPlayerId = 'p2';
    const { cardVersion } = accuse(initial).payload;
    for (const type of ['accuse', 'replace-card'] as const) {
      for (const payload of [
        { matchId, targetPlayerId },
        { cardVersion, targetPlayerId }
      ]) {
        expect(act(initial, 'p1', { type, payload })).toBe(initial);
      }
    }
    for (const payload of [{ matchId }, { cardVersion }]) {
      expect(act(initial, 'p2', { type: 'self-confess', payload })).toBe(initial);
    }
    expect(act(initial, 'p1', { type: 'end-game' })).toBe(initial);
    const pending = act(initial, 'p1', accuse(initial));
    expect(pending.activeAccusation).not.toBeNull();
    for (const action of [
      { type: 'vote-accusation', payload: { matchId, vote: 'approve' } },
      { type: 'cancel-accusation', payload: { matchId } },
      { type: 'host-resolve-accusation', payload: { matchId, approve: true } }
    ] satisfies TabooHeadAction[]) {
      expect(act(pending, action.type === 'vote-accusation' ? 'p3' : 'p1', action)).toBe(pending);
    }
  });

  it('双人确认后刷新任务，连续抓同一人只按当次任务发赏，猎人跟票无赏', () => {
    const initial = start({ hunting: true, confirmRule: 'two' });
    const hunter = hunterOfP2(initial);
    const voter = hunter === 'p1' ? 'p3' : 'p1';
    const first = act(initial, hunter, accuse(initial));
    expect(first.players[hunter]!.score).toBe(0);
    const hit = act(first, voter, approve(first));
    expect(hit.players[hunter]).toMatchObject({ score: 4, catchesCount: 1 });
    expect(hit.players[voter]!.score).toBe(0);
    expectPrivateRing(hit);
    expect(hunterOfP2(hit)).toBe(voter);
    expect(act(hit, hunter, accuse(initial))).toBe(hit);
    const second = act(hit, hunter, accuse(hit));
    expect(act(second, voter, approve(first))).toBe(second);
    const next = act(second, voter, approve(second));
    expect(next.players[hunter]).toMatchObject({ score: 6, catchesCount: 2 });
    expect(next.players[voter]!.score).toBe(0);
    expect(next.players.p2!.score).toBe(-2);
    expect(hunterOfP2(next)).toBe(hunter);
    expect(act(next, voter, approve(second))).toBe(next);
  });

  it('房主换其他人的卡后仍按指认时的任务裁定，换目标卡则旧裁定失效', () => {
    const initial = start({ hunting: true, confirmRule: 'host' });
    const hunter = hunterOfP2(initial);
    const pending = act(initial, hunter, accuse(initial));
    const resolve = {
      type: 'host-resolve-accusation',
      payload: { ...approve(pending).payload, approve: true }
    } as const;
    const replaced = act(pending, 'p1', { type: 'replace-card', payload: accuse(pending).payload });
    expect(replaced.activeAccusation).toBeNull();
    expect(hunterOfP2(replaced)).not.toBe(hunter);
    expect(act(replaced, 'p1', resolve)).toBe(replaced);
    expect(replaced.players[hunter]!.score).toBe(0);
    const refreshed = act(pending, 'p1', {
      type: 'replace-card',
      payload: {
        matchId: pending.matchId,
        targetPlayerId: 'p3',
        cardVersion: pending.players.p3!.cardVersion
      }
    });
    expectPrivateRing(refreshed);
    expect(hunterOfP2(refreshed)).not.toBe(hunter);
    const hit = act(refreshed, 'p1', resolve);
    expect(hit.players[hunter]!.score).toBe(4);
    expect(act(hit, 'p1', resolve)).toBe(hit);
  });

  it('房主驳回不发赏，畅玩连续自首换卡每次重排且不泄露回流的本人卡面', () => {
    const initial = start({ hunting: true, confirmRule: 'host' });
    const hunter = hunterOfP2(initial);
    const pending = act(initial, hunter, accuse(initial));
    let state = act(pending, 'p1', {
      type: 'host-resolve-accusation',
      payload: {
        matchId: pending.matchId,
        accusationId: pending.activeAccusation!.id,
        approve: false
      }
    });
    expect(state.activeAccusation).toBeNull();
    expect(state.players[hunter]!.score).toBe(0);
    for (let i = 0; i < 10; i++) {
      const current = hunterOfP2(state);
      const accusation = act(state, current, accuse(state));
      state = act(accusation, 'p2', confess(accusation));
      expect(state.activeAccusation).toBeNull();
      expect(state.players[current]!.score).toBe(0);
      expect(state.players.p2!.score).toBe(-i - 1);
      expect(hunterOfP2(state)).not.toBe(current);
      expectPrivateRing(state);
    }
  });

  it('三人淘汰后仅存活者互猎，经典自然结束由最后幸存者击败高分出局者', () => {
    let state = start({ mode: 'classic', hunting: true, lives: 2 });
    const hunter = hunterOfP2(state);
    const survivor = hunter === 'p1' ? 'p3' : 'p1';
    for (let i = 0; i < 2; i++) {
      const pending = act(state, hunter, accuse(state));
      state = act(pending, survivor, approve(pending));
    }
    expect(state.players.p2!.eliminated).toBe(true);
    expect(tabooHeadModule.projectState(state, 'p2').myTargetId).toBeNull();
    expectPrivateRing(state);
    const payload = { matchId: state.matchId, cardVersion: state.players[hunter]!.cardVersion };
    expect(
      act(state, 'p2', { type: 'accuse', payload: { ...payload, targetPlayerId: hunter } })
    ).toBe(state);
    const lastLife = act(state, hunter, { type: 'self-confess', payload });
    const ended = act(lastLife, hunter, {
      type: 'self-confess',
      payload: { ...payload, cardVersion: lastLife.players[hunter]!.cardVersion }
    });
    expect(ended.stage).toBe('finished');
    expect(ended.players[hunter]!.score).toBeGreaterThan(ended.players[survivor]!.score);
    expect(ended.winnerIds).toEqual([survivor]);
  });
});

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

describe('反猜自救', () => {
  function confirm(state = start({ rescue: true, hunting: true })) {
    const hunter = state.playerOrder.find((id) => state.huntTargets[id] === 'p2')!;
    const accused = act(state, hunter, accuse(state));
    const pending = act(accused, hunter === 'p1' ? 'p3' : 'p1', approve(accused));
    const { id, deadline } = pending.pendingRescue!;
    const payload = { matchId: state.matchId, accusationId: id, deadline };
    return { pending, hunter, payload };
  }
  it('经典狩猎局反猜成功后回收旧卡，事件行数与提示不泄露当前卡面', () => {
    let state = start({ mode: 'classic', rescue: true, hunting: true, lives: 3 });
    const first = state.players.p2!.currentCard;
    for (let round = 0; round < 3; round++) {
      const { pending, payload } = confirm(state);
      const submitted = act(pending, 'p2', { type: 'rescue-guess', payload });
      const result = tabooHeadModule.reduce(
        submitted,
        { type: 'rescue-judge', payload: { ...payload, correct: round === 2 } },
        { players: PLAYERS, playerId: 'p1', isAdmin: true, now: 2100 }
      );
      expect(result.toast?.message).not.toContain('卡面');
      state = result.state;
    }
    expect(state.players.p2!.currentCard).toBe(first);
    const { pending } = confirm(state);
    for (const viewer of PLAYERS) {
      const view = tabooHeadModule.projectState(pending, viewer.id);
      expect(view.events).toHaveLength(3);
      expect(JSON.stringify(view.events)).not.toContain('卡面');
      expect(view.players.p2!.triggeredCards).toEqual([]);
    }
    expect(JSON.stringify(tabooHeadModule.projectState(pending, 'p2'))).not.toContain('卡面2');
  });
  it('反猜期间保密，口述仅能提交一次，裁定正确只给基础分', () => {
    const { pending, hunter, payload } = confirm();
    expect(payload.deadline).toBe(32000);
    expect(pending.eventCount).toBe(0);
    expect(JSON.stringify(tabooHeadModule.projectState(pending, 'p2'))).not.toContain('卡面2');
    const guess = { type: 'rescue-guess', payload } as const;
    const judge = { type: 'rescue-judge', payload: { ...payload, correct: true } } as const;
    expect(act(pending, 'p1', judge)).toBe(pending);
    const submitted = act(pending, 'p2', guess);
    expect(act(submitted, 'p2', guess)).toBe(submitted);
    expect(act(submitted, 'p3', judge)).toBe(submitted);
    expect(act(submitted, 'p2', { type: 'rescue-pass', payload })).toBe(submitted);
    const saved = act(submitted, 'p1', judge);
    expect(saved.players[hunter]!.score).toBe(2);
    expect(saved.players.p2).toMatchObject({ score: 0, cardVersion: 1 });
    expect(act(saved, 'p1', judge)).toBe(saved);
  });
  it('定时器绑定对局、指认与截止时间，提前或迟到的旧回调无效', () => {
    const { pending, hunter, payload } = confirm();
    const timer = { type: 'timeout-rescue', payload } as const;
    expect(act(pending, 'p1', timer, payload.deadline - 1)).toBe(pending);
    for (const invalid of [{ matchId: 'old' }, { accusationId: 'old' }, { deadline: 123 }])
      expect(
        act(pending, 'p1', { ...timer, payload: { ...payload, ...invalid } }, payload.deadline)
      ).toBe(pending);
    const expired = act(pending, 'p1', timer, payload.deadline);
    expect(expired.players[hunter]!.score).toBe(4);
    expect(expired.players.p2).toMatchObject({ score: -1, cardVersion: 1 });
    for (const state of [
      expired,
      confirm(expired).pending,
      confirm().pending,
      act(pending, 'p1', end(pending))
    ])
      expect(act(state, 'p1', timer, payload.deadline)).toBe(state);
  });
  it('总限时与反猜同时结束时取消未决流程，不换卡、不发赏', () => {
    const { pending, payload } = confirm();
    const finished = act(
      { ...pending, endsAt: payload.deadline },
      'p2',
      { type: 'rescue-pass', payload },
      payload.deadline
    );
    expect(finished.stage).toBe('finished');
    expect(finished.pendingRescue).toBeNull();
    expect(finished.eventCount).toBe(0);
    expect(finished.winnerIds).toHaveLength(3);
  });
  it('指定对象被淘汰后恢复普通卡，原陷阱的指认版本失效', () => {
    const state = start({ mode: 'classic', traps: true });
    const slot = state.players.p3!;
    slot.currentCard = {
      ...slot.baseCard!,
      trap: '指定对象',
      subjectId: 'p2',
      content: '向乙提问'
    };
    const next = act(state, 'p2', confess(state));
    expect(next.players.p3!.currentCard).toEqual(slot.baseCard);
    expect(next.players.p3!.cardVersion).toBe(1);
    expect(
      act(next, 'p1', {
        type: 'accuse',
        payload: { targetPlayerId: 'p3', matchId: state.matchId, cardVersion: 0 }
      })
    ).toBe(next);
  });
});
