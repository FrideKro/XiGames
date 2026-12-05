import type { GameRecordSummary, RecordStatsData } from '@xigames/shared';
import { describe, expect, it } from 'vitest';
import { formatRecordWechatReport, formatStatsWechatReport } from './shareReport';

describe('shareReport', () => {
  it('生成带 Emoji 的单局微信群复盘战报', () => {
    const record: GameRecordSummary = {
      id: 'rec_1',
      roomId: 'rm_1',
      roomTitle: '周六桌游夜',
      ownerUserId: 'u1',
      ownerName: '阿明',
      gameId: 'undercover',
      gameName: '谁是卧底',
      entryPolicy: 'guest',
      playerCount: 2,
      winnerSummary: '平民阵营获胜',
      topicSummary: '词条：火锅 / 麻辣烫',
      startedAt: 1_700_000_000_000,
      endedAt: 1_700_000_120_000,
      durationSec: 120,
      players: [
        {
          playerSeatId: 's1',
          userId: 'u1',
          nickname: '阿明',
          avatar: '🦊',
          isGuest: false,
          roleLabel: '平民',
          score: null,
          isWinner: true
        },
        {
          playerSeatId: 's2',
          userId: null,
          nickname: '小王',
          avatar: '🐼',
          isGuest: true,
          roleLabel: '卧底',
          score: null,
          isWinner: false
        }
      ]
    };

    const text = formatRecordWechatReport(record, 'https://example.com/s/ABCD123456');
    expect(text).toContain('【嘻游宝盒战报】谁是卧底 · 周六桌游夜');
    expect(text).toContain('平民阵营获胜');
    expect(text).toContain('🦊 阿明（平民） ✅胜');
    expect(text).toContain('🐼 小王（卧底） ❌负');
    expect(text).toContain('https://example.com/s/ABCD123456');
  });

  it('生成带成就与排行榜的时段战报', () => {
    const stats: RecordStatsData = {
      period: 'today',
      totalGames: 3,
      totalPlayers: 2,
      leaderboard: [
        {
          userId: 'u1',
          nickname: '阿明',
          avatar: '🦊',
          totalGames: 3,
          wins: 3,
          losses: 0,
          winRate: 100,
          maxWinStreak: 3,
          currentWinStreak: 3,
          favoriteGameName: '谁是卧底'
        }
      ],
      achievements: [
        {
          id: 'streak-master',
          title: '连胜王者',
          emoji: '🔥',
          metricLabel: '3 连胜',
          holders: [{ userId: 'u1', nickname: '阿明', avatar: '🦊' }]
        }
      ]
    };

    const text = formatStatsWechatReport(stats, '今晚战报');
    expect(text).toContain('【今晚战报】（今日 · 共 3 局）');
    expect(text).toContain('🔥 连胜王者（3 连胜）：🦊阿明');
    expect(text).toContain('🥇 🦊阿明｜3胜 100%胜率｜共3局');
  });
});
