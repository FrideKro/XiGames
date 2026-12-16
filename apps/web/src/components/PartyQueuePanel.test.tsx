import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import type { PartySessionSnapshot } from '@xigames/shared';
import type { GameCatalogItem } from '../lib/api';
import { PartyPostMatchBanner, PartyQueuePanel } from './PartyQueuePanel';

const MOCK_CATALOG: GameCatalogItem[] = [
  {
    meta: {
      id: 'number-bomb',
      name: '数字炸弹',
      tagline: '猜中就炸',
      description: '数字炸弹',
      minPlayers: 2,
      maxPlayers: 16,
      estimatedMinutes: '3-5 分钟',
      category: 'party',
      tags: ['破冰'],
      status: 'ready',
      aiPowered: false
    },
    defaultConfig: { min: 1, max: 100 },
    configFields: []
  },
  {
    meta: {
      id: 'undercover',
      name: '谁是卧底',
      tagline: '找出卧底',
      description: '谁是卧底',
      minPlayers: 3,
      maxPlayers: 16,
      estimatedMinutes: '10 分钟',
      category: 'party',
      tags: ['推理'],
      status: 'ready',
      aiPowered: true
    },
    defaultConfig: {},
    configFields: []
  }
];

const ACTIVE_SESSION: PartySessionSnapshot = {
  sessionId: 'pty_1',
  title: '周五老友局',
  presetId: null,
  status: 'active',
  currentStepIndex: 0,
  startedAt: 1000,
  endedAt: null,
  steps: [
    {
      stepId: 'stp_1',
      gameId: 'number-bomb',
      gameName: '数字炸弹',
      config: {},
      status: 'completed',
      matchIds: ['rec_1'],
      replayCount: 0,
      minPlayers: 2,
      maxPlayers: 16
    },
    {
      stepId: 'stp_2',
      gameId: 'undercover',
      gameName: '谁是卧底',
      config: {},
      status: 'pending',
      matchIds: [],
      replayCount: 0,
      minPlayers: 3,
      maxPlayers: 16
    }
  ]
};

describe('PartyQueuePanel & PartyPostMatchBanner', () => {
  it('房主可开启聚会编排并提交队列，普通玩家在无活跃聚会时不显示', () => {
    const onAction = vi.fn().mockResolvedValue(true);
    const { rerender } = render(
      <PartyQueuePanel
        partySession={null}
        isAdmin={false}
        playerCount={4}
        catalog={MOCK_CATALOG}
        busy={false}
        onPartyAction={onAction}
      />
    );
    expect(screen.queryByText('开始聚会')).toBeNull();

    rerender(
      <PartyQueuePanel
        partySession={null}
        isAdmin={true}
        playerCount={4}
        catalog={MOCK_CATALOG}
        busy={false}
        onPartyAction={onAction}
      />
    );
    fireEvent.click(screen.getByText('开始聚会'));
    fireEvent.click(screen.getByText(/确认开启/));
    expect(onAction).toHaveBeenCalledWith(
      expect.objectContaining({
        type: 'start',
        steps: expect.arrayContaining([expect.objectContaining({ gameId: 'number-bomb' })])
      })
    );
  });

  it('人数不满足时展示提示，结算衔接条触发同款加赛与进入下一项', () => {
    const onAction = vi.fn().mockResolvedValue(true);
    render(
      <PartyPostMatchBanner
        partySession={ACTIVE_SESSION}
        isAdmin={true}
        playerCount={2}
        busy={false}
        onPartyAction={onAction}
      />
    );
    expect(screen.getByText(/至少需要 3 人/)).toBeTruthy();

    fireEvent.click(screen.getByText('同款加赛'));
    expect(onAction).toHaveBeenCalledWith({ type: 'replay', stepId: 'stp_1' });

    fireEvent.click(screen.getByText('进入下一项'));
    expect(onAction).toHaveBeenCalledWith({ type: 'advance', targetStepId: 'stp_2' });
  });

  it('F02 展示六套预设，16 人局选择推理专场时解释超限并提供一键替代', () => {
    const onAction = vi.fn().mockResolvedValue(true);
    render(
      <PartyQueuePanel
        partySession={null}
        isAdmin={true}
        playerCount={16}
        catalog={[
          ...MOCK_CATALOG,
          {
            meta: {
              id: 'most-likely',
              name: '今晚谁最像',
              tagline: '全员匿名指人',
              description: '今晚谁最像',
              minPlayers: 4,
              maxPlayers: 16,
              estimatedMinutes: '10 分钟',
              category: 'party',
              tags: ['互损'],
              status: 'ready',
              aiPowered: false
            },
            defaultConfig: {},
            configFields: []
          }
        ]}
        busy={false}
        onPartyAction={onAction}
      />
    );
    fireEvent.click(screen.getByText('开始聚会'));
    expect(screen.getByText('饭局热身')).toBeTruthy();
    expect(screen.getByText('老友互损')).toBeTruthy();
    expect(screen.getByText('夫妻同场')).toBeTruthy();
    expect(screen.getByText('酒局尽兴')).toBeTruthy();
    expect(screen.getByText('推理专场')).toBeTruthy();
    expect(screen.getByText('深夜畅聊')).toBeTruthy();

    fireEvent.click(screen.getByText('推理专场'));
    expect(screen.getByText(/最多支持 8 人/)).toBeTruthy();
    fireEvent.click(screen.getAllByText(/换为《/)[0]!);
    fireEvent.click(screen.getByText(/确认开启/));
    expect(onAction).toHaveBeenCalledWith(
      expect.objectContaining({
        type: 'start',
        presetId: 'deduction-night'
      })
    );
  });
});
