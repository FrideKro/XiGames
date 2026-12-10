import { useMemo, useState } from 'react';
import {
  Check,
  Dices,
  HelpCircle,
  RotateCcw,
  Shield,
  Sparkles,
  Target,
  Trophy
} from 'lucide-react';
import type { GuessWhoCard, GuessWhoDuoClientState, GuessWhoSeatId } from '@xigames/games';
import { SecretCard } from '../components/SecretCard';
import { SplitScreenLayout } from '../components/SplitScreenLayout';

interface GuessWhoDuoViewProps {
  state: GuessWhoDuoClientState;
  isAdmin: boolean;
  onAction: (type: string, payload?: unknown) => Promise<boolean>;
  onRestart: () => void;
}

export function GuessWhoDuoView({ state, isAdmin, onAction, onRestart }: GuessWhoDuoViewProps) {
  const [busy, setBusy] = useState(false);
  const [guessModeSeat, setGuessModeSeat] = useState<GuessWhoSeatId | null>(null);
  const [questionIdx, setQuestionIdx] = useState(0);
  const [turnNote, setTurnNote] = useState('');
  const [disableTopRotate, setDisableTopRotate] = useState(false);
  const [editingNames, setEditingNames] = useState(false);
  const [topNameDraft, setTopNameDraft] = useState(state.seats.top.name);
  const [bottomNameDraft, setBottomNameDraft] = useState(state.seats.bottom.name);

  const cardById = useMemo(() => {
    const map = new Map<string, GuessWhoCard>();
    for (const card of state.cards) {
      map.set(card.id, card);
    }
    return map;
  }, [state.cards]);

  const runAction = async (type: string, payload?: unknown) => {
    if (busy) return;
    setBusy(true);
    try {
      await onAction(type, payload);
    } finally {
      setBusy(false);
    }
  };

  const handleSaveNames = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const t = topNameDraft.trim();
      const b = bottomNameDraft.trim();
      if (t && t !== state.seats.top.name) {
        await onAction('rename-seat', { seat: 'top', name: t });
      }
      if (b && b !== state.seats.bottom.name) {
        await onAction('rename-seat', { seat: 'bottom', name: b });
      }
      setEditingNames(false);
    } finally {
      setBusy(false);
    }
  };

  const activeQuestion =
    state.suggestedQuestions.length > 0
      ? state.suggestedQuestions[questionIdx % state.suggestedQuestions.length]
      : '你会想和我一起体验这个吗';

  const renderFinishedBanner = () => {
    const winner = state.winnerSeat ? state.seats[state.winnerSeat] : null;
    const topSecret = state.revealedSecrets?.top ? cardById.get(state.revealedSecrets.top) : null;
    const bottomSecret = state.revealedSecrets?.bottom
      ? cardById.get(state.revealedSecrets.bottom)
      : null;

    return (
      <div
        className="cyber-card-glow rounded-3xl p-5 space-y-4"
        style={{
          borderColor: 'color-mix(in srgb, var(--accent-primary) 42%, var(--border-subtle))'
        }}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div
            className="flex items-center gap-2 text-base"
            style={{ color: 'var(--text-primary)' }}
          >
            <Trophy className="w-5 h-5" style={{ color: 'var(--accent-primary)' }} />
            <span>{winner ? `${winner.avatar} ${winner.name} 赢得本局` : '本局结束'}</span>
          </div>
          <span
            className="text-xs px-2.5 py-1 rounded-full"
            style={{
              background: 'color-mix(in srgb, var(--accent-primary) 16%, transparent)',
              color: 'var(--accent-primary)'
            }}
          >
            {state.winReason === 'guessed' ? '精准猜中底牌' : '对手猜牌机会用尽'}
          </span>
        </div>

        <div className="grid grid-cols-1 xs:grid-cols-2 gap-3">
          {(['bottom', 'top'] as const).map((seat) => {
            const seatInfo = state.seats[seat];
            const secretCard = seat === 'top' ? topSecret : bottomSecret;
            const isWin = state.winnerSeat === seat;
            return (
              <div
                key={seat}
                className="rounded-2xl p-3.5 border"
                style={{
                  borderColor: isWin
                    ? 'color-mix(in srgb, var(--accent-primary) 48%, var(--border-subtle))'
                    : 'var(--border-subtle)',
                  background: 'var(--bg-elevated)'
                }}
              >
                <div className="text-xs mb-1" style={{ color: 'var(--text-muted)' }}>
                  {seatInfo.avatar} {seatInfo.name} 的秘密底牌
                </div>
                <div
                  className="flex items-center gap-2 text-base"
                  style={{ color: 'var(--text-primary)' }}
                >
                  <span>{secretCard?.emoji ?? '🎴'}</span>
                  <span>{secretCard?.title ?? '未知'}</span>
                </div>
                {secretCard?.subtitle && (
                  <div className="text-xs mt-1" style={{ color: 'var(--text-muted)' }}>
                    {secretCard.subtitle}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        <div className="flex flex-wrap gap-2">
          {isAdmin ? (
            <button
              type="button"
              disabled={busy}
              onClick={onRestart}
              className="btn-primary flex-1 min-w-[140px] py-2.5 px-4 rounded-xl text-sm"
            >
              再来一局
            </button>
          ) : (
            <div className="text-xs py-2" style={{ color: 'var(--text-muted)' }}>
              等待房主开启下一局
            </div>
          )}
        </div>
      </div>
    );
  };

  // ==================== 单机分屏模式（12 卡上下对向） ====================
  if (state.playMode === 'split') {
    const renderSplitSeatPanel = (seat: GuessWhoSeatId) => {
      const seatInfo = state.seats[seat];
      const board = state.splitBoards?.[seat];
      const secretCard = board?.secretCardId ? cardById.get(board.secretCardId) : null;
      const eliminatedSet = new Set(board?.eliminatedIds ?? []);
      const isMyTurn = state.stage === 'playing' && state.activeTurn === seat;
      const isGuessing = guessModeSeat === seat && isMyTurn;
      const attemptsLeft = Math.max(0, state.config.maxWrongGuesses - state.wrongGuesses[seat]);

      return (
        <div className="space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div
              className="flex items-center gap-1.5 text-sm"
              style={{ color: 'var(--text-primary)' }}
            >
              <span>{seatInfo.avatar}</span>
              <span>{seatInfo.name}</span>
              {isMyTurn && (
                <span
                  className="text-xs px-2 py-0.5 rounded-full"
                  style={{
                    background: 'color-mix(in srgb, var(--accent-primary) 18%, transparent)',
                    color: 'var(--accent-primary)'
                  }}
                >
                  提问回合
                </span>
              )}
            </div>
            <div className="text-xs" style={{ color: 'var(--text-muted)' }}>
              余 {state.remainingCounts[seat]} 张 · 容错 {attemptsLeft}
            </div>
          </div>

          {state.stage === 'pick-secret' && (
            <div className="space-y-2">
              {state.secretLocked[seat] ? (
                <SecretCard
                  title={`${seatInfo.name} 的秘密底牌（已锁定）`}
                  secretText={secretCard ? `${secretCard.emoji} ${secretCard.title}` : '已锁定'}
                  subtitle="按住查看自己的底牌，等待对面锁定"
                />
              ) : (
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs" style={{ color: 'var(--text-muted)' }}>
                      推荐直接随机抽一张，防止对面看到手指位置
                    </span>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void runAction('random-secret', { seat })}
                      className="btn-primary text-xs px-3 py-1.5 rounded-xl inline-flex items-center gap-1 shrink-0"
                    >
                      <Dices className="w-3.5 h-3.5" />
                      <span>随机暗抽底牌</span>
                    </button>
                  </div>
                  <div className="grid grid-cols-3 gap-1.5">
                    {state.cards.map((card) => (
                      <button
                        key={card.id}
                        type="button"
                        disabled={busy}
                        onClick={() => void runAction('pick-secret', { seat, cardId: card.id })}
                        className="rounded-xl p-2 text-left border transition-colors"
                        style={{
                          borderColor: 'var(--border-subtle)',
                          background: 'var(--bg-elevated)',
                          color: 'var(--text-primary)'
                        }}
                      >
                        <div className="text-sm leading-tight truncate">
                          {card.emoji} {card.title}
                        </div>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {state.stage === 'playing' && (
            <div className="space-y-2">
              <SecretCard
                title={`${seatInfo.name} 的秘密底牌`}
                secretText={
                  secretCard
                    ? `${secretCard.emoji} ${secretCard.title}（${secretCard.subtitle}）`
                    : null
                }
                subtitle="按住防窥查看，松手立即遮盖"
              />

              <div className="grid grid-cols-3 xs:grid-cols-4 gap-1.5">
                {state.cards.map((card) => {
                  const eliminated = eliminatedSet.has(card.id);
                  return (
                    <button
                      key={card.id}
                      type="button"
                      disabled={busy}
                      onClick={() => {
                        if (isGuessing) {
                          setGuessModeSeat(null);
                          void runAction('make-guess', { seat, cardId: card.id });
                        } else {
                          void onAction('toggle-eliminate', { seat, cardId: card.id });
                        }
                      }}
                      className="rounded-xl p-2 text-left border transition-all"
                      style={{
                        borderColor: isGuessing
                          ? 'color-mix(in srgb, var(--accent-primary) 70%, var(--border-subtle))'
                          : eliminated
                            ? 'var(--border-subtle)'
                            : 'color-mix(in srgb, var(--accent-secondary) 30%, var(--border-subtle))',
                        background: eliminated
                          ? 'color-mix(in srgb, var(--bg-canvas) 82%, transparent)'
                          : 'var(--bg-elevated)',
                        opacity: eliminated ? 0.42 : 1
                      }}
                    >
                      <div
                        className={`text-xs truncate ${eliminated ? 'line-through' : ''}`}
                        style={{ color: 'var(--text-primary)' }}
                      >
                        {card.emoji} {card.title}
                      </div>
                    </button>
                  );
                })}
              </div>

              <div className="flex flex-wrap items-center gap-2 pt-1">
                {isMyTurn ? (
                  <>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => setGuessModeSeat((cur) => (cur === seat ? null : seat))}
                      className="btn-primary text-xs px-3 py-2 rounded-xl inline-flex items-center gap-1"
                    >
                      <Target className="w-3.5 h-3.5" />
                      <span>{isGuessing ? '点上方卡片猜底牌（点此取消）' : '发起终极猜牌'}</span>
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => {
                        setGuessModeSeat(null);
                        void runAction('end-turn', { seat });
                      }}
                      className="btn-secondary text-xs px-3 py-2 rounded-xl inline-flex items-center gap-1"
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span>提问完毕，换对面</span>
                    </button>
                  </>
                ) : (
                  <span className="text-xs" style={{ color: 'var(--text-muted)' }}>
                    对面提问中，你也可以随时点按卡片翻面排除
                  </span>
                )}
              </div>
            </div>
          )}
        </div>
      );
    };

    return (
      <div className="space-y-3">
        {state.stage === 'finished' ? (
          renderFinishedBanner()
        ) : (
          <SplitScreenLayout
            disableTopRotate={disableTopRotate}
            topHalf={renderSplitSeatPanel('top')}
            bottomHalf={renderSplitSeatPanel('bottom')}
            centerBar={
              <div className="flex flex-wrap items-center justify-between gap-2 px-1">
                <div
                  className="flex items-center gap-2 text-xs"
                  style={{ color: 'var(--text-primary)' }}
                >
                  <Sparkles className="w-4 h-4" style={{ color: 'var(--accent-primary)' }} />
                  <span>
                    {state.themeLabel} · 第 {state.turnNumber} 回合
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setDisableTopRotate((v) => !v)}
                    className="btn-secondary text-xs px-2.5 py-1 rounded-lg"
                  >
                    {disableTopRotate ? '开启对向旋转' : '改为并排同看'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setTopNameDraft(state.seats.top.name);
                      setBottomNameDraft(state.seats.bottom.name);
                      setEditingNames((v) => !v);
                    }}
                    className="btn-secondary text-xs px-2.5 py-1 rounded-lg"
                  >
                    改昵称
                  </button>
                </div>
              </div>
            }
          />
        )}

        {editingNames && state.stage !== 'finished' && (
          <div className="cyber-card rounded-2xl p-3.5 flex flex-wrap items-center gap-2">
            <input
              type="text"
              value={bottomNameDraft}
              onChange={(e) => setBottomNameDraft(e.target.value)}
              maxLength={12}
              placeholder="下方昵称"
              className="cyber-input flex-1 min-w-[110px] rounded-xl px-3 py-2 text-sm"
            />
            <input
              type="text"
              value={topNameDraft}
              onChange={(e) => setTopNameDraft(e.target.value)}
              maxLength={12}
              placeholder="上方昵称"
              className="cyber-input flex-1 min-w-[110px] rounded-xl px-3 py-2 text-sm"
            />
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleSaveNames()}
              className="btn-primary text-xs px-3 py-2 rounded-xl"
            >
              保存
            </button>
          </div>
        )}
      </div>
    );
  }

  // ==================== 双机联机模式（16 张 4x4 棋盘） ====================
  const mySeat = state.viewerSeat === 'spectator' ? null : state.viewerSeat;
  const oppSeat: GuessWhoSeatId | null =
    mySeat === 'bottom' ? 'top' : mySeat === 'top' ? 'bottom' : null;
  const mySecretCard = state.mySecretCardId ? cardById.get(state.mySecretCardId) : null;
  const eliminatedSet = new Set(state.myEliminatedIds);
  const isMyTurn = Boolean(mySeat && state.stage === 'playing' && state.activeTurn === mySeat);
  const isGuessing = Boolean(mySeat && guessModeSeat === mySeat && isMyTurn);
  const myAttemptsLeft = mySeat
    ? Math.max(0, state.config.maxWrongGuesses - state.wrongGuesses[mySeat])
    : state.config.maxWrongGuesses;

  return (
    <div className="space-y-4">
      {/* 顶部状态栏 */}
      <div className="cyber-card rounded-3xl p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div
            className="flex items-center gap-2 text-base"
            style={{ color: 'var(--text-primary)' }}
          >
            <Sparkles className="w-4 h-4" style={{ color: 'var(--accent-primary)' }} />
            <span>{state.themeLabel}</span>
            <span
              className="text-xs px-2 py-0.5 rounded-full"
              style={{
                background: 'color-mix(in srgb, var(--accent-secondary) 16%, transparent)',
                color: 'var(--accent-secondary)'
              }}
            >
              {state.origin === 'ai' ? 'AI 定制牌组' : '精选 16 卡'}
            </span>
          </div>
          <div className="text-xs" style={{ color: 'var(--text-muted)' }}>
            第 {state.matchNumber} 局 · 第 {state.turnNumber} 回合
          </div>
        </div>

        {/* 双方状态概览 */}
        <div className="grid grid-cols-2 gap-2.5">
          {(['bottom', 'top'] as const).map((seat) => {
            const info = state.seats[seat];
            const active = state.stage === 'playing' && state.activeTurn === seat;
            const isSelf = mySeat === seat;
            const attempts = Math.max(0, state.config.maxWrongGuesses - state.wrongGuesses[seat]);
            return (
              <div
                key={seat}
                className="rounded-2xl p-3 border"
                style={{
                  borderColor: active
                    ? 'color-mix(in srgb, var(--accent-primary) 55%, var(--border-subtle))'
                    : 'var(--border-subtle)',
                  background: active
                    ? 'color-mix(in srgb, var(--accent-primary) 10%, var(--bg-elevated))'
                    : 'var(--bg-elevated)'
                }}
              >
                <div
                  className="flex items-center justify-between gap-1 text-sm"
                  style={{ color: 'var(--text-primary)' }}
                >
                  <span className="truncate">
                    {info.avatar} {info.name}
                    {isSelf ? '（你）' : ''}
                  </span>
                  {active && (
                    <span className="text-xs shrink-0" style={{ color: 'var(--accent-primary)' }}>
                      提问中
                    </span>
                  )}
                </div>
                <div className="text-xs mt-1" style={{ color: 'var(--text-muted)' }}>
                  {state.stage === 'pick-secret'
                    ? state.secretLocked[seat]
                      ? '已锁定秘密底牌'
                      : '正在选底牌'
                    : `未排除 ${state.remainingCounts[seat]}/${state.cards.length} · 容错 ${attempts}`}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* 局末揭晓 */}
      {state.stage === 'finished' && renderFinishedBanner()}

      {/* 阶段 1：各自暗选秘密底牌 */}
      {state.stage === 'pick-secret' && (
        <div className="cyber-card rounded-3xl p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="text-base" style={{ color: 'var(--text-primary)' }}>
                暗选你的秘密底牌
              </div>
              <div className="text-xs mt-0.5" style={{ color: 'var(--text-muted)' }}>
                选定后对方不会看到你的底牌，双方都锁定即刻开始推理
              </div>
            </div>
            {mySeat && (
              <button
                type="button"
                disabled={busy}
                onClick={() => void runAction('random-secret')}
                className="btn-secondary text-xs px-3 py-2 rounded-xl inline-flex items-center gap-1.5"
              >
                <Dices className="w-4 h-4" />
                <span>随机帮我抽一张</span>
              </button>
            )}
          </div>

          {mySeat && mySecretCard && (
            <SecretCard
              title="你已锁定的秘密底牌"
              secretText={`${mySecretCard.emoji} ${mySecretCard.title} · ${mySecretCard.subtitle}`}
              subtitle="按住核对底牌，你也可以点下方卡片重新换一张"
            />
          )}

          <div className="grid grid-cols-2 xs:grid-cols-4 gap-2.5">
            {state.cards.map((card) => {
              const selected = card.id === state.mySecretCardId;
              return (
                <button
                  key={card.id}
                  type="button"
                  disabled={busy || !mySeat}
                  onClick={() => void runAction('pick-secret', { cardId: card.id })}
                  className="rounded-2xl p-3 text-left border transition-all"
                  style={{
                    borderColor: selected ? 'var(--accent-primary)' : 'var(--border-subtle)',
                    background: selected
                      ? 'color-mix(in srgb, var(--accent-primary) 16%, var(--bg-elevated))'
                      : 'var(--bg-elevated)'
                  }}
                >
                  <div className="text-lg leading-none mb-1.5">{card.emoji}</div>
                  <div className="text-sm truncate" style={{ color: 'var(--text-primary)' }}>
                    {card.title}
                  </div>
                  <div className="text-xs mt-0.5 truncate" style={{ color: 'var(--text-muted)' }}>
                    {card.subtitle}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* 阶段 2：轮流提问与翻牌排查 */}
      {state.stage === 'playing' && (
        <>
          {/* 我的防窥底牌 + 提问灵感 */}
          <div className="grid grid-cols-1 fold:grid-cols-2 gap-3">
            {mySeat ? (
              <SecretCard
                title="我的秘密底牌（长按防窥）"
                secretText={
                  mySecretCard
                    ? `${mySecretCard.emoji} ${mySecretCard.title}（${mySecretCard.traits.join(' / ')}）`
                    : null
                }
                subtitle="回答对方问题前可长按确认，松手自动遮盖"
              />
            ) : (
              <div
                className="cyber-card rounded-2xl p-4 text-sm"
                style={{ color: 'var(--text-muted)' }}
              >
                <Shield className="w-4 h-4 inline mr-1.5" />
                当前为观战视角，双方秘密底牌已脱敏隐藏
              </div>
            )}

            <div className="cyber-card rounded-2xl p-4 flex flex-col justify-between gap-2">
              <div className="flex items-center justify-between gap-2">
                <div
                  className="flex items-center gap-1.5 text-xs"
                  style={{ color: 'var(--accent-secondary)' }}
                >
                  <HelpCircle className="w-4 h-4" />
                  <span>语音提问灵感</span>
                </div>
                <button
                  type="button"
                  onClick={() => setQuestionIdx((i) => i + 1)}
                  className="text-xs px-2 py-1 rounded-lg"
                  style={{
                    background: 'var(--bg-elevated)',
                    color: 'var(--text-muted)'
                  }}
                >
                  换一句
                </button>
              </div>
              <div className="text-sm" style={{ color: 'var(--text-primary)' }}>
                「{activeQuestion}」
              </div>
              <div className="text-xs" style={{ color: 'var(--text-muted)' }}>
                {isMyTurn
                  ? `现在轮到你向 ${oppSeat ? state.seats[oppSeat].name : '对方'} 提问`
                  : `等待 ${state.seats[state.activeTurn].name} 提问，你可先翻面整理棋盘`}
              </div>
            </div>
          </div>

          {/* 16 卡翻牌棋盘 */}
          <div className="cyber-card rounded-3xl p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-sm" style={{ color: 'var(--text-primary)' }}>
                {isGuessing
                  ? '终极猜牌模式：请点击你认为是对方的那张底牌'
                  : '我的推理棋盘（点击翻面盖住排除项）'}
              </div>
              {mySeat && (
                <button
                  type="button"
                  disabled={busy || state.myEliminatedIds.length === 0}
                  onClick={() => void runAction('reset-board')}
                  className="btn-secondary text-xs px-2.5 py-1.5 rounded-xl inline-flex items-center gap-1"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>全部翻回</span>
                </button>
              )}
            </div>

            <div className="grid grid-cols-2 xs:grid-cols-4 gap-2.5">
              {state.cards.map((card) => {
                const eliminated = eliminatedSet.has(card.id);
                return (
                  <button
                    key={card.id}
                    type="button"
                    disabled={busy || !mySeat}
                    onClick={() => {
                      if (!mySeat) return;
                      if (isGuessing) {
                        setGuessModeSeat(null);
                        void runAction('make-guess', { cardId: card.id });
                      } else {
                        void onAction('toggle-eliminate', { cardId: card.id });
                      }
                    }}
                    className="rounded-2xl p-3 text-left border transition-all"
                    style={{
                      borderColor: isGuessing
                        ? 'color-mix(in srgb, var(--accent-primary) 72%, var(--border-subtle))'
                        : eliminated
                          ? 'var(--border-subtle)'
                          : 'color-mix(in srgb, var(--accent-secondary) 28%, var(--border-subtle))',
                      background: eliminated
                        ? 'color-mix(in srgb, var(--bg-canvas) 84%, transparent)'
                        : 'var(--bg-elevated)',
                      opacity: eliminated ? 0.42 : 1
                    }}
                  >
                    <div className="flex items-center justify-between gap-1 mb-1">
                      <span className="text-lg leading-none">{card.emoji}</span>
                      {eliminated && (
                        <span className="text-xs" style={{ color: 'var(--text-muted)' }}>
                          已排除
                        </span>
                      )}
                    </div>
                    <div
                      className={`text-sm truncate ${eliminated ? 'line-through' : ''}`}
                      style={{ color: 'var(--text-primary)' }}
                    >
                      {card.title}
                    </div>
                    <div className="text-xs mt-0.5 truncate" style={{ color: 'var(--text-muted)' }}>
                      {card.subtitle}
                    </div>
                    <div className="flex flex-wrap gap-1 mt-1.5">
                      {card.traits.slice(0, 2).map((t) => (
                        <span
                          key={t}
                          className="text-xs px-1.5 py-0.5 rounded-md"
                          style={{
                            background: 'color-mix(in srgb, var(--bg-canvas) 70%, transparent)',
                            color: 'var(--text-muted)'
                          }}
                        >
                          {t}
                        </span>
                      ))}
                    </div>
                  </button>
                );
              })}
            </div>

            {/* 回合操作栏 */}
            {mySeat && (
              <div
                className="rounded-2xl p-3 border space-y-2.5"
                style={{
                  borderColor: 'var(--border-subtle)',
                  background: 'var(--bg-elevated)'
                }}
              >
                {isMyTurn ? (
                  <>
                    <div className="flex flex-wrap items-center gap-2">
                      <input
                        type="text"
                        value={turnNote}
                        onChange={(e) => setTurnNote(e.target.value)}
                        maxLength={36}
                        placeholder="可选：记一句本轮问答线索（如：在室内、甜口）"
                        className="cyber-input flex-1 min-w-[180px] rounded-xl px-3 py-2 text-sm"
                      />
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => setGuessModeSeat((cur) => (cur === mySeat ? null : mySeat))}
                        className="btn-primary flex-1 min-w-[150px] py-2.5 px-4 rounded-xl text-sm inline-flex items-center justify-center gap-1.5"
                      >
                        <Target className="w-4 h-4" />
                        <span>
                          {isGuessing ? '取消猜牌模式' : `发起终极猜牌（剩 ${myAttemptsLeft} 次）`}
                        </span>
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => {
                          setGuessModeSeat(null);
                          const note = turnNote;
                          setTurnNote('');
                          void runAction('end-turn', { note });
                        }}
                        className="btn-secondary flex-1 min-w-[140px] py-2.5 px-4 rounded-xl text-sm inline-flex items-center justify-center gap-1.5"
                      >
                        <Check className="w-4 h-4" />
                        <span>提问完毕，换 TA</span>
                      </button>
                    </div>
                  </>
                ) : (
                  <div className="text-xs text-center py-1" style={{ color: 'var(--text-muted)' }}>
                    正在等待 {state.seats[state.activeTurn].name} 语音提问或发起猜牌
                  </div>
                )}
              </div>
            )}
          </div>
        </>
      )}

      {/* 最近推理日志 */}
      {state.logs.length > 0 && (
        <div className="cyber-card rounded-2xl p-3.5 space-y-1.5">
          <div className="text-xs" style={{ color: 'var(--text-muted)' }}>
            本局记录
          </div>
          <div className="space-y-1 max-h-36 overflow-y-auto">
            {[...state.logs]
              .reverse()
              .slice(0, 8)
              .map((log) => (
                <div key={log.id} className="text-xs" style={{ color: 'var(--text-primary)' }}>
                  · {log.text}
                </div>
              ))}
          </div>
        </div>
      )}
    </div>
  );
}
