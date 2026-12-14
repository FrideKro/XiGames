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

  if (detail.gameId === 'turtle-soup') {
    return (
      <div className="space-y-1.5 text-xs" style={{ color: 'var(--text-muted)' }}>
        {typeof r.surface === 'string' && (
          <div>
            汤面：<span style={{ color: 'var(--text-primary)' }}>{r.surface}</span>
          </div>
        )}
        {typeof r.truth === 'string' && (
          <div>
            汤底：<span style={{ color: 'var(--text-primary)' }}>{r.truth}</span>
          </div>
        )}
        <div>
          提问 {String(r.qaCount ?? 0)} 次 · 猜底 {String(r.guessCount ?? 0)} 次
        </div>
      </div>
    );
  }

  if (detail.gameId === 'bluff' && Array.isArray(r.questions)) {
    const items = r.questions as Array<{
      round?: number;
      promptTitle?: string;
      question?: string;
      realAnswer?: string;
    }>;
    return (
      <div className="space-y-1 text-xs" style={{ color: 'var(--text-muted)' }}>
        {items.slice(0, 6).map((q, idx) => (
          <div key={idx}>
            第{q.round ?? idx + 1}轮《{q.promptTitle}》— 真相：{q.realAnswer}
          </div>
        ))}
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

  if (detail.gameId === 'draw-chain') {
    const highlights = Array.isArray(r.chainHighlights)
      ? (r.chainHighlights as Array<{
          chainId?: string;
          ownerName?: string;
          startText?: string;
          endText?: string;
        }>)
      : [];
    return (
      <div className="space-y-1 text-xs" style={{ color: 'var(--text-muted)' }}>
        <div>
          主题：{typeof r.themeLabel === 'string' ? r.themeLabel : '综合脑洞'} · 共{' '}
          {String(r.totalSteps ?? 0)} 步 · 累计 {String(r.totalLikes ?? 0)} 个赞
        </div>
        {highlights.slice(0, 4).map((item, idx) => (
          <div key={item.chainId ?? idx} className="truncate">
            {item.ownerName ?? `链${idx + 1}`}：「{item.startText ?? ''}」→「
            {item.endText ?? ''}」
          </div>
        ))}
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

  if (detail.gameId === 'infinite-script') {
    const highlights = Array.isArray(r.highlights) ? (r.highlights as unknown[]).map(String) : [];
    return (
      <div className="space-y-1 text-xs" style={{ color: 'var(--text-muted)' }}>
        <div>
          副本：《{String(r.scenarioTitle ?? '未知副本')}》 · 幕数 {String(r.actIndex ?? 1)}/
          {String(r.maxActs ?? 6)} · 危机 {String(r.doom ?? 0)}/{String(r.maxDoom ?? 8)}
        </div>
        {typeof r.epilogue === 'string' && r.epilogue && (
          <div className="line-clamp-2" style={{ color: 'var(--text-primary)' }}>
            {r.epilogue}
          </div>
        )}
        {highlights.slice(0, 3).map((line, idx) => (
          <div key={idx} className="truncate">
            • {line}
          </div>
        ))}
      </div>
    );
  }

  if (detail.gameId === 'sync-pick') {
    const highlights = Array.isArray(r.roundHighlights)
      ? (r.roundHighlights as Array<{
          round?: number;
          prompt?: string;
          matched?: boolean;
          roundScore?: number;
        }>)
      : [];
    return (
      <div className="space-y-1 text-xs" style={{ color: 'var(--text-muted)' }}>
        <div>
          默契度：{String(r.syncRate ?? 0)}% · {String(r.relationTag ?? '灵魂同步')} · 最高连击{' '}
          {String(r.bestStreak ?? 0)}
        </div>
        {typeof r.aiSummary === 'string' && r.aiSummary && (
          <div className="line-clamp-2" style={{ color: 'var(--text-primary)' }}>
            {r.aiSummary}
          </div>
        )}
        {highlights.slice(0, 3).map((item, idx) => (
          <div key={item.round ?? idx} className="truncate">
            第 {String(item.round ?? idx + 1)} 题：{item.prompt ?? ''}（
            {item.matched ? '同频' : '分歧'}）
          </div>
        ))}
      </div>
    );
  }

  if (detail.gameId === 'duo-cipher') {
    const stages = Array.isArray(r.stageHighlights)
      ? (r.stageHighlights as Array<{
          stageNumber?: number;
          mechanismName?: string;
          cleared?: boolean;
          elapsedSeconds?: number;
        }>)
      : [];
    return (
      <div className="space-y-1 text-xs" style={{ color: 'var(--text-muted)' }}>
        <div>
          评级：{String(r.ratingGrade ?? '-')} · {String(r.ratingTitle ?? '双人密码锁')} · 通关{' '}
          {String(r.clearedCount ?? 0)}/{String(r.totalStages ?? 0)} · 最高连击{' '}
          {String(r.bestStreak ?? 0)}
        </div>
        {stages.slice(0, 3).map((item, idx) => (
          <div key={item.stageNumber ?? idx} className="truncate">
            第 {String(item.stageNumber ?? idx + 1)} 关 {item.mechanismName ?? ''}（
            {item.cleared ? `通关 · ${String(item.elapsedSeconds ?? 0)}秒` : '未通关'}）
          </div>
        ))}
      </div>
    );
  }

  if (detail.gameId === 'love-auction') {
    const wonHighlights = Array.isArray(r.wonHighlights)
      ? (r.wonHighlights as Array<{
          round?: number;
          title?: string;
          winnerName?: string | null;
          winningBid?: number;
        }>)
      : [];
    return (
      <div className="space-y-1 text-xs" style={{ color: 'var(--text-muted)' }}>
        <div>
          成交 {String(r.soldCount ?? 0)}/{String(r.totalRounds ?? 0)} 张 · 累计投入{' '}
          {String(r.totalSpent ?? 0)} 筹码
        </div>
        {wonHighlights
          .filter((item) => item.winnerName)
          .slice(0, 3)
          .map((item, idx) => (
            <div key={item.round ?? idx} className="truncate">
              《{item.title ?? ''}》→ {item.winnerName}（{String(item.winningBid ?? 0)} 筹码）
            </div>
          ))}
      </div>
    );
  }

  if (detail.gameId === 'deep-talk') {
    const favorites = Array.isArray(r.favorites)
      ? (r.favorites as Array<{ prompt?: string; tag?: string }>)
      : [];
    return (
      <div className="space-y-1 text-xs" style={{ color: 'var(--text-muted)' }}>
        <div>
          畅聊 {String(r.drawnCount ?? 0)} 题 · 心动收藏 {String(r.favoriteCount ?? 0)} 张 ·
          深挖追问 {String(r.followupTotal ?? 0)} 次
        </div>
        {favorites.slice(0, 2).map((item, idx) => (
          <div key={idx} className="truncate">
            ❤ {item.prompt ?? ''}
          </div>
        ))}
      </div>
    );
  }

  if (detail.gameId === 'guess-who-duo') {
    return (
      <div className="space-y-1 text-xs" style={{ color: 'var(--text-muted)' }}>
        <div>
          主题「{String(r.themeLabel ?? '')}」· 共 {String(r.turnNumber ?? 0)} 回合 · 胜者{' '}
          {String(r.winnerName ?? '')}
        </div>
        <div>
          底牌揭晓：{String(r.winnerSecretTitle ?? '-')} vs {String(r.loserSecretTitle ?? '-')}
        </div>
      </div>
    );
  }

  if (detail.gameId === 'micro-duels') {
    return (
      <div className="space-y-1 text-xs" style={{ color: 'var(--text-muted)' }}>
        <div>
          比分 {String(r.winsBottom ?? 0)} : {String(r.winsTop ?? 0)} · 共{' '}
          {String(r.roundsPlayed ?? 0)} 小局 · 冠军 {String(r.winnerName ?? '')}
        </div>
        {Boolean(r.penaltyTitle) && <div>兑现卡片：{String(r.penaltyTitle)}</div>}
      </div>
    );
  }

  if (detail.gameId === 'desire-match') {
    return (
      <div className="space-y-1 text-xs" style={{ color: 'var(--text-muted)' }}>
        <div>
          探索 {String(r.totalCards ?? 0)} 张心愿卡 · 共振 {String(r.resonanceCount ?? 0)}{' '}
          项（双双想试 {String(r.strongCount ?? 0)}）
        </div>
        {Boolean(r.blindBoxTitle) && <div>今晚盲盒：{String(r.blindBoxTitle)}</div>}
      </div>
    );
  }

  if (detail.gameId === 'sensory-dice') {
    return (
      <div className="space-y-1 text-xs" style={{ color: 'var(--text-muted)' }}>
        <div>
          完成 {String(r.completedRounds ?? 0)} / {String(r.targetRounds ?? 0)} 轮 · 最终温度「
          {String(r.finalTempLabel ?? '')}」
        </div>
        <div>
          热度 {String(r.heatMeter ?? 0)}% · 使用战术筹码 {String(r.chipsUsedCount ?? 0)} 次
        </div>
      </div>
    );
  }

  if (detail.gameId === 'tease-hold') {
    return (
      <div className="space-y-1 text-xs" style={{ color: 'var(--text-muted)' }}>
        <div>
          心动筹码 {String(r.scoreBottom ?? 0)} : {String(r.scoreTop ?? 0)} · 胜者{' '}
          {String(r.winnerName ?? '')}
        </div>
        <div>
          共 {String(r.roundsPlayed ?? 0)} 轮 · 破防 {String(r.totalBreaks ?? 0)} 次 · 稳住{' '}
          {String(r.totalHolds ?? 0)} 次
        </div>
      </div>
    );
  }

  if (detail.gameId === 'dare-ladder') {
    return (
      <div className="space-y-1 text-xs" style={{ color: 'var(--text-muted)' }}>
        <div>
          特权筹码 {String(r.chipsBottom ?? 0)} : {String(r.chipsTop ?? 0)} · 胜者{' '}
          {String(r.winnerName ?? '')}
        </div>
        <div>
          完成 {String(r.roundsPlayed ?? 0)} 套阶梯 · 登顶第 5 阶 {String(r.peaksReachedCount ?? 0)}{' '}
          次
        </div>
      </div>
    );
  }

  if (detail.gameId === 'flirt-bluff') {
    return (
      <div className="space-y-1 text-xs" style={{ color: 'var(--text-muted)' }}>
        <div>
          心动筹码 {String(r.chipsBottom ?? 0)} : {String(r.chipsTop ?? 0)} · 胜者{' '}
          {String(r.winnerName ?? '')}
        </div>
        <div>
          共 {String(r.roundsPlayed ?? 0)} 轮 · 识破谎言反杀 {String(r.counterCount ?? 0)} 次
        </div>
      </div>
    );
  }

  if (detail.gameId === 'intimate-board') {
    return (
      <div className="space-y-1 text-xs" style={{ color: 'var(--text-muted)' }}>
        <div>
          棋子落位 第 {String(r.posBottom ?? 0)} 格 vs 第 {String(r.posTop ?? 0)} 格 · 胜者{' '}
          {String(r.winnerName ?? '')}
        </div>
        {Boolean(r.ultimateVoucher) && <div>终极特权：{String(r.ultimateVoucher)}</div>}
      </div>
    );
  }

  return null;
}
