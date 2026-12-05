import type {
  GameRecordDetail,
  GameRecordSummary,
  RecordStatsData,
  StatsPeriod
} from '@xigames/shared';

function formatReportTime(ts: number): string {
  try {
    return new Date(ts).toLocaleString('zh-CN', {
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit'
    });
  } catch {
    return '';
  }
}

function formatDurationLabel(sec: number): string {
  if (sec < 60) return `${sec}秒`;
  const min = Math.floor(sec / 60);
  const rem = sec % 60;
  return rem > 0 ? `${min}分${rem}秒` : `${min}分钟`;
}

export function getPeriodLabel(period: StatsPeriod): string {
  if (period === 'today') return '今日';
  if (period === 'month') return '本月';
  return '全部';
}

export function formatRecordWechatReport(
  record: GameRecordDetail | GameRecordSummary,
  shareUrl?: string
): string {
  const lines: string[] = [
    `🎮【嘻游宝盒战报】${record.gameName} · ${record.roomTitle}`,
    `⏱ ${formatReportTime(record.endedAt)}（用时 ${formatDurationLabel(record.durationSec)}）`,
    `🏆 ${record.winnerSummary}`,
    `📝 ${record.topicSummary}`
  ];

  if (record.players.length > 0) {
    lines.push('', '👥 参局玩家：');
    for (const p of record.players) {
      const outcome = p.isWinner === true ? '✅胜' : p.isWinner === false ? '❌负' : '•';
      const rolePart = p.roleLabel ? `（${p.roleLabel}）` : '';
      const scorePart = p.score !== null ? ` ${p.score}分` : '';
      lines.push(`${p.avatar} ${p.nickname}${rolePart}${scorePart} ${outcome}`);
    }
  }

  if (shareUrl) {
    lines.push('', `🔗 详情回看：${shareUrl}`);
  }

  return lines.join('\n');
}

export function formatStatsWechatReport(
  stats: RecordStatsData,
  title = '聚会战绩总榜',
  shareUrl?: string
): string {
  const periodLabel = getPeriodLabel(stats.period);
  const lines: string[] = [`📊【${title}】（${periodLabel} · 共 ${stats.totalGames} 局）`];

  const activeAchievements = stats.achievements.filter((a) => a.holders.length > 0);
  if (activeAchievements.length > 0) {
    lines.push('', '🏅 趣味成就：');
    for (const ach of activeAchievements) {
      const names = ach.holders.map((h) => `${h.avatar}${h.nickname}`).join('、');
      lines.push(`${ach.emoji} ${ach.title}（${ach.metricLabel}）：${names}`);
    }
  }

  if (stats.leaderboard.length > 0) {
    lines.push('', '🏆 注册玩家总榜：');
    stats.leaderboard.slice(0, 10).forEach((p, idx) => {
      const medal = idx === 0 ? '🥇' : idx === 1 ? '🥈' : idx === 2 ? '🥉' : `${idx + 1}.`;
      lines.push(
        `${medal} ${p.avatar}${p.nickname}｜${p.wins}胜 ${p.winRate}%胜率｜共${p.totalGames}局`
      );
    });
  } else {
    lines.push('', '暂无注册玩家榜单数据');
  }

  if (shareUrl) {
    lines.push('', `🔗 完整战报：${shareUrl}`);
  }

  return lines.join('\n');
}
