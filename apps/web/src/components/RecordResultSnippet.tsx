import type { GameRecordDetail } from '@xigames/shared';
import { FakeArtistArtwork, type ArtworkStroke } from './FakeArtistArtwork';

export function RecordResultSnippet({ detail }: { detail: GameRecordDetail }) {
  const r = detail.result;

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
    return (
      <div className="space-y-1 text-xs" style={{ color: 'var(--text-muted)' }}>
        <div>
          数字区间 {String(r.initialMin ?? 1)}~{String(r.initialMax ?? 100)} · 炸弹{' '}
          <span style={{ color: 'var(--accent-danger)' }}>{String(r.secretBomb ?? '')}</span> · 共猜{' '}
          {String(r.guessCount ?? 0)} 次
        </div>
        {typeof r.punishment === 'string' && r.punishment && <div>惩罚：{r.punishment}</div>}
      </div>
    );
  }

  if (detail.gameId === 'truth-or-dare' && Array.isArray(r.items)) {
    const items = r.items as Array<{ choice?: string; text?: string; status?: string }>;
    return (
      <div className="space-y-1 text-xs" style={{ color: 'var(--text-muted)' }}>
        {items.slice(0, 5).map((item, idx) => (
          <div key={idx} className="truncate">
            [{item.choice === 'dare' ? '大冒险' : '真心话'}] {item.text}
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
    const fakePlayerName = typeof r.fakePlayerName === 'string' ? r.fakePlayerName : '未知';
    const turnOrder = Array.isArray(r.turnOrder) ? (r.turnOrder as string[]) : [];
    const playerColors =
      r.playerColors && typeof r.playerColors === 'object'
        ? (r.playerColors as Record<string, { hex?: string }>)
        : {};

    const posterOptions =
      rawStrokes.length > 0
        ? {
            strokes: rawStrokes,
            secretWord,
            fakeWord,
            category,
            fakePlayerName,
            winnerText: detail.winnerSummary,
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
          平民主题：<span style={{ color: 'var(--text-primary)' }}>{secretWord}</span>
          {fakeWord && (
            <>
              {' '}
              · 卧底词：<span style={{ color: 'var(--accent-danger)' }}>{fakeWord}</span>
            </>
          )}
          （{category}） · 卧底：{fakePlayerName} · 共 {String(r.strokeCount ?? 0)} 笔
        </div>
        {fakeGuess?.guess && (
          <div>
            卧底反猜：「{fakeGuess.guess}」（{fakeGuess.correct ? '命中' : '未中'}
            {fakeGuess.feedback ? ` · ${fakeGuess.feedback}` : ''}）
          </div>
        )}
        {rawStrokes.length > 0 && (
          <FakeArtistArtwork
            strokes={rawStrokes}
            playerNames={playerNames}
            posterOptions={posterOptions}
            compact
          />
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

  return null;
}
