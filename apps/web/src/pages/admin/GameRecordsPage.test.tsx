import { fireEvent, render, screen, within } from '@testing-library/react';
import type { GameId, GameRecordDetail } from '@xigames/shared';
import { MemoryRouter, Route, Routes } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import { FakeArtistArtwork } from '../../components/FakeArtistArtwork';
import { RecordResultSnippet } from '../../components/RecordResultSnippet';
import { api } from '../../lib/api';
import { ShareLandingPage } from '../ShareLandingPage';
import { GameRecordsPage } from './GameRecordsPage';

vi.mock('./AdminLayout', () => ({ useAdminContext: () => ({ role: 'admin', games: [] }) }));
vi.mock('../../components/FakeArtistArtwork', () => ({ FakeArtistArtwork: vi.fn(() => null) }));
vi.mock('../../lib/api', () => ({
  api: {
    listRecords: vi.fn(),
    getRecordDetail: vi.fn(),
    deleteRecord: vi.fn(),
    getPublicShare: vi.fn()
  }
}));

const record: GameRecordDetail = {
  id: 'r1',
  gameId: 'party-toolbox',
  gameName: '聚会工具箱',
  roomId: 'room',
  roomTitle: '周末聚会',
  ownerUserId: null,
  ownerName: '房主',
  entryPolicy: 'guest',
  playerCount: 1,
  winnerSummary: '记分领跑：甲队（12 分）',
  topicSummary: '转盘 2 次 · 记账 3 笔',
  startedAt: 1000,
  endedAt: 2000,
  durationSec: 1,
  players: [
    {
      id: 1,
      recordId: 'r1',
      playerSeatId: 'a',
      userId: 'u',
      nickname: '新昵称',
      avatar: 'A',
      isGuest: false,
      roleLabel: null,
      score: 0,
      isWinner: null,
      detail: null
    }
  ],
  result: {
    scoreEntries: [
      { playerId: null, name: '甲队', score: 12 },
      { playerId: 'a', name: '新昵称', score: 0 },
      { playerId: null, name: '乙队', score: -12 },
      null
    ],
    wheelHistory: [{ label: '先手' }, { label: '换座' }, { label: {} }]
  }
};

function mockRecords(total: number, item = record) {
  const rows = Array.from({ length: total }, (_, i) => ({
    ...item,
    id: `r${i + 1}`,
    roomTitle: `聚会 ${i + 1}`
  }));
  vi.mocked(api.listRecords).mockImplementation(async ({ offset = 0, limit = 12 } = {}) => ({
    ok: true,
    total: rows.length,
    records: rows.slice(offset, offset + limit),
    offset,
    limit
  }));
  vi.mocked(api.getRecordDetail).mockImplementation(async (id) => ({
    ok: true,
    record: rows.find((row) => row.id === id)!
  }));
  vi.mocked(api.deleteRecord).mockImplementation(async (id) => {
    rows.splice(
      rows.findIndex((row) => row.id === id),
      1
    );
    return { ok: true };
  });
}

describe('游戏记录和分享复盘', () => {
  it.each([13, 25])('删除第 %i 条后自动加载前一页', async (total) => {
    mockRecords(total);
    render(<GameRecordsPage />);
    for (let i = 1; i < total; i += 12) {
      await screen.findByText(`聚会 ${i}`);
      fireEvent.click(screen.getByRole('button', { name: '下一页' }));
    }
    fireEvent.click(await screen.findByText(`聚会 ${total}`));
    fireEvent.click(await screen.findByText('删除该条记录'));
    fireEvent.click(screen.getByText('确认永久删除'));
    expect(await screen.findByText(`聚会 ${total - 1}`)).toBeInTheDocument();
    expect(vi.mocked(api.listRecords).mock.lastCall?.[0]?.offset).toBe(total - 13);
    expect(screen.queryByText(/暂无符合条件/)).not.toBeInTheDocument();
    if (total === 25) expect(screen.getByText('第 2 / 2 页 · 共 24 条')).toBeInTheDocument();
    else expect(screen.queryByText('下一页')).not.toBeInTheDocument();
  });

  it('详情与公开战报均展示线下队伍负分和转盘结果', async () => {
    mockRecords(1);
    const page = render(<GameRecordsPage />);
    fireEvent.click(await screen.findByText('聚会 1'));
    const dialog = await screen.findByRole('dialog');
    expect(dialog).toHaveTextContent(/乙队.*-12 分/);
    expect(dialog).toHaveTextContent(/先手.*换座/);
    page.unmount();

    vi.mocked(api.getPublicShare).mockResolvedValue({
      ok: true,
      record,
      share: {
        code: 'test',
        title: '测试分享',
        period: 'all',
        recordId: record.id,
        includeLeaderboard: false,
        includeRecords: true,
        includeAchievements: false,
        createdAt: 1,
        expiresAt: null
      }
    });
    const shared = render(
      <MemoryRouter initialEntries={['/s/test']}>
        <Routes>
          <Route path="/s/:code" element={<ShareLandingPage />} />
        </Routes>
      </MemoryRouter>
    );
    await screen.findByText('测试分享');
    expect(shared.container).toHaveTextContent(/乙队.*-12 分/);
    expect(shared.container).toHaveTextContent(/先手.*换座/);
  });

  it('画作详情和海报使用席位新昵称，主题与猜词原样保留', () => {
    const detail = {
      ...record,
      gameId: 'fake-artist' as const,
      result: {
        secretWord: '旧名',
        fakePlayerId: 'a',
        fakePlayerName: '旧名',
        playerNames: { a: '旧名' },
        fakeGuess: { guess: '旧名' },
        strokes: [{ id: 's', playerId: 'a', points: [[0, 0]] }]
      }
    };
    const { container } = render(<RecordResultSnippet detail={detail} />);
    expect(container).toHaveTextContent('卧底：新昵称');
    expect(container).toHaveTextContent('卧底反猜：「旧名」');
    expect(vi.mocked(FakeArtistArtwork).mock.lastCall?.[0].posterOptions).toMatchObject({
      fakePlayerName: '新昵称',
      secretWord: '旧名',
      legend: [{ name: '新昵称', isFake: true }]
    });
  });

  it.each([
    ['bluff', { questions: [null, { realAnswer: '旧题答案' }] }, '旧题答案'],
    ['draw-chain', { chainHighlights: [{ startText: '原文', endText: '终稿' }] }, '原文 → 终稿'],
    ['infinite-script', { epilogue: '旧剧本结局' }, '旧剧本结局'],
    ['retired', { summary: '历史摘要', winReason: {} }, '历史摘要']
  ] as const)('能安全读取 %s 留存的摘要字段', (gameId, result, text) => {
    const detail = { ...record, gameId: gameId as GameId, result };
    const { container } = render(<RecordResultSnippet detail={detail} />);
    expect(container).toHaveTextContent(text);
  });

  it('下线玩法仍可打开详情，优先显示留存的摘要并忽略未知字段', async () => {
    mockRecords(1, {
      ...record,
      gameId: 'turtle-soup' as GameId,
      gameName: '海龟汤',
      winnerSummary: '成功猜中',
      topicSummary: '旧题',
      result: { surface: '汤面内容', truth: '答案内容', ignored: {} }
    });
    render(<GameRecordsPage />);
    fireEvent.click(await screen.findByText('聚会 1'));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText('成功猜中')).toBeInTheDocument();
    expect(dialog).toHaveTextContent('旧题');
    expect(dialog).toHaveTextContent('汤面内容');
    expect(dialog).toHaveTextContent('答案内容');
    expect(dialog).not.toHaveTextContent('[object Object]');
  });
});
