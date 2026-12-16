import type { GameRecordDetail } from '@xigames/shared';
import {
  downloadBlindGalleryPoster,
  FakeArtistArtwork,
  renderArtworkStroke,
  type ArtworkStroke
} from './FakeArtistArtwork';

function objectItems(value: unknown): Record<string, unknown>[] {
  if (!Array.isArray(value)) return [];
  return value.filter((item) => item && typeof item === 'object' && !Array.isArray(item));
}

function historicalSummary(gameId: string, result: Record<string, unknown>): string[] {
  const lines: string[] = [];
  if (typeof result.winReason === 'string' && result.winReason)
    lines.push(`结算说明：${result.winReason}`);
  if (typeof result.summary === 'string' && result.summary) lines.push(result.summary);
  if (gameId === 'turtle-soup') {
    if (typeof result.surface === 'string') lines.push(`汤面：${result.surface}`);
    if (typeof result.truth === 'string') lines.push(`汤底：${result.truth}`);
  } else if (gameId === 'bluff') {
    for (const question of objectItems(result.questions).slice(0, 6)) {
      if (typeof question.realAnswer !== 'string') continue;
      const title = typeof question.promptTitle === 'string' ? `《${question.promptTitle}》` : '';
      lines.push(`${title}真相：${question.realAnswer}`);
    }
  } else if (gameId === 'draw-chain') {
    for (const chain of objectItems(result.chainHighlights).slice(0, 6)) {
      if (typeof chain.startText === 'string' && typeof chain.endText === 'string') {
        lines.push(`${chain.startText} → ${chain.endText}`);
      }
    }
  } else if (gameId === 'infinite-script' && typeof result.epilogue === 'string') {
    lines.push(result.epilogue);
  }
  return lines;
}

