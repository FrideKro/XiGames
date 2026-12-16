import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { fakeArtistModule, type FakeArtistClientState } from '@xigames/games';
import { DynamicConfigForm } from '../components/DynamicConfigForm';
import { FakeArtistView } from './FakeArtistView';

const players = ['甲', '乙', '丙', '丁'].map((name, i) => ({
  id: `id-${i}`,
  name,
  avatar: name,
  isAdmin: i === 0,
  isGuest: false,
  ready: true,
  online: true,
  joinedAt: i
}));

function createView() {
  const game = fakeArtistModule.createInitialState({
    players,
    config: fakeArtistModule.defaultConfig,
    now: Date.now(),
    seed: { category: '水果', word: '西瓜' }
  });
  const selfPlayerId = game.fakePlayerId;
  const state = fakeArtistModule.projectState(game, selfPlayerId);
  const onAction = vi.fn<() => Promise<boolean>>().mockResolvedValue(true);
  const view = (changes: Partial<FakeArtistClientState> = {}) => (
    <FakeArtistView
      players={players}
      selfPlayerId={selfPlayerId}
      isAdmin={false}
      state={{ ...state, currentDrawerId: selfPlayerId, currentTurnIndex: 3, ...changes }}
      onAction={onAction}
      onRestart={vi.fn()}
    />
  );
  const { rerender } = render(view());
  const board = screen.getByLabelText('共享画布');
  vi.spyOn(board, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 250, 250));
  return {
    board,
    onAction,
    selfPlayerId,
    update: (patch: Partial<FakeArtistClientState>) => rerender(view(patch))
  };
}

