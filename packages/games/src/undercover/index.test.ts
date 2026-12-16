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

describe('undercover 迷雾、全盲与出局竞猜 (C01)', () => {
  const SIX_PLAYERS = ['p1', 'p2', 'p3', 'p4', 'p5', 'p6'].map((id, i) => ({
    id,
    name: `玩家${i + 1}`,
    avatar: '😀',
    isAdmin: i === 0
  }));
  const host = { playerId: 'p1', isAdmin: true, players: SIX_PLAYERS, now: 1000 };

  function makeSixPlayerGame(revealMode: 'classic' | 'fog' | 'blind') {
    return undercoverModule.createInitialState({
      players: SIX_PLAYERS,
      config: undercoverModule.configSchema.parse({
        undercoverCount: 1,
        blankCount: 1,
        allowBlankGuess: true,
        revealMode,
        eliminatedGuessing: true
      }),
      now: 1000,
      seed: {
        civilianWord: '火锅',
        undercoverWord: '麻辣烫',
        category: '日常美食',
        wordOrigin: 'builtin',
        eliminationWindowMs: 5000
      }
    });
  }

  function eliminateTarget(
    initial: ReturnType<typeof makeSixPlayerGame>,
    targetId: string,
    now = 2000
  ) {
    let s = undercoverModule.reduce(initial, { type: 'start-voting' }, { ...host, now }).state;
    const voter = s.alivePlayerIds.find((id) => id !== targetId)!;
    s = undercoverModule.reduce(
      s,
      { type: 'submit-vote', payload: { targetPlayerId: targetId } },
      { ...host, playerId: voter, isAdmin: voter === 'p1', now }
    ).state;
    return undercoverModule.reduce(s, { type: 'finalize-voting' }, { ...host, now });
  }

  it('全盲局中平民、卧底、白板三种出局的旁观快照结构与字段完全一致', () => {
    const base = makeSixPlayerGame('blind');
    const civilianId = SIX_PLAYERS.find((p) => base.rolesByPlayer[p.id]?.role === 'civilian')!.id;
    const undercoverId = SIX_PLAYERS.find(
      (p) => base.rolesByPlayer[p.id]?.role === 'undercover'
    )!.id;
    const blankId = SIX_PLAYERS.find((p) => base.rolesByPlayer[p.id]?.role === 'blank')!.id;
    const observerId = SIX_PLAYERS.find(
      (p) => p.id !== civilianId && p.id !== undercoverId && p.id !== blankId
    )!.id;

    const rCiv = eliminateTarget(base, civilianId);
    const rUc = eliminateTarget(base, undercoverId);
    const rBlk = eliminateTarget(base, blankId);

    expect(rCiv.toast?.message).toBe(rUc.toast?.message);
    expect(rCiv.toast?.message).toBe(rBlk.toast?.message);

    const normalize = (snap: ReturnType<typeof undercoverModule.projectState>) => ({
      keys: Object.keys(snap).sort(),
      stage: snap.stage,
      revealMode: snap.revealMode,
      eliminationWindowEndsAt: snap.eliminationWindowEndsAt,
      isSelfBlankGuessing: snap.isSelfBlankGuessing,
      myBlankGuessSubmitted: snap.myBlankGuessSubmitted,
      pendingBlankPlayerId: snap.pendingBlankPlayerId,
      eliminatedRoles: snap.eliminatedRoles,
      eliminatedDisplayValues: Object.values(snap.eliminatedDisplays),
      lastRoundRole: snap.lastRoundResult?.eliminatedRole,
      lastRoundDisplay: snap.lastRoundResult?.eliminatedDisplay,
      lastRoundHasBlankGuess: 'blankGuess' in (snap.lastRoundResult ?? {}),
      historyHasBlankGuess: snap.history.some((h) => 'blankGuess' in h)
    });

    const pCiv = normalize(undercoverModule.projectState(rCiv.state, observerId));
    const pUc = normalize(undercoverModule.projectState(rUc.state, observerId));
    const pBlk = normalize(undercoverModule.projectState(rBlk.state, observerId));

    expect(pCiv).toEqual(pUc);
    expect(pCiv).toEqual(pBlk);
    expect(pCiv.stage).toBe('elimination-window');
    expect(pCiv.eliminatedRoles).toEqual({});
    expect(pCiv.eliminatedDisplayValues).toEqual(['unknown']);
    expect(pCiv.lastRoundHasBlankGuess).toBe(false);

    // 仅出局白板本人可反猜
    expect(undercoverModule.projectState(rBlk.state, blankId).isSelfBlankGuessing).toBe(true);
    expect(undercoverModule.projectState(rCiv.state, civilianId).isSelfBlankGuessing).toBe(false);
    expect(undercoverModule.projectState(rUc.state, undercoverId).isSelfBlankGuessing).toBe(false);
  });

  it('迷雾局只公开平民或潜伏阵营，白板猜错不提前关闭窗口也不泄露结果，到期统一推进', () => {
    const base = makeSixPlayerGame('fog');
    const blankId = SIX_PLAYERS.find((p) => base.rolesByPlayer[p.id]?.role === 'blank')!.id;
    const observerId = SIX_PLAYERS.find((p) => p.id !== blankId)!.id;

    const afterElim = eliminateTarget(base, blankId, 2000).state;
    expect(afterElim.stage).toBe('elimination-window');
    expect(afterElim.eliminationWindowEndsAt).toBe(7000);

    // 迷雾下白板出局显示为潜伏阵营，不区分卧底与白板
    const obsView = undercoverModule.projectState(afterElim, observerId);
    expect(obsView.eliminatedRoles).toEqual({});
    expect(obsView.eliminatedDisplays[blankId]).toBe('lurker');
    expect(obsView.lastRoundResult?.eliminatedDisplay).toBe('lurker');
    expect(obsView.lastRoundResult?.eliminatedRole).toBeNull();

    // 白板猜错：窗口不关闭、不广播 toast、旁观历史不出现 blankGuess
    const wrongRes = undercoverModule.reduce(
      afterElim,
      { type: 'submit-blank-guess', payload: { guess: '烧烤' } },
      { ...host, playerId: blankId, isAdmin: false, now: 3000 }
    );
    expect(wrongRes.toast).toBeUndefined();
    expect(wrongRes.state.stage).toBe('elimination-window');
    expect(undercoverModule.projectState(wrongRes.state, blankId).myBlankGuessSubmitted).toBe(true);
    expect(undercoverModule.projectState(wrongRes.state, observerId).myBlankGuessSubmitted).toBe(
      false
    );
    expect(
      'blankGuess' in
        (undercoverModule.projectState(wrongRes.state, observerId).lastRoundResult ?? {})
    ).toBe(false);

    // 过期/不匹配定时器被忽略
    const stale = undercoverModule.reduce(
      wrongRes.state,
      {
        type: 'timeout-elimination-window',
        payload: { startedAt: 999, round: 1, eliminatedCount: 1, deadline: 7000 }
      },
      { ...host, now: 7000 }
    );
    expect(stale.state).toBe(wrongRes.state);

    // 正常到期推进至 vote-result
    const advanced = undercoverModule.reduce(
      wrongRes.state,
      {
        type: 'timeout-elimination-window',
        payload: { startedAt: 1000, round: 1, eliminatedCount: 1, deadline: 7000 }
      },
      { ...host, now: 7000 }
    );
    expect(advanced.state.stage).toBe('vote-result');
    expect(advanced.ended).toBeUndefined();
  });

  it('隐藏模式下白板猜中平民词直接翻盘终局', () => {
    const base = makeSixPlayerGame('blind');
    const blankId = SIX_PLAYERS.find((p) => base.rolesByPlayer[p.id]?.role === 'blank')!.id;
    const afterElim = eliminateTarget(base, blankId, 2000).state;

    const winRes = undercoverModule.reduce(
      afterElim,
      { type: 'submit-blank-guess', payload: { guess: '火锅' } },
      { ...host, playerId: blankId, isAdmin: false, now: 3000 }
    );
    expect(winRes.ended).toBe(true);
    expect(winRes.state.stage).toBe('finished');
    expect(winRes.state.winner).toBe('blank');
    const finalView = undercoverModule.projectState(winRes.state, 'p1');
    expect(finalView.lastRoundResult?.blankGuess?.correct).toBe(true);
    expect(finalView.eliminatedRoles[blankId]).toBe('blank');
  });

  it('已出局玩家可私下竞猜且不能参与正式投票，终局单列趣味分', () => {
    let state = makeSixPlayerGame('classic');
    const civ1 = SIX_PLAYERS.find((p) => state.rolesByPlayer[p.id]?.role === 'civilian')!.id;
    const ucId = SIX_PLAYERS.find((p) => state.rolesByPlayer[p.id]?.role === 'undercover')!.id;
    const blankId = SIX_PLAYERS.find((p) => state.rolesByPlayer[p.id]?.role === 'blank')!.id;

    // 第 1 轮投出平民 civ1
    state = eliminateTarget(state, civ1, 2000).state;
    expect(state.stage).toBe('vote-result');

    // civ1 已出局，可在进入下轮投票前私下预测第 2 轮
    const civ1View = undercoverModule.projectState(state, civ1);
    expect(civ1View.canSubmitEliminatedGuess).toBe(true);
    expect(civ1View.eliminatedGuessTargetRound).toBe(2);

    const predRes = undercoverModule.reduce(
      state,
      {
        type: 'submit-eliminated-prediction',
        payload: {
          remainingUndercoverId: ucId,
          nextEliminatedId: ucId,
          winnerFaction: 'civilian'
        }
      },
      { ...host, playerId: civ1, isAdmin: false, now: 2500 }
    );
    expect(predRes.toast).toBeUndefined();
    state = predRes.state;
    expect(undercoverModule.projectState(state, civ1).myEliminatedPrediction).toEqual({
      remainingUndercoverId: ucId,
      nextEliminatedId: ucId,
      winnerFaction: 'civilian'
    });
    // 其他人看不到 civ1 的预测
    expect(undercoverModule.projectState(state, ucId).myEliminatedPrediction).toBeNull();

    // 进入第 2 轮并发起投票
    state = undercoverModule.reduce(state, { type: 'next-round' }, host).state;
    state = undercoverModule.reduce(state, { type: 'start-voting' }, host).state;

    // 投票阶段已出局者不可改竞猜也不可提交正式投票
    expect(undercoverModule.projectState(state, civ1).canSubmitEliminatedGuess).toBe(false);
    const illegalVote = undercoverModule.reduce(
      state,
      { type: 'submit-vote', payload: { targetPlayerId: ucId } },
      { ...host, playerId: civ1, isAdmin: false }
    );
    expect(illegalVote.state).toBe(state);
    expect(illegalVote.toast?.message).toContain('已出局');

    // 第 2 轮投出卧底 ucId，再第 3 轮投出白板 blankId 且跳过猜词 -> 平民获胜
    const aliveVoter = state.alivePlayerIds.find((id) => id !== ucId)!;
    state = undercoverModule.reduce(
      state,
      { type: 'submit-vote', payload: { targetPlayerId: ucId } },
      { ...host, playerId: aliveVoter, isAdmin: aliveVoter === 'p1' }
    ).state;
    state = undercoverModule.reduce(state, { type: 'finalize-voting' }, host).state;
    state = undercoverModule.reduce(state, { type: 'next-round' }, host).state;
    state = undercoverModule.reduce(state, { type: 'start-voting' }, host).state;
    const voter3 = state.alivePlayerIds.find((id) => id !== blankId)!;
    state = undercoverModule.reduce(
      state,
      { type: 'submit-vote', payload: { targetPlayerId: blankId } },
      { ...host, playerId: voter3, isAdmin: voter3 === 'p1' }
    ).state;
    state = undercoverModule.reduce(state, { type: 'finalize-voting' }, host).state;
    const finalRes = undercoverModule.reduce(state, { type: 'skip-blank-guess' }, host);
    expect(finalRes.ended).toBe(true);
    expect(finalRes.state.winner).toBe('civilian');

    const finalSnap = undercoverModule.projectState(finalRes.state, 'p1');
    const scores = finalSnap.revealedSummary?.eliminatedGuessScores ?? [];
    expect(scores).toHaveLength(1);
    expect(scores[0]).toMatchObject({
      playerId: civ1,
      totalScore: 6,
      hits: {
        remainingUndercover: true,
        nextEliminatedCount: 1,
        winnerFaction: true
      }
    });
  });

  it('多轮出局竞猜修改单一项保留跨轮预测且全空不上榜；0 白板迷雾局不空等窗口', () => {
    // 0 白板全盲局投出玩家不进入 15 秒空等窗口，直接进入 vote-result
    const noBlankState = undercoverModule.createInitialState({
      players: SIX_PLAYERS,
      config: {
        ...undercoverModule.defaultConfig,
        undercoverCount: 1,
        blankCount: 0,
        revealMode: 'blind',
        allowBlankGuess: true
      },
      now: 1000,
      seed: { civilianWord: '火锅', undercoverWord: '串串', category: '美食' }
    });
    const noBlankCiv = SIX_PLAYERS.find(
      (p) => noBlankState.rolesByPlayer[p.id]?.role === 'civilian'
    )!.id;
    const noBlankElim = eliminateTarget(noBlankState, noBlankCiv, 2000);
    expect(noBlankElim.state.stage).toBe('vote-result');

    // 6 人局含白板：测试跨轮竞猜继承
    let state = makeSixPlayerGame('classic');
    const civs = SIX_PLAYERS.filter((p) => state.rolesByPlayer[p.id]?.role === 'civilian').map(
      (p) => p.id
    );
    const ucId = SIX_PLAYERS.find((p) => state.rolesByPlayer[p.id]?.role === 'undercover')!.id;
    const blankId = SIX_PLAYERS.find((p) => state.rolesByPlayer[p.id]?.role === 'blank')!.id;

    // 第 1 轮投出 civs[0]
    state = eliminateTarget(state, civs[0]!, 2000).state;
    // civs[0] 在第 2 轮前选满 3 项（猜剩潜伏者为 blankId、下位出局 ucId、赢家 civilian）
    state = undercoverModule.reduce(
      state,
      {
        type: 'submit-eliminated-prediction',
        payload: {
          remainingUndercoverId: blankId,
          nextEliminatedId: ucId,
          winnerFaction: 'civilian'
        }
      },
      { ...host, playerId: civs[0]!, isAdmin: false, now: 2100 }
    ).state;

    // 第 2 轮投出 ucId
    state = undercoverModule.reduce(state, { type: 'next-round' }, host).state;
    state = eliminateTarget(state, ucId, 3000).state;
    expect(state.stage).toBe('vote-result');

    // 第 3 轮前 civs[0] 仅更新 nextEliminatedId 为 blankId，应自动继承 remainingUndercoverId 与 winnerFaction
    state = undercoverModule.reduce(
      state,
      {
        type: 'submit-eliminated-prediction',
        payload: { nextEliminatedId: blankId }
      },
      { ...host, playerId: civs[0]!, isAdmin: false, now: 3100 }
    ).state;
    expect(undercoverModule.projectState(state, civs[0]!).myEliminatedPrediction).toEqual({
      remainingUndercoverId: blankId,
      nextEliminatedId: blankId,
      winnerFaction: 'civilian'
    });

    // ucId 先选一项再取消，全空不应上榜
    state = undercoverModule.reduce(
      state,
      { type: 'submit-eliminated-prediction', payload: { winnerFaction: 'lurker' } },
      { ...host, playerId: ucId, isAdmin: false, now: 3150 }
    ).state;
    state = undercoverModule.reduce(
      state,
      { type: 'submit-eliminated-prediction', payload: { winnerFaction: null } },
      { ...host, playerId: ucId, isAdmin: false, now: 3160 }
    ).state;

    // 第 3 轮投出 blankId 并跳过猜词 -> 平民胜
    state = undercoverModule.reduce(state, { type: 'next-round' }, host).state;
    state = eliminateTarget(state, blankId, 4000).state;
    const fin = undercoverModule.reduce(state, { type: 'skip-blank-guess' }, host);
    expect(fin.ended).toBe(true);
    const scores =
      undercoverModule.projectState(fin.state, 'p1').revealedSummary?.eliminatedGuessScores ?? [];
    expect(scores.map((s) => s.playerId)).toEqual([civs[0]!]);
    expect(scores[0]).toMatchObject({
      playerId: civs[0]!,
      totalScore: 8,
      hits: {
        remainingUndercover: true,
        nextEliminatedCount: 2,
        winnerFaction: true
      }
    });
  });
});