export function RecordResultSnippet({ detail }: { detail: GameRecordDetail }) {
  const r = detail.result ?? {};

  if (detail.gameId === 'party-toolbox') {
    const scores = objectItems(r.scoreEntries).flatMap((entry) => {
      if (typeof entry.name !== 'string' || typeof entry.score !== 'number') return [];
      const player = detail.players.find((p) => p.playerSeatId === entry.playerId);
      return [
        { name: player?.nickname ?? entry.name, score: entry.score, offline: !entry.playerId }
      ];
    });
    const labels = objectItems(r.wheelHistory).flatMap((spin) =>
      typeof spin.label === 'string' && spin.label ? [spin.label] : []
    );
    if (!scores.length && !labels.length) return null;
    return (
      <div className="space-y-2 text-xs" style={{ color: 'var(--text-muted)' }}>
        {scores.length > 0 && (
          <div className="space-y-1">
            <div>记分板</div>
            <ul className="grid grid-cols-1 gap-x-4 gap-y-1 sm:grid-cols-2">
              {scores.map((entry, index) => (
                <li key={index} className="flex items-baseline justify-between gap-2">
                  <span className="break-all">
                    <span style={{ color: 'var(--text-primary)' }}>{entry.name}</span>
                    {entry.offline && ' · 线下'}
                  </span>
                  <span
                    className="shrink-0 tabular-nums"
                    style={{ color: 'var(--accent-primary)' }}
                  >
                    {entry.score} 分
                  </span>
                </li>
              ))}
            </ul>
          </div>
        )}
        {labels.length > 0 && <div className="break-all">转盘结果：{labels.join(' → ')}</div>}
      </div>
    );
  }

  if (detail.gameId === 'undercover') {
    return (
      <div className="space-y-1 text-xs" style={{ color: 'var(--text-muted)' }}>
        {typeof r.winReason === 'string' && <div>结算说明：{r.winReason}</div>}
        <div>
          平民词：
          <span style={{ color: 'var(--text-primary)' }}>{String(r.civilianWord ?? '')}</span> ·
          卧底词：
          <span style={{ color: 'var(--text-primary)' }}>{String(r.undercoverWord ?? '')}</span> ·
          共 {String(r.rounds ?? 1)} 轮
        </div>
      </div>
    );
  }

  if (detail.gameId === 'one-night-werewolf') {
    const eliminated = Array.isArray(r.eliminatedNames)
      ? (r.eliminatedNames as unknown[]).map(String)
      : [];
    const highlights = Array.isArray(r.nightHighlights)
      ? (r.nightHighlights as unknown[]).map(String)
      : [];
    return (
      <div className="space-y-1 text-xs" style={{ color: 'var(--text-muted)' }}>
        {typeof r.winReason === 'string' && <div>结算说明：{r.winReason}</div>}
        <div>
          换牌次数：{String(r.swapCount ?? 0)} 次 · 出局：
          <span style={{ color: 'var(--text-primary)' }}>
            {eliminated.length > 0 ? eliminated.join('、') : '无人出局'}
          </span>
        </div>
        {highlights.length > 0 && (
          <div className="space-y-0.5 pt-0.5">
            {highlights.slice(0, 4).map((line, idx) => (
              <div key={idx} className="truncate">
                • {line}
              </div>
            ))}
          </div>
        )}
      </div>
    );
  }

  if (detail.gameId === 'number-bomb') {
    const secretBombs = Array.isArray(r.secretBombs) ? (r.secretBombs as number[]) : null;
    const firstHit =
      r.firstHit && typeof r.firstHit === 'object'
        ? (r.firstHit as { bomb?: number; punishment?: string })
        : null;
    return (
      <div className="space-y-1 text-xs" style={{ color: 'var(--text-muted)' }}>
        <div>
          数字区间 {String(r.initialMin ?? 1)}~{String(r.initialMax ?? 100)} ·{' '}
          {secretBombs && secretBombs.length > 1 ? (
            <>
              双炸弹{' '}
              <span style={{ color: 'var(--accent-danger)' }}>{secretBombs.join(' / ')}</span>
            </>
          ) : (
            <>
              炸弹{' '}
              <span style={{ color: 'var(--accent-danger)' }}>{String(r.secretBomb ?? '')}</span>
            </>
          )}{' '}
          · 共猜 {String(r.guessCount ?? 0)} 次
        </div>
        {firstHit && typeof firstHit.bomb === 'number' && (
          <div>
            首雷（{firstHit.bomb}）小惩罚：{firstHit.punishment ?? '无'}
          </div>
        )}
        {typeof r.punishment === 'string' && r.punishment && <div>惩罚：{r.punishment}</div>}
      </div>
    );
  }

  if (detail.gameId === 'truth-or-dare' && Array.isArray(r.items)) {
    const items = r.items as Array<{ choice?: string | null; text?: string; status?: string }>;
    return (
      <div className="space-y-1 text-xs" style={{ color: 'var(--text-muted)' }}>
        {items.slice(0, 5).map((item, idx) => (
          <div key={idx} className="truncate">
            [{item.choice === null ? '未选题' : item.choice === 'dare' ? '大冒险' : '真心话'}]{' '}
            {item.text}
          </div>
        ))}
      </div>
    );
  }

  if (detail.gameId === 'taboo-head') {
    const cardsSummary = Array.isArray(r.cardsSummary)
      ? (r.cardsSummary as Array<{ playerName?: string; cards?: string[]; score?: number }>)
      : [];
    return (
      <div className="space-y-1 text-xs" style={{ color: 'var(--text-muted)' }}>
        {typeof r.winReason === 'string' && <div>结算说明：{r.winReason}</div>}
        {cardsSummary.slice(0, 6).map((item, idx) => (
          <div key={idx} className="truncate">
            {item.playerName}（{String(item.score ?? 0)}分）：
            {(item.cards ?? []).join(' / ') || '无'}
          </div>
        ))}
      </div>
    );
  }

  if (detail.gameId === 'codenames') {
    const clueSummary = Array.isArray(r.clueSummary)
      ? (r.clueSummary as Array<{
          round?: number;
          team?: string;
          word?: string;
          count?: number;
          unlimited?: boolean;
          guesses?: Array<{ word?: string }>;
        }>)
      : [];
    return (
      <div className="space-y-1 text-xs" style={{ color: 'var(--text-muted)' }}>
        {typeof r.winReason === 'string' && <div>结算说明：{r.winReason}</div>}
        <div>
          主题：{typeof r.themeLabel === 'string' ? r.themeLabel : '任意主题'} · 杀手词：
          {typeof r.assassinWord === 'string' && r.assassinWord ? r.assassinWord : '未知'}
        </div>
        {clueSummary.slice(0, 4).map((item, idx) => (
          <div key={idx} className="truncate">
            第{String(item.round ?? idx + 1)}轮 {item.team === 'red' ? '红队' : '蓝队'}「{item.word}
            ·{item.unlimited ? '∞' : String(item.count ?? 0)}」→{' '}
            {(item.guesses ?? []).map((g) => g.word).join('、') || '未翻牌'}
          </div>
        ))}
      </div>
    );
  }

  if (detail.gameId === 'fake-artist') {
    const fakeGuess =
      r.fakeGuess && typeof r.fakeGuess === 'object'
        ? (r.fakeGuess as {
            guess?: string;
            correct?: boolean;
            judgedBy?: string;
            feedback?: string;
          })
        : null;
    const rawStrokes = Array.isArray(r.strokes) ? (r.strokes as ArtworkStroke[]) : [];
    const playerNames: Record<string, string> = {};
    if (r.playerNames && typeof r.playerNames === 'object') {
      for (const [k, v] of Object.entries(r.playerNames as Record<string, unknown>)) {
        if (typeof v === 'string') playerNames[k] = v;
      }
    }
    for (const p of detail.players) {
      if (p.playerSeatId) {
        playerNames[p.playerSeatId] = p.nickname;
      }
    }

    const secretWord = typeof r.secretWord === 'string' ? r.secretWord : '未知';
    const fakeWord = typeof r.fakeWord === 'string' && r.fakeWord ? r.fakeWord : null;
    const category = typeof r.category === 'string' ? r.category : '未知大类';
    const fakePlayerId = typeof r.fakePlayerId === 'string' ? r.fakePlayerId : '';
    const fakePlayerName =
      playerNames[fakePlayerId] ??
      (typeof r.fakePlayerName === 'string' ? r.fakePlayerName : '未知');
    const turnOrder = Array.isArray(r.turnOrder) ? (r.turnOrder as string[]) : [];
    const playerColors =
      r.playerColors && typeof r.playerColors === 'object'
        ? (r.playerColors as Record<string, { hex?: string }>)
        : {};

    const canvasStyle =
      r.canvasStyle === 'anonymous-relay' || r.canvasStyle === 'simultaneous-blind'
        ? r.canvasStyle
        : 'relay';
    const styleLabel =
      canvasStyle === 'simultaneous-blind'
        ? '全员同时盲画'
        : canvasStyle === 'anonymous-relay'
          ? '匿名画笔接力'
          : '经典彩笔接力';
    const blindArtworks = Array.isArray(r.blindArtworks)
      ? (r.blindArtworks as Array<{
          id?: string;
          code?: string;
          playerId?: string;
          strokes?: Array<{ color: string; width: number; points: Array<[number, number]> }>;
        }>)
      : [];
    const awards = Array.isArray(r.awards)
      ? (r.awards as Array<{
          id?: string;
          title?: string;
          detail?: string;
          winnerPlayerId?: string | null;
        }>)
      : [];
    const suspectSummary =
      r.suspectStrokeSummary && typeof r.suspectStrokeSummary === 'object'
        ? (r.suspectStrokeSummary as {
            topStrokeIds?: string[];
            topAuthors?: Record<string, string>;
          })
        : null;
    const suspectStrokeNote =
      suspectSummary?.topStrokeIds && suspectSummary.topStrokeIds.length > 0
        ? suspectSummary.topStrokeIds
            .map((sid) => {
              const idx = rawStrokes.findIndex((s) => s.id === sid);
              const aid = suspectSummary.topAuthors?.[sid];
              return `第 #${idx >= 0 ? idx + 1 : '?'} 笔（${aid ? (playerNames[aid] ?? '画手') : '画手'}）`;
            })
            .join('、')
        : undefined;

    const posterOptions =
      rawStrokes.length > 0
        ? {
            strokes: rawStrokes,
            secretWord,
            fakeWord,
            category,
            fakePlayerName,
            winnerText: detail.winnerSummary,
            suspectStrokeNote,
            legend: (turnOrder.length > 0 ? turnOrder : Object.keys(playerNames)).map((pid) => ({
              name: playerNames[pid] ?? '画手',
              color: playerColors[pid]?.hex ?? '#00C2FF',
              isFake: pid === fakePlayerId
            }))
          }
        : undefined;

    return (
      <div className="space-y-1.5 text-xs" style={{ color: 'var(--text-muted)' }}>
        {typeof r.winReason === 'string' && <div>结算说明：{r.winReason}</div>}
        <div>
          玩法：{styleLabel} · 平民主题：
          <span style={{ color: 'var(--text-primary)' }}>{secretWord}</span>
          {fakeWord && (
            <>
              {' '}
              · 卧底词：<span style={{ color: 'var(--accent-danger)' }}>{fakeWord}</span>
            </>
          )}
          （{category}） · 卧底：{fakePlayerName} · 共 {String(r.strokeCount ?? 0)} 笔
        </div>
        {suspectStrokeNote && <div>关键笔指认：{suspectStrokeNote}</div>}
        {fakeGuess?.guess && (
          <div>
            卧底反猜：「{fakeGuess.guess}」（{fakeGuess.correct ? '命中' : '未中'}
            {fakeGuess.feedback ? ` · ${fakeGuess.feedback}` : ''}）
          </div>
        )}
        {awards.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {awards.map((a, idx) => (
              <span
                key={a.id ?? idx}
                className="rounded-lg border px-2 py-0.5"
                style={{ borderColor: 'var(--border-subtle)', background: 'var(--bg-elevated)' }}
              >
                {a.title}：{a.winnerPlayerId ? `${playerNames[a.winnerPlayerId] ?? '画手'} · ` : ''}
                {a.detail}
              </span>
            ))}
          </div>
        )}
        {canvasStyle === 'simultaneous-blind' && blindArtworks.length > 0 ? (
          <div className="space-y-2 pt-1">
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {blindArtworks.map((art, idx) => {
                const authorName = art.playerId ? (playerNames[art.playerId] ?? '画手') : '画手';
                const isFakeArt = Boolean(art.playerId && art.playerId === fakePlayerId);
                return (
                  <div
                    key={art.id ?? idx}
                    className="rounded-xl border p-1.5 space-y-1"
                    style={{
                      borderColor: isFakeArt ? 'var(--accent-danger)' : 'var(--border-subtle)',
                      background: 'var(--bg-elevated)'
                    }}
                  >
                    <div className="truncate">
                      {art.code ?? `作品 ${idx + 1}`} · {authorName}
                      {isFakeArt ? ' [卧底]' : ''}
                    </div>
                    <svg
                      viewBox="0 0 1000 1000"
                      className="w-full aspect-square rounded-lg border"
                      style={{
                        borderColor: 'var(--border-subtle)',
                        background: 'var(--bg-surface)'
                      }}
                    >
                      {(art.strokes ?? []).map((s, sIdx) =>
                        renderArtworkStroke(
                          {
                            id: `rec-blind-${idx}-${sIdx}`,
                            round: 1,
                            turnIndex: sIdx,
                            playerId: art.playerId ?? 'anonymous',
                            color: s.color,
                            width: s.width,
                            points: s.points
                          },
                          false
                        )
                      )}
                    </svg>
                  </div>
                );
              })}
            </div>
            <button
              type="button"
              onClick={() =>
                downloadBlindGalleryPoster({
                  artworks: blindArtworks.map((art, idx) => ({
                    code: art.code ?? `作品 ${idx + 1}`,
                    authorName: art.playerId ? (playerNames[art.playerId] ?? '画手') : undefined,
                    isFake: Boolean(art.playerId && art.playerId === fakePlayerId),
                    strokes: art.strokes ?? []
                  })),
                  secretWord,
                  fakeWord,
                  category,
                  winnerText: detail.winnerSummary,
                  awards: awards.map((a) => ({
                    title: a.title ?? '奖项',
                    detail: a.detail ?? '',
                    winnerName: a.winnerPlayerId
                      ? (playerNames[a.winnerPlayerId] ?? '画手')
                      : undefined
                  })),
                  showAuthors: true
                })
              }
              className="rounded-lg border px-2.5 py-1 text-xs"
              style={{ borderColor: 'var(--border-subtle)', background: 'var(--bg-elevated)' }}
            >
              导出盲画海报
            </button>
          </div>
        ) : (
          rawStrokes.length > 0 && (
            <FakeArtistArtwork
              strokes={rawStrokes}
              playerNames={playerNames}
              posterOptions={posterOptions}
              compact
            />
          )
        )}
      </div>
    );
  }

  if (detail.gameId === 'wavelength') {
    const highlights = Array.isArray(r.roundHighlights)
      ? (r.roundHighlights as Array<{
          round?: number;
          psychicName?: string;
          left?: string;
          right?: string;
          clue?: string;
          targetValue?: number;
          maxGuessScore?: number;
        }>)
      : [];
    return (
      <div className="space-y-1 text-xs" style={{ color: 'var(--text-muted)' }}>
        <div>
          最高得分：{String(r.topScore ?? 0)} 分 · 共 {String(r.roundsPlayed ?? 0)} 轮
        </div>
        {highlights.slice(0, 3).map((item, idx) => (
          <div key={item.round ?? idx} className="truncate">
            第 {String(item.round ?? idx + 1)} 轮 {item.left ?? ''}↔{item.right ?? ''}：「
            {item.clue ?? ''}」（靶心 {String(item.targetValue ?? '--')}）
          </div>
        ))}
      </div>
    );
  }

  if (detail.gameId === 'most-likely') {
    const awards = objectItems(r.awards);
    const highlights = objectItems(r.roundHighlights);
    return (
      <div className="space-y-1 text-xs" style={{ color: 'var(--text-muted)' }}>
        <div>共完成 {String(r.completedRounds ?? highlights.length)} 轮匿名投票</div>
        {awards.slice(0, 3).map((a, idx) => (
          <div key={idx} className="truncate">
            {String(a.title ?? '')}：{Array.isArray(a.names) ? a.names.join('、') : ''}（
            {String(a.metricLabel ?? '')}）
          </div>
        ))}
      </div>
    );
  }

  if (detail.gameId === 'tall-tales') {
    const rounds = objectItems(r.roundSummaries);
    return (
      <div className="space-y-1 text-xs" style={{ color: 'var(--text-muted)' }}>
        <div>
          有效讲述 {String(r.completedRounds ?? 0)} 轮
          {Number(r.skippedRounds ?? 0) > 0 ? ` · 跳过 ${String(r.skippedRounds)} 轮` : ''}
        </div>
        {rounds.slice(0, 4).map((item, idx) => (
          <div key={idx} className="truncate">
            第 {String(item.round ?? idx + 1)} 轮 {String(item.speakerName ?? '')}：
            {item.skipped
              ? '已跳过'
              : `${item.claim === 'truth' ? '真话' : '瞎编'}（骗过 ${String(item.fooledCount ?? 0)} 人 · 识破 ${String(item.correctCount ?? 0)} 人）`}
          </div>
        ))}
      </div>
    );
  }

  if (detail.gameId === 'duo-sync') {
    return (
      <div className="space-y-1 text-xs" style={{ color: 'var(--text-muted)' }}>
        <div>
          有效对局 {String(r.validRounds ?? 0)} 轮 · 默契同选 {String(r.syncedRounds ?? 0)} 次
        </div>
      </div>
    );
  }

  if (detail.gameId === 'secret-missions') {
    return (
      <div className="space-y-1 text-xs" style={{ color: 'var(--text-muted)' }}>
        <div>
          成功结算 {String(r.approvedCount ?? 0)} 次 · 累计发起裁定 {String(r.totalClaims ?? 0)} 次
        </div>
      </div>
    );
  }

  if (detail.gameId === 'minority-night') {
    return (
      <div className="space-y-1 text-xs" style={{ color: 'var(--text-muted)' }}>
        <div>
          有效对局 {String(r.validRounds ?? 0)} 轮
          {Number(r.voidedRounds ?? 0) > 0 ? ` · 作废 ${String(r.voidedRounds)} 轮` : ''}
        </div>
      </div>
    );
  }

  if (detail.gameId === 'who-said-it') {
    return (
      <div className="space-y-1 text-xs" style={{ color: 'var(--text-muted)' }}>
        <div>
          完成 {String(r.completedRounds ?? 0)} 轮 · 收集 {String(r.totalAnswers ?? 0)} 条匿名回答 ·
          总命中 {String(r.totalHits ?? 0)} 次
        </div>
      </div>
    );
  }

  // 下线玩法没有当前游戏插件，仍可按历史字段展示留存内容
  const lines = historicalSummary(detail.gameId, r);
  return lines.length > 0 ? (
    <div className="space-y-1 break-words text-xs" style={{ color: 'var(--text-muted)' }}>
      {lines.map((line, index) => (
        <div key={index}>{line}</div>
      ))}
    </div>
  ) : null;
}
