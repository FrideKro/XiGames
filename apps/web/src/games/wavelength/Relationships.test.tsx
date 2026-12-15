import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import type { WavelengthClientState } from '@xigames/games';
import { Relationships } from './Relationships';

const players = ['甲', '乙', '丙', '旁观者'].map((name, index) => ({
  id: String(index),
  name,
  avatar: '',
  isAdmin: false,
  isGuest: false,
  ready: true,
  online: true,
  joinedAt: 0
}));
const report = {
  directions: [{ from: '1', to: '0', count: 1, mean: 7.125 }],
  pairs: [{ a: '0', b: '1', count: 3, mean: 6.25, partner: false }],
  awards: [
    {
      title: '灵魂知己',
      playerIds: ['0', '1'],
      count: 3,
      mean: 6.25,
      comment: '这桌就数你俩猜得准'
    }
  ]
};

function view(
  overrides: Record<string, unknown>,
  onAction = vi.fn(async () => true),
  selfPlayerId = '0'
) {
  const state = {
    targetMode: 'know_me',
    stage: 'guessing',
    playerOrder: ['0', '1', '2'],
    currentRound: 3,
    matchId: 'm1',
    rerollUsedInRound: 1,
    relationships: report,
    ...overrides
  };
  return (
    <Relationships
      state={state as WavelengthClientState}
      players={players}
      selfPlayerId={selfPlayerId}
      onAction={onAction}
    />
  );
}

describe('Relationships', () => {
  it.each([
    { targetMode: 'classic' },
    { targetMode: 'couple_meter' },
    { targetMode: 'table' },
    { targetMode: 'table', table: { visibility: 'anonymous' } }
  ])('不支持的模式或匿名局始终隐藏 %j', (mode) => {
    const { container, rerender } = render(view(mode));
    expect(container).toBeEmptyDOMElement();
    rerender(view({ ...mode, stage: 'finished' }));
    expect(container).toBeEmptyDOMElement();
  });

  it('旁观者不能选择伴侣', () => {
    expect(render(view({}, undefined, '3')).container).toBeEmptyDOMElement();
  });

  it('选择和取消都带对局版本，互选状态以个人快照为准', async () => {
    const user = userEvent.setup();
    const action = vi.fn(async () => true);
    const { rerender } = render(view({}, action));
    expect(screen.queryByText('默契关系榜')).not.toBeInTheDocument();
    await user.click(screen.getByText(/私下选择伴侣/));
    const select = screen.getByRole('combobox', { name: '本场伴侣' });
    expect(screen.queryByRole('option', { name: /甲|旁观者/ })).not.toBeInTheDocument();
    await user.selectOptions(select, '1');
    const version = { matchId: 'm1', expectedRound: 3, expectedReroll: 1 };
    expect(action).toHaveBeenNthCalledWith(1, 'set-partner', { ...version, playerId: '1' });
    rerender(view({ myPartnerChoice: '1', partnerConfirmed: false }, action));
    expect(select).toHaveValue('1');
    expect(screen.queryByText('双方已互选')).not.toBeInTheDocument();
    rerender(view({ myPartnerChoice: '1', partnerConfirmed: true }, action));
    expect(screen.getByText('双方已互选')).toBeVisible();
    await user.selectOptions(select, '');
    expect(action).toHaveBeenNthCalledWith(2, 'set-partner', { ...version, playerId: null });
  });

  it('结算展示预测方向、有效次数和共享称号，单方选择不贴标签', () => {
    render(view({ stage: 'finished', myPartnerChoice: '1' }));
    expect(screen.queryByLabelText('本场伴侣')).not.toBeInTheDocument();
    expect(screen.getByText('乙 猜 甲')).toBeVisible();
    expect(screen.getByText('1 次 · 平均绝对误差 7.13 点')).toBeVisible();
    expect(screen.getByText('甲 与 乙')).toBeVisible();
    expect(screen.queryByText('伴侣')).not.toBeInTheDocument();
    expect(screen.getByText('灵魂知己')).toBeVisible();
    expect(screen.getByText('甲、乙')).toBeVisible();
    expect(screen.getByText(report.awards[0]!.comment)).toBeVisible();
    expect(screen.getByText(/双方各猜过对方至少一次/)).toBeVisible();
  });

  it('实名全桌局展示同题差距和已互选标签，不展示预测方向', () => {
    const mode = { targetMode: 'table', table: { visibility: 'named' } };
    const { rerender } = render(view(mode));
    expect(screen.getByText(/私下选择伴侣/)).toBeVisible();
    rerender(
      view({
        ...mode,
        stage: 'finished',
        relationships: {
          ...report,
          awards: [],
          pairs: [{ a: '0', b: '1', partner: true, count: 2, mean: 5.5 }]
        }
      })
    );
    expect(screen.getByText('2 次 · 平均同题差距 5.50 点')).toBeVisible();
    expect(screen.getByText('伴侣')).toBeVisible();
    expect(screen.queryByText('单向预测')).not.toBeInTheDocument();
    expect(screen.getByText('本场暂无称号')).toBeVisible();
    expect(screen.getByText(/至少需要两次有效回答/)).toBeVisible();
  });

  it('长榜默认只展示前三条，展开可查看剩余预测', async () => {
    const user = userEvent.setup();
    const directions = [
      ['0', '1'],
      ['1', '0'],
      ['0', '2'],
      ['2', '1']
    ].map(([from, to]) => ({ from, to, count: 1, mean: 4 }));
    render(view({ stage: 'finished', relationships: { ...report, directions } }));
    expect(screen.getByText('甲 猜 丙')).toBeVisible();
    expect(screen.getByText('丙 猜 乙')).not.toBeVisible();
    await user.click(screen.getByText('其余 1 条'));
    expect(screen.getByText('丙 猜 乙')).toBeVisible();
  });
});
