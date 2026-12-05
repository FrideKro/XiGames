import { describe, expect, it } from 'vitest';
import { undercoverModule } from './index.js';

const PLAYERS = [
  { id: 'p1', name: '甲', avatar: '🦊', isAdmin: true },
  { id: 'p2', name: '乙', avatar: '🐼', isAdmin: false },
  { id: 'p3', name: '丙', avatar: '🐯', isAdmin: false },
  { id: 'p4', name: '丁', avatar: '🐨', isAdmin: false }
];

describe('undercoverModule', () => {
  it('发词后按玩家视角严格脱敏，仅返回个人词卡', () => {
    const config = undercoverModule.configSchema.parse({
      undercoverCount: 1,
      blankCount: 0,
      wordSource: 'builtin'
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
      blankCount: 0,
      wordSource: 'builtin'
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
