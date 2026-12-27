import { describe, expect, it } from 'vitest';
import type { GamePlayerSeed } from '@xigames/shared';
import { WHO_SAID_IT_PROMPTS, whoSaidItConfigSchema, whoSaidItModule } from './index.js';

function makePlayers(count: number): GamePlayerSeed[] {
  return Array.from({ length: count }, (_, idx) => ({
    id: `p${idx + 1}`,
    name: `玩家${idx + 1}`,
    avatar: '🦊',
    isAdmin: idx === 0
  }));
}

describe('who-said-it module (E06)', () => {
  it('拦截空白与超长输入、支持表情、少于两份答案自动重出题、锁定后不可修改文本', () => {
    const players = makePlayers(4);
    let state = whoSaidItModule.createInitialState({
      players,
      config: whoSaidItConfigSchema.parse({
        theme: 'dinner',
        rounds: 3,
        maxAnswerLength: 20,
        stageTimeLimitSec: 0
      }),
      now: 1000
    });

    // 空白被拒
    const emptyRes = whoSaidItModule.reduce(
      state,
      { type: 'submit-answer', payload: { text: '   ' } },
      { playerId: 'p1', isAdmin: true, players, now: 1050 }
    );
    expect(emptyRes.state.answers.p1).toBeUndefined();

    // 超长被拒
    const longRes = whoSaidItModule.reduce(
      state,
      {
        type: 'submit-answer',
        payload: { text: '这是一条超过二十个字符上限的非常长非常长的测试回答内容' }
      },
      { playerId: 'p1', isAdmin: true, players, now: 1060 }
    );
    expect(longRes.state.answers.p1).toBeUndefined();

    // 仅 1 人提交表情，其余 3 人跳过 => 少于两份有效答案，自动换题重答
    const prompt1 = state.currentPrompt.id;
    state = whoSaidItModule.reduce(
      state,
      { type: 'submit-answer', payload: { text: '🍻喝断片了😂' } },
      { playerId: 'p1', isAdmin: true, players, now: 1100 }
    ).state;
    for (const pid of ['p2', 'p3', 'p4']) {
      state = whoSaidItModule.reduce(
        state,
        { type: 'skip-answer' },
        { playerId: pid, isAdmin: false, players, now: 1150 }
      ).state;
    }
    expect(state.stage).toBe('writing');
    expect(state.currentPrompt.id).not.toBe(prompt1);
    expect(Object.keys(state.answers)).toEqual([]);
  });

  it('重复文本保留独立编号并合并判对同文作者，猜作者期不泄露作者映射，战报不写自由文本', () => {
    const players = makePlayers(4);
    let state = whoSaidItModule.createInitialState({
      players,
      config: whoSaidItConfigSchema.parse({
        theme: 'friends',
        rounds: 3,
        maxAnswerLength: 60,
        stageTimeLimitSec: 0
      }),
      now: 1000
    });

    // p1 和 p2 写完全相同文本，p3 写另一条，p4 跳过
    state = whoSaidItModule.reduce(
      state,
      { type: 'submit-answer', payload: { text: '我先睡了' } },
      { playerId: 'p1', isAdmin: true, players, now: 1100 }
    ).state;
    state = whoSaidItModule.reduce(
      state,
      { type: 'submit-answer', payload: { text: '我先睡了' } },
      { playerId: 'p2', isAdmin: false, players, now: 1120 }
    ).state;
    state = whoSaidItModule.reduce(
      state,
      { type: 'submit-answer', payload: { text: '绝密私房钱' } },
      { playerId: 'p3', isAdmin: false, players, now: 1140 }
    ).state;
    state = whoSaidItModule.reduce(
      state,
      { type: 'skip-answer' },
      { playerId: 'p4', isAdmin: false, players, now: 1160 }
    ).state;

    expect(state.stage).toBe('guessing');
    expect(state.shuffledEntries.length).toBe(3);

    // 锁定后不能修改答案
    const tryEdit = whoSaidItModule.reduce(
      state,
      { type: 'submit-answer', payload: { text: '偷改提示身份' } },
      { playerId: 'p1', isAdmin: true, players, now: 1180 }
    );
    expect(tryEdit.state.answers.p1).toBe('我先睡了');

    // 检查投影：p4 看不到 authorId，只看到 anonId 与文本
    const p4View = whoSaidItModule.projectState(state, 'p4');
    expect(p4View.currentEntry?.anonId).toBe('anon-1');
    expect('authorId' in (p4View.currentEntry ?? {})).toBe(false);
    expect('shuffledEntries' in p4View).toBe(false);

    // 逐条猜作者：p4 对「我先睡了」两条都猜 p1（因为 p1 和 p2 同文，两条都应判 p4 猜对！）
    for (let idx = 0; idx < 3; idx += 1) {
      const entry = state.shuffledEntries[idx]!;
      // 作者本人尝试猜自己的回答应被拒绝
      const selfGuess = whoSaidItModule.reduce(
        state,
        { type: 'submit-guess', payload: { anonId: entry.anonId, targetPlayerId: 'p4' } },
        {
          playerId: entry.authorId,
          isAdmin: entry.authorId === 'p1',
          players,
          now: 1200 + idx * 10
        }
      );
      expect(selfGuess.state.guesses[entry.anonId]?.[entry.authorId]).toBeUndefined();

      if (entry.text === '我先睡了') {
        state = whoSaidItModule.reduce(
          state,
          { type: 'submit-guess', payload: { anonId: entry.anonId, targetPlayerId: 'p1' } },
          { playerId: 'p4', isAdmin: false, players, now: 1210 + idx * 10 }
        ).state;
      } else {
        state = whoSaidItModule.reduce(
          state,
          { type: 'submit-guess', payload: { anonId: entry.anonId, targetPlayerId: 'p3' } },
          { playerId: 'p4', isAdmin: false, players, now: 1210 + idx * 10 }
        ).state;
      }

      state = whoSaidItModule.reduce(
        state,
        { type: 'next-answer' },
        { playerId: 'p1', isAdmin: true, players, now: 1250 + idx * 10 }
      ).state;
    }

    expect(state.stage).toBe('round-result');
    // p4 三条全中（两条同文 + 一条 p3）
    expect(state.scores.p4).toBe(3);

    const endRes = whoSaidItModule.reduce(
      state,
      { type: 'finish-game' },
      { playerId: 'p1', isAdmin: true, players, now: 1500 }
    );
    const record = whoSaidItModule.extractRecordSummary!(endRes.state, players);
    expect(JSON.stringify(record?.result)).not.toContain('绝密私房钱');
    expect(JSON.stringify(record?.result)).not.toContain('我先睡了');
  });

  it('爆梗点赞：禁止自赞、每人每轮 1 赞、最高赞作者额外 +1 分，题库扩充且支持匿名塞内梗题', () => {
    expect(WHO_SAID_IT_PROMPTS.length).toBeGreaterThanOrEqual(80);
    const players = makePlayers(4);
    let state = whoSaidItModule.createInitialState({
      players,
      config: whoSaidItConfigSchema.parse({
        theme: 'dinner',
        rounds: 3,
        maxAnswerLength: 60,
        stageTimeLimitSec: 0,
        enablePunchlineLikes: true
      }),
      now: 1000,
      seed: {
        items: [
          {
            id: 'wsi-ai-1',
            theme: 'dinner',
            text: 'AI 专属匿名短答题测试？',
            origin: 'ai'
          }
        ],
        origin: 'ai'
      }
    });

    // 匿名塞内梗题
    state = whoSaidItModule.reduce(
      state,
      { type: 'submit-custom-prompt', payload: { text: '本桌专属黑历史匿名题' } },
      { playerId: 'p2', isAdmin: false, players, now: 1020 }
    ).state;
    expect(whoSaidItModule.projectState(state, 'p1').customQueueCount).toBe(1);
    expect('customQueue' in whoSaidItModule.projectState(state, 'p1')).toBe(false);

    // 换题优先切入内梗题
    state = whoSaidItModule.reduce(
      state,
      { type: 'reroll-prompt' },
      { playerId: 'p1', isAdmin: true, players, now: 1040 }
    ).state;
    expect(state.currentPrompt.origin).toBe('custom');
    expect(state.currentPrompt.text).toBe('本桌专属黑历史匿名题');

    // 3 人作答，1 人跳过
    state = whoSaidItModule.reduce(
      state,
      { type: 'submit-answer', payload: { text: '神回复甲' } },
      { playerId: 'p1', isAdmin: true, players, now: 1100 }
    ).state;
    state = whoSaidItModule.reduce(
      state,
      { type: 'submit-answer', payload: { text: '神回复乙' } },
      { playerId: 'p2', isAdmin: false, players, now: 1110 }
    ).state;
    state = whoSaidItModule.reduce(
      state,
      { type: 'submit-answer', payload: { text: '神回复丙' } },
      { playerId: 'p3', isAdmin: false, players, now: 1120 }
    ).state;
    state = whoSaidItModule.reduce(
      state,
      { type: 'skip-answer' },
      { playerId: 'p4', isAdmin: false, players, now: 1130 }
    ).state;
    expect(state.stage).toBe('guessing');

    // 直接推进到 round-result
    for (let i = 0; i < 3; i += 1) {
      state = whoSaidItModule.reduce(
        state,
        { type: 'next-answer' },
        { playerId: 'p1', isAdmin: true, players, now: 1200 + i * 10 }
      ).state;
    }
    expect(state.stage).toBe('round-result');

    const entryOfP1 = state.lastRoundResult!.revealedEntries.find((e) => e.authorId === 'p1')!;
    const entryOfP2 = state.lastRoundResult!.revealedEntries.find((e) => e.authorId === 'p2')!;

    // 自赞应被拒绝
    const selfLike = whoSaidItModule.reduce(
      state,
      { type: 'toggle-like-entry', payload: { anonId: entryOfP1.anonId } },
      { playerId: 'p1', isAdmin: true, players, now: 1300 }
    );
    expect(selfLike.toast?.level).not.toBe('success');
    expect(selfLike.state.roundLikes).toEqual({});

    // p2, p3, p4 都赞 p1 的爆梗
    for (const [pid, anonId] of [
      ['p2', entryOfP1.anonId],
      ['p3', entryOfP1.anonId],
      ['p4', entryOfP1.anonId]
    ] as const) {
      state = whoSaidItModule.reduce(
        state,
        { type: 'toggle-like-entry', payload: { anonId } },
        { playerId: pid, isAdmin: false, players, now: 1310 }
      ).state;
    }
    // p1 赞 p2
    state = whoSaidItModule.reduce(
      state,
      { type: 'toggle-like-entry', payload: { anonId: entryOfP2.anonId } },
      { playerId: 'p1', isAdmin: true, players, now: 1320 }
    ).state;

    // 结算进入下一轮时，p1 获爆梗王额外 +1 分
    state = whoSaidItModule.reduce(
      state,
      { type: 'next-round' },
      { playerId: 'p1', isAdmin: true, players, now: 1400 }
    ).state;
    expect(state.scores.p1).toBe(1);
    expect(state.stats.p1?.likesReceived).toBe(3);
    expect(state.stats.p1?.punchlineWins).toBe(1);
  });
});
