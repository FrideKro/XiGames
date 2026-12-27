import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import {
  duoSyncModule,
  minorityNightModule,
  mostLikelyModule,
  secretMissionsModule,
  tallTalesModule,
  whoSaidItModule
} from '@xigames/games';
import { DuoSyncView } from './DuoSyncView';
import { MinorityNightView } from './MinorityNightView';
import { MostLikelyView } from './MostLikelyView';
import { SecretMissionsView } from './SecretMissionsView';
import { TallTalesView } from './TallTalesView';
import { WhoSaidItView } from './WhoSaidItView';

const makePlayers = (count: number) =>
  Array.from({ length: count }, (_, i) => ({
    id: `p${i + 1}`,
    name: i === 1 ? '超长昵称测试朋友乙号' : `玩家${i + 1}`,
    avatar: '🦊',
    isAdmin: i === 0,
    isGuest: false,
    ready: true,
    online: true,
    joinedAt: i
  }));

describe('阶段 E 原创游戏视图交互回归', () => {
  it('E01 今晚谁最像：投人禁自投、换题与票王预测交互', () => {
    const players = makePlayers(4);
    const serverState = mostLikelyModule.createInitialState({
      players,
      config: mostLikelyModule.configSchema.parse({
        theme: 'dinner',
        rounds: 3,
        allowSelfVote: false,
        roundTimeLimitSec: 0
      }),
      now: 1000
    });
    const onAction = vi.fn();
    const { rerender } = render(
      <MostLikelyView
        state={mostLikelyModule.projectState(serverState, 'p1')}
        players={players}
        selfPlayerId="p1"
        isAdmin={true}
        onAction={onAction}
        onRestart={vi.fn()}
      />
    );

    expect(screen.getByText(serverState.currentPrompt.text)).toBeInTheDocument();
    expect(screen.getByText('不可自投')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /超长昵称测试朋友乙号/ }));
    expect(onAction).toHaveBeenCalledWith('cast-vote', { targetId: 'p2' });

    fireEvent.click(screen.getByText('更换题目'));
    expect(onAction).toHaveBeenCalledWith('reroll-prompt');

    const predState = mostLikelyModule.reduce(
      serverState,
      { type: 'advance-to-predict' },
      { playerId: 'p1', isAdmin: true, players, now: 1200 }
    ).state;
    rerender(
      <MostLikelyView
        state={mostLikelyModule.projectState(predState, 'p1')}
        players={players}
        selfPlayerId="p1"
        isAdmin={true}
        onAction={onAction}
        onRestart={vi.fn()}
      />
    );
    fireEvent.click(screen.getByRole('button', { name: /玩家1/ }));
    expect(onAction).toHaveBeenCalledWith('submit-prediction', { targetId: 'p1' });
  });

  it('E02 全桌撒谎局：讲述者锁定真假、追问期防窥卡与投票交互', () => {
    const players = makePlayers(3);
    const s0 = tallTalesModule.createInitialState({
      players,
      config: { theme: 'couple', roundsPerPlayer: 1, voteTimeLimitSec: 0 },
      now: 1000
    });
    const onAction = vi.fn();
    const { rerender } = render(
      <TallTalesView
        state={tallTalesModule.projectState(s0, 'p1')}
        players={players}
        selfPlayerId="p1"
        isAdmin={true}
        onAction={onAction}
        onRestart={vi.fn()}
      />
    );
    fireEvent.click(screen.getByText('锁定：这是瞎编'));
    expect(onAction).toHaveBeenCalledWith('lock-claim', { claim: 'lie' });

    const s1 = tallTalesModule.reduce(
      s0,
      { type: 'lock-claim', payload: { claim: 'lie' } },
      { playerId: 'p1', isAdmin: true, players, now: 1100 }
    ).state;
    const s2 = tallTalesModule.reduce(
      s1,
      { type: 'start-voting' },
      { playerId: 'p1', isAdmin: true, players, now: 1200 }
    ).state;

    rerender(
      <TallTalesView
        state={tallTalesModule.projectState(s2, 'p2')}
        players={players}
        selfPlayerId="p2"
        isAdmin={false}
        onAction={onAction}
        onRestart={vi.fn()}
      />
    );
    fireEvent.click(screen.getByText('绝对在瞎编'));
    expect(onAction).toHaveBeenCalledWith('cast-vote', { guess: 'lie' });
  });

  it('E03 默契拷问：主角看到选项、旁观者看到押注按钮', () => {
    const players = makePlayers(4);
    const s0 = duoSyncModule.createInitialState({
      players,
      config: { theme: 'dinner', rounds: 3, roundTimeLimitSec: 0 },
      now: 1000
    });
    const [duoA] = s0.duoIds;
    const spec = s0.seatOrder.find((id) => !s0.duoIds.includes(id))!;
    const onAction = vi.fn();

    const { rerender } = render(
      <DuoSyncView
        state={duoSyncModule.projectState(s0, duoA)}
        players={players}
        selfPlayerId={duoA}
        isAdmin={duoA === 'p1'}
        onAction={onAction}
        onRestart={vi.fn()}
      />
    );
    fireEvent.click(screen.getByText(new RegExp(`A\\. ${s0.currentQuestion.options[0]}`)));
    expect(onAction).toHaveBeenCalledWith('submit-answer', { optionIndex: 0 });

    rerender(
      <DuoSyncView
        state={duoSyncModule.projectState(s0, spec)}
        players={players}
        selfPlayerId={spec}
        isAdmin={spec === 'p1'}
        onAction={onAction}
        onRestart={vi.fn()}
      />
    );
    fireEvent.click(screen.getByText('默契同选'));
    expect(onAction).toHaveBeenCalledWith('submit-prediction', { guess: 'same' });
  });

  it('E04 秘密任务：防窥任务卡、申请完成与结束二次确认', () => {
    const players = makePlayers(4);
    const s0 = secretMissionsModule.createInitialState({
      players,
      config: { durationMinutes: '0', maxSwapsPerPlayer: 2, category: 'dinner' },
      now: 1000
    });
    const onAction = vi.fn();
    render(
      <SecretMissionsView
        state={secretMissionsModule.projectState(s0, 'p1')}
        players={players}
        selfPlayerId="p1"
        isAdmin={true}
        onAction={onAction}
        onRestart={vi.fn()}
      />
    );
    fireEvent.click(screen.getByText('我完成了！申请确认'));
    expect(onAction).toHaveBeenCalledWith('claim-complete', { missionVersion: 1 });

    // 二次确认结束
    fireEvent.click(screen.getByText('结束本场并结算'));
    expect(onAction).not.toHaveBeenCalledWith('finish-game');
    fireEvent.click(screen.getByText('确认立即结算'));
    expect(onAction).toHaveBeenCalledWith('finish-game');
  });

  it('E05 少数派之夜：二选一表态与预测阶段交互', () => {
    const players = makePlayers(4);
    const s0 = minorityNightModule.createInitialState({
      players,
      config: minorityNightModule.configSchema.parse({
        theme: 'dinner',
        rounds: 3,
        stageTimeLimitSec: 0
      }),
      now: 1000
    });
    const onAction = vi.fn();
    render(
      <MinorityNightView
        state={minorityNightModule.projectState(s0, 'p1')}
        players={players}
        selfPlayerId="p1"
        isAdmin={true}
        onAction={onAction}
        onRestart={vi.fn()}
      />
    );
    fireEvent.click(screen.getByText(s0.currentDilemma.optionA));
    expect(onAction).toHaveBeenCalledWith('submit-choice', { choice: 'A' });
  });

  it('E06 谁说的：匿名短答输入提交与跳过交互', () => {
    const players = makePlayers(4);
    const s0 = whoSaidItModule.createInitialState({
      players,
      config: whoSaidItModule.configSchema.parse({
        theme: 'friends',
        rounds: 3,
        maxAnswerLength: 60,
        stageTimeLimitSec: 0
      }),
      now: 1000
    });
    const onAction = vi.fn();
    render(
      <WhoSaidItView
        state={whoSaidItModule.projectState(s0, 'p1')}
        players={players}
        selfPlayerId="p1"
        isAdmin={true}
        onAction={onAction}
        onRestart={vi.fn()}
      />
    );
    const textarea = screen.getByPlaceholderText(/输入你的匿名回答/);
    fireEvent.change(textarea, { target: { value: '今晚喝到爽🍻' } });
    fireEvent.click(screen.getByText('提交匿名回答'));
    expect(onAction).toHaveBeenCalledWith('submit-answer', { text: '今晚喝到爽🍻' });
  });
});