const start = { pointerId: 1, pointerType: 'touch', button: 0, clientX: 25, clientY: 50 };
const end = { ...start, clientX: 50, clientY: 100 };
function drawLine(board: HTMLElement) {
  fireEvent.pointerDown(board, start);
  fireEvent.pointerMove(board, end);
  fireEvent.pointerUp(board, end);
}

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('卧底画画', () => {
  it.each([
    [true, 'always'],
    [false, 'off'],
    [undefined, 'auto']
  ] as const)('首位保护回显旧值 %s 并支持手动覆盖与恢复自动', (avoidFirstFake, expected) => {
    const onChange = vi.fn();
    render(
      <DynamicConfigForm
        gameId="fake-artist"
        fields={fakeArtistModule.configFields.filter((f) => f.key === 'avoidFirstFake')}
        value={{ mode: 'similar-word', avoidFirstFake }}
        onChange={onChange}
      />
    );
    const select = screen.getByRole('combobox');
    expect(select).toHaveValue(expected);
    expect(screen.getByText(/优先于自动规则/)).toBeVisible();
    for (const value of ['always', 'off', 'auto']) {
      fireEvent.change(select, { target: { value } });
      expect(onChange).toHaveBeenLastCalledWith({ mode: 'similar-word', avoidFirstFake: value });
    }
  });

  it('相近词首位只显示作画顺序，长按查看自己的词，取消即隐藏', () => {
    const { selfPlayerId, update } = createView();
    const order = [selfPlayerId, ...players.map((p) => p.id).filter((id) => id !== selfPlayerId)];
    update({
      mode: 'similar-word',
      myRole: 'unknown',
      myWord: '斑马',
      turnOrder: order,
      roundTurnOrder: order,
      currentTurnIndex: 0
    });
    const card = screen.getByRole('button', { name: /身份未知/ });
    expect(screen.getByText(/^1\. .*（我）/)).toBeVisible();
    expect(screen.queryByText('斑马')).toBeNull();
    fireEvent.pointerDown(card, start);
    expect(card).toHaveTextContent('斑马');
    expect(card).not.toHaveTextContent('你是卧底');
    fireEvent.pointerCancel(card, start);
    expect(card).not.toHaveTextContent('斑马');
  });

  it('经典卧底身份仅长按可见，松手后标题和提示均不剧透', () => {
    createView();
    const card = screen.getByRole('button', { name: /绘画词牌/ });
    expect(card).not.toHaveTextContent('卧底');
    fireEvent.pointerDown(card, start);
    expect(card).toHaveTextContent('你是卧底画家');
    fireEvent.pointerUp(card, start);
    expect(card).not.toHaveTextContent('卧底');
  });

  it('取消或丢失捕获不生成草稿，单点可手动提交但不会自动交卷', async () => {
    vi.useFakeTimers();
    const { board, onAction } = createView();
    fireEvent.pointerDown(board, start);
    fireEvent.pointerMove(board, end);
    fireEvent.pointerCancel(board, end);
    expect(screen.queryByText('确认落笔')).not.toBeInTheDocument();
    fireEvent.pointerDown(board, start);
    fireEvent.pointerMove(board, end);
    fireEvent.lostPointerCapture(board, end);
    expect(screen.queryByText('确认落笔')).not.toBeInTheDocument();
    fireEvent.pointerDown(board, start);
    fireEvent.pointerUp(board, start);
    await act(() => vi.advanceTimersByTimeAsync(59_000));
    expect(onAction).not.toHaveBeenCalled();
    await act(async () => fireEvent.click(screen.getByText('确认落笔')));
    expect(onAction).toHaveBeenCalledWith(
      'submit-stroke',
      expect.objectContaining({ points: [[100, 200]] })
    );
  });

  it('待确认时允许滚动且误触不覆盖原稿，超时前只自动发送一次，失败后可手动重试', async () => {
    vi.useFakeTimers();
    const { board, onAction } = createView();
    onAction.mockResolvedValueOnce(false);
    drawLine(board);
    expect(board).toHaveClass('touch-pan-y');
    fireEvent.pointerDown(board, end);
    fireEvent.pointerUp(board, end);
    fireEvent.lostPointerCapture(board, end);
    await act(() => vi.advanceTimersByTimeAsync(58_800));
    expect(onAction).toHaveBeenCalledWith('submit-stroke', {
      expectedRound: 1,
      expectedTurnIndex: 3,
      width: 10,
      points: [
        [100, 200],
        [200, 400]
      ]
    });
    expect(screen.getByRole('alert')).toHaveTextContent('草稿已保留');
    await act(() => vi.advanceTimersByTimeAsync(400));
    expect(onAction).toHaveBeenCalledTimes(1);
    await act(async () => fireEvent.click(screen.getByText('确认落笔')));
    expect(onAction).toHaveBeenCalledTimes(2);
    expect(onAction.mock.calls[1]).toEqual(onAction.mock.calls[0]);
    expect(screen.queryByText('确认落笔')).not.toBeInTheDocument();
  });

  it('手动提交异常保留草稿，明确重画后才能覆盖，旧回合回执不会影响蛇形下一笔', async () => {
    const { board, onAction, update } = createView();
    let finishSubmit!: (result: boolean) => void;
    const pending = new Promise<boolean>((resolve) => {
      finishSubmit = resolve;
    });
    onAction.mockRejectedValueOnce(new Error('断线')).mockReturnValueOnce(pending);
    drawLine(board);
    await act(async () => fireEvent.click(screen.getByText('确认落笔')));
    expect(screen.getByRole('alert')).toBeInTheDocument();
    fireEvent.click(screen.getByText('重画这笔'));
    expect(board).toHaveClass('touch-none');
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    drawLine(board);
    fireEvent.click(screen.getByText('确认落笔'));
    update({ currentRound: 2, currentTurnIndex: 0 });
    drawLine(board);
    await act(async () => finishSubmit(true));
    await act(async () => fireEvent.click(screen.getByText('确认落笔')));
    expect(onAction).toHaveBeenLastCalledWith(
      'submit-stroke',
      expect.objectContaining({ expectedRound: 2, expectedTurnIndex: 0 })
    );
  });

  it('投票时回退到零笔并高亮玩家，进入反猜后全图正常展示', () => {
    const { board, update, selfPlayerId } = createView();
    const strokes: FakeArtistClientState['strokes'] = players.slice(0, 2).map((p, i) => ({
      id: `s-${i}`,
      playerId: p.id,
      round: 1,
      turnIndex: i,
      width: 10,
      color: '#345678',
      points: [[10, 20]],
      createdAt: i
    }));
    update({ stage: 'voting', currentDrawerId: null, strokes });
    fireEvent.click(screen.getByRole('button', { name: /\d\. 甲/ }));
    expect(board.querySelector('circle[opacity="0.16"]')).toBeInTheDocument();
    fireEvent.click(screen.getByLabelText('上一笔'));
    fireEvent.click(screen.getByLabelText('上一笔'));
    expect(board.querySelectorAll('circle')).toHaveLength(0);
    update({
      stage: 'fake-guess',
      currentDrawerId: null,
      strokes,
      caughtFakePlayerId: selfPlayerId
    });
    expect(board.querySelectorAll('circle[opacity="0.96"]')).toHaveLength(2);
    expect(within(board.parentElement!).queryByText(/第.*笔/)).not.toBeInTheDocument();
  });

  it('匿名画笔模式在指认阶段隐藏作者并允许标记可疑笔画', () => {
    const { onAction, update } = createView();
    const anonStrokes: FakeArtistClientState['strokes'] = [
      {
        id: 'anon-1',
        playerId: 'anonymous',
        round: 0,
        turnIndex: 0,
        width: 8,
        color: '#E2E8F0',
        points: [
          [10, 20],
          [80, 90]
        ],
        createdAt: 0
      },
      {
        id: 'anon-2',
        playerId: 'anonymous',
        round: 0,
        turnIndex: 1,
        width: 8,
        color: '#E2E8F0',
        points: [
          [20, 30],
          [90, 100]
        ],
        createdAt: 0
      }
    ];
    update({
      stage: 'suspect-stroke',
      canvasStyle: 'anonymous-relay',
      isAnonymousHidden: true,
      currentDrawerId: null,
      turnOrder: [],
      roundTurnOrder: [],
      playerColors: {},
      strokes: anonStrokes
    });
    expect(screen.getByText('匿名画笔')).toBeInTheDocument();
    expect(screen.getByText('指认最可疑的一笔')).toBeInTheDocument();
    fireEvent.click(screen.getByText('第 #2 笔'));
    expect(onAction).not.toHaveBeenCalled();
    fireEvent.click(screen.getByText('确认标记第 #2 笔为最可疑'));
    expect(onAction).toHaveBeenCalledWith('submit-suspect-stroke', { strokeId: 'anon-2' });
  });

  it('同时盲画画展支持按作品投票与票选最佳艺术品', () => {
    const { onAction, update } = createView();
    update({
      stage: 'voting',
      canvasStyle: 'simultaneous-blind',
      isAnonymousHidden: true,
      currentDrawerId: null,
      turnOrder: [],
      roundTurnOrder: [],
      playerColors: {},
      blindArtworks: [
        {
          id: 'art-1',
          code: '作品 A',
          playerId: null,
          isMine: true,
          strokes: [
            {
              color: '#FF3B6B',
              width: 8,
              points: [
                [10, 10],
                [50, 50]
              ]
            }
          ]
        },
        {
          id: 'art-2',
          code: '作品 B',
          playerId: null,
          isMine: false,
          strokes: [
            {
              color: '#00C2FF',
              width: 8,
              points: [
                [20, 20],
                [80, 80]
              ]
            }
          ]
        }
      ]
    });
    expect(screen.getByText(/匿名画展 · 按作品投票/)).toBeInTheDocument();
    expect(screen.getByText('不可投自己')).toBeDisabled();
    fireEvent.click(screen.getByText('投卧底'));
    expect(onAction).toHaveBeenCalledWith('submit-vote', { targetArtworkId: 'art-2' });
  });
});
