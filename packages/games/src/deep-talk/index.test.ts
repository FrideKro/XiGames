import { describe, expect, it } from 'vitest';
import type { GamePlayerSeed } from '@xigames/shared';
import { deepTalkModule, BUILTIN_DEEP_TALK_CARDS } from './index.js';

const twoPlayers: GamePlayerSeed[] = [
  { id: 'p1', name: '林晚', avatar: 'ember', isAdmin: true },
  { id: 'p2', name: '陆屿', avatar: 'moon', isAdmin: false }
];

const singlePlayer: GamePlayerSeed[] = [{ id: 'p1', name: '林晚', avatar: 'ember', isAdmin: true }];

describe('deepTalkModule', () => {
  it('内置四档牌堆共 46 张（前三档各 12 张，四档炽热越界 10 张）', () => {
    expect(BUILTIN_DEEP_TALK_CARDS.length).toBe(46);
    expect(BUILTIN_DEEP_TALK_CARDS.filter((c) => c.tier === 'icebreak').length).toBe(12);
    expect(BUILTIN_DEEP_TALK_CARDS.filter((c) => c.tier === 'spark').length).toBe(12);
    expect(BUILTIN_DEEP_TALK_CARDS.filter((c) => c.tier === 'deep').length).toBe(12);
    expect(BUILTIN_DEEP_TALK_CARDS.filter((c) => c.tier === 'heat').length).toBe(10);
  });

  it('线上双人模式开局、翻卡、切换档位、反问卡与心动收藏流程正常', () => {
    const now = 1700000000000;
    let state = deepTalkModule.createInitialState({
      players: twoPlayers,
      config: { ...deepTalkModule.defaultConfig, startTier: 'icebreak' },
      now
    });

    expect(state.resolvedPlayMode).toBe('online');
    expect(state.currentCard?.flipped).toBe(false);
    expect(state.currentCard?.card.tier).toBe('icebreak');

    const ctx = { playerId: 'p1', isAdmin: true, players: twoPlayers, now: now + 1000 };

    // 翻开第一张
    state = deepTalkModule.reduce(state, { type: 'flip-card' }, ctx).state;
    expect(state.currentCard?.flipped).toBe(true);
    expect(state.drawnCount).toBe(1);

    // 标记心动收藏
    state = deepTalkModule.reduce(state, { type: 'toggle-favorite' }, ctx).state;
    expect(state.currentCard?.favorited).toBe(true);

    // 使用反问卡翻转先答人
    expect(state.activeSpeakerIndex).toBe(0);
    state = deepTalkModule.reduce(state, { type: 'use-reverse' }, ctx).state;
    expect(state.activeSpeakerIndex).toBe(1);
    expect(state.currentCard?.reversed).toBe(true);
    expect(state.tokens.reverse).toBe(2);

    // 切换到三档并抽下一张
    state = deepTalkModule.reduce(
      state,
      { type: 'select-tier', payload: { tier: 'deep' } },
      ctx
    ).state;
    expect(state.activeTier).toBe('deep');

    state = deepTalkModule.reduce(
      state,
      { type: 'draw-card', payload: { autoFlip: true } },
      { ...ctx, now: now + 2000 }
    ).state;
    expect(state.currentCard?.card.tier).toBe('deep');
    expect(state.currentCard?.flipped).toBe(true);
    expect(state.history.length).toBe(1);
    expect(state.history[0]?.favorited).toBe(true);

    const viewP2 = deepTalkModule.projectState(state, 'p2');
    expect(viewP2.mySeatIndex).toBe(1);
    expect(viewP2.favoriteCount).toBe(1);
  });

  it('支持跳过券、AI 深挖追问请求与回写、手写卡片插队及局末回顾摘要', () => {
    const now = 1700000000000;
    let state = deepTalkModule.createInitialState({
      players: singlePlayer,
      config: { ...deepTalkModule.defaultConfig, skipTokens: 1, aiFollowupTokens: 2 },
      now
    });

    expect(state.resolvedPlayMode).toBe('shared');
    const ctx = { playerId: 'p1', isAdmin: true, players: singlePlayer, now: now + 1000 };

    // 同屏改名
    state = deepTalkModule.reduce(
      state,
      { type: 'rename-seat', payload: { seatIndex: 1, name: '小周' } },
      ctx
    ).state;
    expect(state.seats[1].name).toBe('小周');

    // 翻开当前卡
    state = deepTalkModule.reduce(state, { type: 'flip-card' }, ctx).state;
    const firstId = state.currentCard!.card.id;

    // 请求 AI 深挖一问并回写
    state = deepTalkModule.reduce(state, { type: 'request-ai-followup' }, ctx).state;
    expect(state.currentCard?.followupLoading).toBe(true);
    expect(state.tokens.aiFollowup).toBe(1);

    state = deepTalkModule.reduce(
      state,
      {
        type: 'apply-ai-followup',
        payload: { cardId: firstId, question: '那你当时有没有偷偷心动？', origin: 'ai' }
      },
      ctx
    ).state;
    expect(state.currentCard?.followupLoading).toBe(false);
    expect(state.currentCard?.followups.length).toBe(1);
    expect(state.currentCard?.followups[0]?.origin).toBe('ai');

    // 手写卡片插入当前档位牌堆顶
    state = deepTalkModule.reduce(
      state,
      {
        type: 'add-custom-card',
        payload: { tier: 'icebreak', prompt: '如果今晚一起看星星，你想听哪首歌' }
      },
      ctx
    ).state;
    expect(state.customCardsCount).toBe(1);

    // 跳过当前卡 -> 应立刻抽到刚手写的卡
    state = deepTalkModule.reduce(state, { type: 'use-skip' }, { ...ctx, now: now + 2000 }).state;
    expect(state.tokens.skip).toBe(0);
    expect(state.skippedCount).toBe(1);
    expect(state.currentCard?.card.source).toBe('custom');
    expect(state.currentCard?.card.prompt).toBe('如果今晚一起看星星，你想听哪首歌');

    // 收藏手写卡并结束本晚篝火
    state = deepTalkModule.reduce(state, { type: 'toggle-favorite' }, ctx).state;
    const finished = deepTalkModule.reduce(
      state,
      { type: 'finish-session' },
      { ...ctx, now: now + 3000 }
    );
    expect(finished.ended).toBe(true);
    expect(finished.state.stage).toBe('finished');

    const summary = deepTalkModule.extractRecordSummary?.(finished.state, singlePlayer);
    expect(summary).not.toBeNull();
    expect(summary?.winnerSummary).toContain('心动收藏 1 张');
  });

  it('未翻面时严格裁剪卡面内容，拦截非参与者与联机改名，并正确统计最高到达档位', () => {
    const now = 1700000000000;
    let state = deepTalkModule.createInitialState({
      players: twoPlayers,
      config: { ...deepTalkModule.defaultConfig, startTier: 'icebreak' },
      now
    });

    // 未翻面时客户端不应看到卡面正文与提示
    const hiddenView = deepTalkModule.projectState(state, 'p1');
    expect(hiddenView.currentCard?.flipped).toBe(false);
    expect(hiddenView.currentCard?.card.prompt).toBe('');
    expect(hiddenView.currentCard?.card.sparkTip).toBe('');
    expect(hiddenView.currentCard?.card.followUpHint).toBe('');
    // 未结束时 extractRecordSummary 返回 null
    expect(deepTalkModule.extractRecordSummary?.(state, twoPlayers)).toBeNull();

    // 非参与者操作被拦截
    const spectatorCtx = {
      playerId: 'outsider',
      isAdmin: false,
      players: twoPlayers,
      now: now + 500
    };
    expect(() => deepTalkModule.reduce(state, { type: 'flip-card' }, spectatorCtx)).toThrow(
      /仅本局参与者/
    );

    const p1Ctx = { playerId: 'p1', isAdmin: true, players: twoPlayers, now: now + 1000 };
    // 联机模式禁止直接改名
    expect(() =>
      deepTalkModule.reduce(
        state,
        { type: 'rename-seat', payload: { seatIndex: 0, name: '新名字' } },
        p1Ctx
      )
    ).toThrow(/仅同屏共享模式/);

    // 翻开 1 张 deep 卡后再切回 icebreak 收尾，最高到达档位应为「深夜交心」
    state = deepTalkModule.reduce(
      state,
      { type: 'select-tier', payload: { tier: 'deep' } },
      p1Ctx
    ).state;
    state = deepTalkModule.reduce(
      state,
      { type: 'draw-card', payload: { autoFlip: true } },
      { ...p1Ctx, now: now + 1500 }
    ).state;
    const revealedView = deepTalkModule.projectState(state, 'p2');
    expect(revealedView.currentCard?.card.prompt.length).toBeGreaterThan(0);

    state = deepTalkModule.reduce(
      state,
      { type: 'select-tier', payload: { tier: 'icebreak' } },
      { ...p1Ctx, now: now + 2000 }
    ).state;
    const ended = deepTalkModule.reduce(
      state,
      { type: 'finish-session' },
      { ...p1Ctx, now: now + 2500 }
    );
    const summary = deepTalkModule.extractRecordSummary?.(ended.state, twoPlayers);
    expect(summary?.topicSummary).toContain('深夜交心');
  });
});
