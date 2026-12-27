import { describe, expect, it } from 'vitest';
import type { GamePlayerSeed } from '@xigames/shared';
import { secretMissionsModule } from './index.js';

function makePlayers(count: number): GamePlayerSeed[] {
  return Array.from({ length: count }, (_, idx) => ({
    id: `p${idx + 1}`,
    name: `玩家${idx + 1}`,
    avatar: '🦊',
    isAdmin: idx === 0
  }));
}

describe('secret-missions module (E04)', () => {
  it('未揭晓任务不出现在房主视角或公开历史，无利害关系过半确认后结算并换新且不可重复结算', () => {
    const players = makePlayers(4);
    let state = secretMissionsModule.createInitialState({
      players,
      config: { durationMinutes: '30', maxSwapsPerPlayer: 2, category: 'mixed' },
      now: 1000
    });

    // 房主视角只包含 myMission，不含其他人的 missions
    const hostView = secretMissionsModule.projectState(state, 'p1');
    expect(hostView.myMission?.mission.id).toBe(state.missions.p1?.mission.id);
    expect('missions' in hostView).toBe(false);
    expect(hostView.history).toEqual([]);

    // p2 申请完成，利害关系人=[p2]，裁定人=[p1, p3, p4]，过半=2
    const oldVersion = state.missions.p2!.version;
    state = secretMissionsModule.reduce(
      state,
      { type: 'claim-complete', payload: { missionVersion: oldVersion } },
      { playerId: 'p2', isAdmin: false, players, now: 1100 }
    ).state;
    expect(state.activeClaim?.majorityNeeded).toBe(2);

    // 同期另一玩家发起指认应被阻断
    const concurrent = secretMissionsModule.reduce(
      state,
      { type: 'accuse-player', payload: { targetPlayerId: 'p3', guessText: '他在引导大家干杯' } },
      { playerId: 'p4', isAdmin: false, players, now: 1120 }
    );
    expect(concurrent.state.activeClaim?.targetPlayerId).toBe('p2');

    // p2 自己不能投票
    const selfVote = secretMissionsModule.reduce(
      state,
      { type: 'vote-claim', payload: { claimId: state.activeClaim!.claimId, decision: 'approve' } },
      { playerId: 'p2', isAdmin: false, players, now: 1150 }
    );
    expect(Object.keys(selfVote.state.activeClaim!.votes)).toEqual([]);

    // p1 和 p3 同意 => 过半通过，p2 +1 分并换发新任务（version 递增）
    state = secretMissionsModule.reduce(
      state,
      { type: 'vote-claim', payload: { claimId: state.activeClaim!.claimId, decision: 'approve' } },
      { playerId: 'p1', isAdmin: true, players, now: 1200 }
    ).state;
    state = secretMissionsModule.reduce(
      state,
      { type: 'vote-claim', payload: { claimId: state.activeClaim!.claimId, decision: 'approve' } },
      { playerId: 'p3', isAdmin: false, players, now: 1250 }
    ).state;

    expect(state.activeClaim).toBeNull();
    expect(state.scores.p2).toBe(1);
    expect(state.missions.p2!.version).toBe(oldVersion + 1);

    // 用旧版本号再次提交同一任务应被拒绝
    const duplicate = secretMissionsModule.reduce(
      state,
      { type: 'claim-complete', payload: { missionVersion: oldVersion } },
      { playerId: 'p2', isAdmin: false, players, now: 1300 }
    );
    expect(duplicate.state.activeClaim).toBeNull();
  });

  it('指认房主时房主不能自己撤销或投票，定时结束丢弃未决争议', () => {
    const players = makePlayers(4);
    let state = secretMissionsModule.createInitialState({
      players,
      config: { durationMinutes: '15', maxSwapsPerPlayer: 1, category: 'dinner' },
      now: 1000
    });

    // p2 指认房主 p1
    state = secretMissionsModule.reduce(
      state,
      { type: 'accuse-player', payload: { targetPlayerId: 'p1', guessText: '他在诱导大家聊续摊' } },
      { playerId: 'p2', isAdmin: false, players, now: 1100 }
    ).state;
    expect(state.activeClaim?.eligibleJudgeIds).toEqual(['p3', 'p4']);

    // 房主 p1 是当事人，不能撤销也不能投票
    const adminCancel = secretMissionsModule.reduce(
      state,
      { type: 'cancel-claim', payload: { claimId: state.activeClaim!.claimId } },
      { playerId: 'p1', isAdmin: true, players, now: 1150 }
    );
    expect(adminCancel.state.activeClaim).not.toBeNull();

    // 定时到期自动结算，丢弃未决 activeClaim 不计分
    const endsAt = state.endsAt!;
    const ended = secretMissionsModule.reduce(
      state,
      { type: 'timeout-game', payload: { endsAt } },
      { playerId: 'p1', isAdmin: true, players, now: endsAt }
    );
    expect(ended.ended).toBe(true);
    expect(ended.state.activeClaim).toBeNull();
    expect(ended.state.scores).toEqual({ p1: 0, p2: 0, p3: 0, p4: 0 });
  });

  it('匿名塞入的秘密任务优先派发给他人且不派给投稿人自己，裁定通过后公开战报与投影均对自定义内梗脱敏', () => {
    const players = makePlayers(4);
    let state = secretMissionsModule.createInitialState({
      players,
      config: { durationMinutes: '0', maxSwapsPerPlayer: 1, category: 'dinner' },
      now: 1000
    });

    // p2 匿名塞入一条本桌内梗任务
    state = secretMissionsModule.reduce(
      state,
      {
        type: 'submit-custom-mission',
        payload: { title: '老张敬酒令', condition: '让老张主动端起酒杯敬在座至少两位朋友' }
      },
      { playerId: 'p2', isAdmin: false, players, now: 1050 }
    ).state;
    expect(state.customQueue?.length).toBe(1);
    const p1View = secretMissionsModule.projectState(state, 'p1');
    expect(p1View.customQueueCount).toBe(1);
    expect('customQueue' in p1View).toBe(false);

    // p2 自己换卡时，不应抽到自己塞的任务
    state = secretMissionsModule.reduce(
      state,
      { type: 'swap-mission' },
      { playerId: 'p2', isAdmin: false, players, now: 1080 }
    ).state;
    expect(state.missions.p2?.mission.origin).not.toBe('custom');
    expect(state.customQueue?.length).toBe(1);

    // p3 换卡时优先抽到 p2 塞的内梗任务
    state = secretMissionsModule.reduce(
      state,
      { type: 'swap-mission' },
      { playerId: 'p3', isAdmin: false, players, now: 1100 }
    ).state;
    expect(state.missions.p3?.mission.origin).toBe('custom');
    expect(state.missions.p3?.mission.title).toBe('老张敬酒令');
    expect(state.customQueue?.length).toBe(0);

    // p3 申报完成并过半裁定通过
    state = secretMissionsModule.reduce(
      state,
      { type: 'claim-complete', payload: { missionVersion: state.missions.p3!.version } },
      { playerId: 'p3', isAdmin: false, players, now: 1200 }
    ).state;
    state = secretMissionsModule.reduce(
      state,
      { type: 'vote-claim', payload: { claimId: state.activeClaim!.claimId, decision: 'approve' } },
      { playerId: 'p1', isAdmin: true, players, now: 1250 }
    ).state;
    state = secretMissionsModule.reduce(
      state,
      { type: 'vote-claim', payload: { claimId: state.activeClaim!.claimId, decision: 'approve' } },
      { playerId: 'p2', isAdmin: false, players, now: 1260 }
    ).state;
    expect(state.scores.p3).toBe(1);

    // 公开投影历史与战报摘要均不得泄露自定义内梗任务原文
    const projected = secretMissionsModule.projectState(state, 'p1');
    expect(JSON.stringify(projected.history)).not.toContain('老张敬酒令');
    expect(JSON.stringify(projected.history)).toContain('本桌自定义内梗任务');

    const record = secretMissionsModule.extractRecordSummary!(state, players);
    expect(JSON.stringify(record)).not.toContain('老张敬酒令');
    expect(JSON.stringify(record)).toContain('本桌自定义内梗任务');
  });
});
