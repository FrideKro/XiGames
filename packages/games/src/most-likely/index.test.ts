import { describe, expect, it } from 'vitest';
import type { GamePlayerSeed } from '@xigames/shared';
import {
  MOST_LIKELY_PROMPTS,
  mostLikelyConfigSchema,
  mostLikelyModule,
  type MostLikelyServerState
} from './index.js';

function makePlayers(count: number): GamePlayerSeed[] {
  return Array.from({ length: count }, (_, idx) => ({
    id: `p${idx + 1}`,
    name: `玩家${idx + 1}`,
    avatar: '🦊',
    isAdmin: idx === 0
  }));
}

describe('most-likely module (E01)', () => {
  it('4 人平票时猜中任一并列最高者均得 1 分，且投影不泄漏他人投票', () => {
    const players = makePlayers(4);
    let state: MostLikelyServerState = mostLikelyModule.createInitialState({
      players,
      config: mostLikelyConfigSchema.parse({
        theme: 'dinner',
        rounds: 3,
        allowSelfVote: false,
        roundTimeLimitSec: 30
      }),
      now: 1000
    });

    // p1->p2, p2->p1, p3->p2, p4->p1 => p1 和 p2 并列 2 票
    const votes: Array<[string, string]> = [
      ['p1', 'p2'],
      ['p2', 'p1'],
      ['p3', 'p2'],
      ['p4', 'p1']
    ];
    for (const [voter, target] of votes) {
      state = mostLikelyModule.reduce(
        state,
        { type: 'cast-vote', payload: { targetId: target } },
        { playerId: voter, isAdmin: voter === 'p1', players, now: 1100 }
      ).state;
    }
    expect(state.stage).toBe('predicting');

    // 检查视角裁剪：p1 只能看到自己的投票，不能看到任何人的 vote map
    const p1View = mostLikelyModule.projectState(state, 'p1');
    expect(p1View.myVote).toBe('p2');
    expect('votes' in p1View).toBe(false);
    expect('predictions' in p1View).toBe(false);

    // 修改预测：p1 先预测 p3，再改为 p1
    state = mostLikelyModule.reduce(
      state,
      { type: 'submit-prediction', payload: { targetId: 'p3' } },
      { playerId: 'p1', isAdmin: true, players, now: 1200 }
    ).state;
    state = mostLikelyModule.reduce(
      state,
      { type: 'submit-prediction', payload: { targetId: 'p1' } },
      { playerId: 'p1', isAdmin: true, players, now: 1250 }
    ).state;
    // p2 预测 p2（并列票王），p3 预测 p4（错），p4 预测 p1（并列票王）
    for (const [pid, pred] of [
      ['p2', 'p2'],
      ['p3', 'p4'],
      ['p4', 'p1']
    ] as const) {
      state = mostLikelyModule.reduce(
        state,
        { type: 'submit-prediction', payload: { targetId: pred } },
        { playerId: pid, isAdmin: false, players, now: 1300 }
      ).state;
    }

    expect(state.stage).toBe('round-result');
    expect(state.lastRoundResult?.isTie).toBe(true);
    expect(state.lastRoundResult?.winnerIds).toEqual(['p1', 'p2']);
    expect(state.scores).toEqual({ p1: 1, p2: 1, p3: 0, p4: 1 });
    expect(state.receivedVotes).toEqual({ p1: 2, p2: 2, p3: 0, p4: 0 });

    // 票王反猜互动：p1 盲抓 p2（p2 确实投了 p1，命中 +1），且不暴露任何票向映射
    state = mostLikelyModule.reduce(
      state,
      { type: 'king-revenge-guess', payload: { suspectId: 'p2', reaction: 'accept' } },
      { playerId: 'p1', isAdmin: true, players, now: 1350 }
    ).state;
    expect(state.scores.p1).toBe(2);
    expect(state.lastRoundResult?.kingChallenges?.p1).toMatchObject({
      kingId: 'p1',
      suspectId: 'p2',
      reaction: 'accept',
      hit: true
    });
    const p1AfterView = mostLikelyModule.projectState(state, 'p1');
    expect('votes' in p1AfterView).toBe(false);
  });

  it('内置题库容量充足、支持 AI 混合池与匿名塞内梗题（防刷、优先登场、战报脱敏）', () => {
    expect(MOST_LIKELY_PROMPTS.length).toBeGreaterThanOrEqual(96);
    const players = makePlayers(4);
    let state: MostLikelyServerState = mostLikelyModule.createInitialState({
      players,
      config: mostLikelyConfigSchema.parse({
        theme: 'dinner',
        rounds: 4,
        allowSelfVote: false,
        roundTimeLimitSec: 30
      }),
      now: 1000,
      seed: {
        items: [
          {
            id: 'ml-ai-1',
            theme: 'dinner',
            text: 'AI 生成的一道专属题目测试的人',
            origin: 'ai'
          }
        ],
        origin: 'ai'
      }
    });

    // 投递 3 条上限后第 4 条被拒
    for (let i = 0; i < 3; i += 1) {
      state = mostLikelyModule.reduce(
        state,
        { type: 'submit-custom-prompt', payload: { text: `本桌专属内梗题第${i + 1}号` } },
        { playerId: 'p2', isAdmin: false, players, now: 1100 + i * 10 }
      ).state;
    }
    const rejected = mostLikelyModule.reduce(
      state,
      { type: 'submit-custom-prompt', payload: { text: '第四条超限内梗题' } },
      { playerId: 'p2', isAdmin: false, players, now: 1150 }
    );
    expect(rejected.state.customQueue?.length).toBe(3);
    expect(rejected.toast?.level).toBe('warn');

    // 投影只暴露数量与个人剩余，不暴露队列原文
    const view = mostLikelyModule.projectState(state, 'p1');
    expect(view.customQueueCount).toBe(3);
    expect(view.myCustomRemaining).toBe(3);
    expect('customQueue' in view).toBe(false);

    // 换题优先弹出匿名内梗题
    state = mostLikelyModule.reduce(
      state,
      { type: 'reroll-prompt' },
      { playerId: 'p1', isAdmin: true, players, now: 1200 }
    ).state;
    expect(state.currentPrompt.origin).toBe('custom');
    expect(state.currentPrompt.text).toBe('本桌专属内梗题第1号');

    // 结算战报不写入内梗题原文
    const summary = mostLikelyModule.extractRecordSummary!(
      {
        ...state,
        history: [
          ...state.history,
          {
            round: 1,
            promptId: state.currentPrompt.id,
            promptText: state.currentPrompt.text,
            promptOrigin: 'custom',
            theme: 'dinner',
            tallies: [],
            winnerIds: [],
            maxVotes: 0,
            totalVotes: 0,
            abstainCount: 4,
            isTie: false,
            isAllAbstain: true,
            correctPredictorIds: []
          }
        ]
      },
      players
    );
    expect(JSON.stringify(summary)).not.toContain('本桌专属内梗题第1号');
    expect(JSON.stringify(summary)).toContain('本桌自定义内梗题');
  });

  it('全员弃票时不产生票王或预测分，超时推进校验轮次与截止时间', () => {
    const players = makePlayers(4);
    let state = mostLikelyModule.createInitialState({
      players,
      config: mostLikelyConfigSchema.parse({
        theme: 'late-night',
        rounds: 3,
        allowSelfVote: false,
        roundTimeLimitSec: 30
      }),
      now: 2000
    });
    const voteEndsAt = state.stageEndsAt!;

    // 错误截止时间不触发推进
    const stale = mostLikelyModule.reduce(
      state,
      { type: 'timeout-stage', payload: { round: 1, stage: 'voting', endsAt: voteEndsAt + 1 } },
      { playerId: 'p1', isAdmin: true, players, now: 35000 }
    );
    expect(stale.state.stage).toBe('voting');

    // 正确超时推进到预测
    state = mostLikelyModule.reduce(
      state,
      { type: 'timeout-stage', payload: { round: 1, stage: 'voting', endsAt: voteEndsAt } },
      { playerId: 'p1', isAdmin: true, players, now: 35000 }
    ).state;
    expect(state.stage).toBe('predicting');

    // 玩家仍提交预测，但因为无有效票，揭晓后不得分
    state = mostLikelyModule.reduce(
      state,
      { type: 'submit-prediction', payload: { targetId: 'p2' } },
      { playerId: 'p1', isAdmin: true, players, now: 36000 }
    ).state;
    const predEndsAt = state.stageEndsAt!;
    state = mostLikelyModule.reduce(
      state,
      { type: 'timeout-stage', payload: { round: 1, stage: 'predicting', endsAt: predEndsAt } },
      { playerId: 'p1', isAdmin: true, players, now: 70000 }
    ).state;

    expect(state.stage).toBe('round-result');
    expect(state.lastRoundResult?.isAllAbstain).toBe(true);
    expect(state.lastRoundResult?.winnerIds).toEqual([]);
    expect(state.scores).toEqual({ p1: 0, p2: 0, p3: 0, p4: 0 });
  });

  it('16 人部分弃票、连续换题不重复与战报不包含票向映射', () => {
    const players = makePlayers(16);
    let state = mostLikelyModule.createInitialState({
      players,
      config: mostLikelyConfigSchema.parse({
        theme: 'couple',
        rounds: 3,
        allowSelfVote: false,
        roundTimeLimitSec: 0
      }),
      now: 1000
    });

    const firstPromptId = state.currentPrompt.id;
    state = mostLikelyModule.reduce(
      state,
      { type: 'reroll-prompt' },
      { playerId: 'p1', isAdmin: true, players, now: 1050 }
    ).state;
    expect(state.currentPrompt.id).not.toBe(firstPromptId);

    // 仅 5 人投票（其余 11 人弃票），p5 获 3 票成为票王
    for (const [voter, target] of [
      ['p1', 'p5'],
      ['p2', 'p5'],
      ['p3', 'p5'],
      ['p4', 'p6'],
      ['p6', 'p7']
    ] as const) {
      state = mostLikelyModule.reduce(
        state,
        { type: 'cast-vote', payload: { targetId: target } },
        { playerId: voter, isAdmin: voter === 'p1', players, now: 1100 }
      ).state;
    }

    state = mostLikelyModule.reduce(
      state,
      { type: 'advance-to-predict' },
      { playerId: 'p1', isAdmin: true, players, now: 1200 }
    ).state;
    state = mostLikelyModule.reduce(
      state,
      { type: 'submit-prediction', payload: { targetId: 'p5' } },
      { playerId: 'p10', isAdmin: false, players, now: 1250 }
    ).state;
    state = mostLikelyModule.reduce(
      state,
      { type: 'reveal-round' },
      { playerId: 'p1', isAdmin: true, players, now: 1300 }
    ).state;

    expect(state.lastRoundResult?.abstainCount).toBe(11);
    expect(state.lastRoundResult?.winnerIds).toEqual(['p5']);
    expect(state.scores.p10).toBe(1);

    const endRes = mostLikelyModule.reduce(
      state,
      { type: 'finish-game' },
      { playerId: 'p1', isAdmin: true, players, now: 1400 }
    );
    expect(endRes.ended).toBe(true);
    expect(endRes.state.awards.length).toBeGreaterThan(0);

    const record = mostLikelyModule.extractRecordSummary!(endRes.state, players);
    expect(record).toBeTruthy();
    expect(JSON.stringify(record?.result)).not.toContain('"p1":"p5"');
  });
});
