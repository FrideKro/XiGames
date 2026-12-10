import {
  CheckCircle2,
  Crown,
  Dices,
  Flame,
  Gift,
  MapPin,
  RotateCcw,
  SkipForward,
  Sparkles,
  Split
} from 'lucide-react';
import {
  getDuoTemperatureMeta,
  INTIMATE_BOARD_ITEM_META,
  type DuoBoundaryTag,
  type IntimateBoardClientState,
  type IntimateBoardItemType,
  type IntimateBoardSeatId
} from '@xigames/games';
import { ConsentUnlockGate } from '../components/ConsentUnlockGate';

interface IntimateBoardViewProps {
  state: IntimateBoardClientState;
  isAdmin: boolean;
  onAction: (type: string, payload?: unknown) => Promise<boolean>;
  onRestart: () => void;
}

const ACT_TITLES: Record<'act1' | 'act2' | 'act3', { name: string; range: string }> = {
  act1: { name: '第一幕 · 起点微醺区', range: '0 ~ 6 格' },
  act2: { name: '第二幕 · 中段挑逗区', range: '7 ~ 14 格' },
  act3: { name: '第三幕 · 终点炽热区', range: '15 ~ 21 格' }
};

export function IntimateBoardView({ state, isAdmin, onAction, onRestart }: IntimateBoardViewProps) {
  const isOnline = state.playMode === 'online';
  const selfSeat: IntimateBoardSeatId = state.selfSeat ?? 'bottom';

  const handleToggleBoundary = (tag: DuoBoundaryTag) => {
    void onAction('toggle-boundary', { tag });
  };

  const handleConfirmConsent = () => {
    void onAction('confirm-consent', isOnline ? { seatId: selfSeat } : {});
  };

  // ==================== 阶段 1：共识解锁 ====================
  if (state.stage === 'consent') {
    const confirmedCount =
      (state.consentConfirmed.bottom ? 1 : 0) + (state.consentConfirmed.top ? 1 : 0);
    const selfConfirmed = state.selfSeat ? state.consentConfirmed[state.selfSeat] : false;

    return (
      <div className="space-y-4">
        <div className="cyber-card rounded-3xl p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div
              className="flex items-center gap-2 text-base"
              style={{ color: 'var(--text-primary)' }}
            >
              <MapPin className="h-4 w-4" style={{ color: 'var(--accent-primary)' }} />
              <span>微醺步步惊心 · 22 格暖木心跳地图</span>
            </div>
            <span
              className="rounded-full border px-3 py-1 text-xs"
              style={{ borderColor: 'var(--accent-gold)', color: 'var(--accent-gold)' }}
            >
              冠军奖励：{state.config.ultimateVoucher}
            </span>
          </div>
          <p className="text-sm leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
            三幕渐进升温棋盘，每次投掷 1~3
            点慢节奏木骰前进，触发命运岔路捷径、同格贴贴重合与道具卡抢夺，先抵终点赢得终极特权券
          </p>
        </div>

        <ConsentUnlockGate
          title="勾选私密禁区并展开暖木棋盘"
          subtitle={
            isOnline
              ? '双方各自长按 2 秒确认开启今夜飞行棋对局'
              : '双方共同确认后长按 2 秒立即展开 22 格心跳地图'
          }
          confirmedCount={confirmedCount}
          requiredCount={isOnline ? 2 : 1}
          selfConfirmed={isOnline ? selfConfirmed : false}
          showBoundaries
          selectedBoundaries={state.myBoundaries}
          onToggleBoundary={handleToggleBoundary}
          onConfirm={handleConfirmConsent}
        />
      </div>
    );
  }

  // ==================== 阶段 3：终点胜利结算 ====================
  if (state.stage === 'finished') {
    const winner = state.winnerSeat ? state.seats[state.winnerSeat] : null;
    return (
      <div className="space-y-4">
        <div className="cyber-card-glow rounded-3xl p-6 text-center space-y-4">
          <Crown className="mx-auto h-9 w-9" style={{ color: 'var(--accent-gold)' }} />
          <div className="space-y-1.5">
            <h3 className="text-lg" style={{ color: 'var(--text-primary)' }}>
              {winner ? `${winner.avatar} ${winner.name} 率先抵达终点` : '本局微醺飞行棋已收官'}
            </h3>
            <p className="text-sm" style={{ color: 'var(--accent-gold)' }}>
              今晚终极特权券：{state.config.ultimateVoucher}
            </p>
            <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>
              最终位置：{state.seats.bottom.name} 第 {state.positions.bottom} 格 ·{' '}
              {state.seats.top.name} 第 {state.positions.top} 格（共掷骰 {state.history.length} 次）
            </p>
          </div>
          {isAdmin && (
            <button
              type="button"
              onClick={onRestart}
              className="inline-flex items-center gap-2 rounded-2xl border px-5 py-3 text-sm transition cursor-pointer"
              style={{
                borderColor: 'var(--accent-primary)',
                background: 'color-mix(in srgb, var(--accent-primary) 16%, var(--bg-surface))',
                color: 'var(--text-primary)'
              }}
            >
              <RotateCcw className="h-4 w-4" />
              <span>再开一局暖木飞行棋</span>
            </button>
          )}
        </div>

        {state.history.length > 0 && (
          <div className="cyber-card rounded-3xl p-5 space-y-2.5">
            <div className="text-sm" style={{ color: 'var(--accent-gold)' }}>
              今晚步步惊心足迹
            </div>
            <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
              {[...state.history].reverse().map((log) => (
                <div
                  key={`${log.turnNumber}-${log.toTile}`}
                  className="rounded-xl border px-3 py-2 text-xs"
                  style={{ borderColor: 'var(--border-subtle)', background: 'var(--bg-elevated)' }}
                >
                  <span style={{ color: 'var(--text-primary)' }}>
                    第 {log.turnNumber} 步 · {log.actorName}（骰 {log.dice} 点：{log.fromTile}→
                    {log.toTile}）
                  </span>
                  <div className="mt-0.5" style={{ color: 'var(--text-secondary)' }}>
                    {log.summary}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    );
  }

  // ==================== 阶段 2：完整 22 格暖木棋盘与交互 ====================
  const activeSeat = state.seats[state.activeTurnSeat];
  const canAct = !isOnline || selfSeat === state.activeTurnSeat || isAdmin;
  const activeBagSeat: IntimateBoardSeatId = isOnline ? selfSeat : state.activeTurnSeat;
  const myItems = state.items[activeBagSeat];

  return (
    <div className="space-y-4">
      {/* 顶部双人棋子与终极特权条 */}
      <div className="cyber-card rounded-3xl p-4 sm:p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <span style={{ color: 'var(--accent-gold)' }}>
            终点奖励：{state.config.ultimateVoucher}
          </span>
          <span style={{ color: 'var(--text-secondary)' }}>
            第 {state.turnNumber} 步 · 当前执骰：{activeSeat.avatar} {activeSeat.name}
          </span>
        </div>

        <div className="grid grid-cols-2 gap-3 text-sm">
          {(['bottom', 'top'] as const).map((seatId) => {
            const seat = state.seats[seatId];
            const isTurn = state.activeTurnSeat === seatId;
            return (
              <div
                key={seatId}
                className="rounded-2xl border px-3.5 py-2.5 space-y-1"
                style={{
                  borderColor: isTurn ? 'var(--accent-primary)' : 'var(--border-subtle)',
                  background: 'var(--bg-elevated)'
                }}
              >
                <div className="flex items-center justify-between gap-2">
                  <span style={{ color: 'var(--text-primary)' }}>
                    {seat.avatar} {seat.name}
                  </span>
                  <span className="text-xs" style={{ color: 'var(--accent-gold)' }}>
                    第 {state.positions[seatId]} / 21 格
                  </span>
                </div>
                <div className="text-xs" style={{ color: 'var(--text-muted)' }}>
                  道具：
                  {state.items[seatId].length > 0
                    ? state.items[seatId].map((i) => INTIMATE_BOARD_ITEM_META[i].label).join(' · ')
                    : '暂无'}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* 交互控制台（掷骰 / 命运岔路 / 事件卡片） */}
      {state.turnPhase === 'ready-to-roll' && (
        <div className="cyber-card-glow rounded-3xl p-5 text-center space-y-4">
          <div className="space-y-1">
            <div className="text-sm" style={{ color: 'var(--text-primary)' }}>
              轮到 {activeSeat.avatar} {activeSeat.name} 投掷木质骰子
            </div>
            {state.lastDice !== null && (
              <div className="text-xs" style={{ color: 'var(--text-secondary)' }}>
                上一步掷出了 {state.lastDice} 点
              </div>
            )}
          </div>

          <button
            type="button"
            disabled={!canAct}
            onClick={() => void onAction('roll-dice')}
            className="inline-flex items-center justify-center gap-2 rounded-2xl border px-7 py-3.5 text-base transition cursor-pointer disabled:opacity-45 disabled:cursor-default"
            style={{
              borderColor: 'var(--accent-primary)',
              background:
                'linear-gradient(135deg, color-mix(in srgb, var(--accent-primary) 24%, var(--bg-elevated)) 0%, color-mix(in srgb, var(--accent-gold) 16%, var(--bg-elevated)) 100%)',
              color: 'var(--text-primary)'
            }}
          >
            <Dices className="h-5 w-5" style={{ color: 'var(--accent-gold)' }} />
            <span>{canAct ? '投掷 1~3 点慢节奏木骰' : `等待 ${activeSeat.name} 掷骰`}</span>
          </button>

          {myItems.includes('pushback') && (
            <div className="pt-1">
              <button
                type="button"
                onClick={() =>
                  void onAction('use-item', {
                    item: 'pushback',
                    ...(isOnline ? {} : { seatId: activeBagSeat })
                  })
                }
                className="inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs transition cursor-pointer"
                style={{
                  borderColor: 'var(--accent-gold)',
                  color: 'var(--accent-gold)'
                }}
              >
                <Sparkles className="h-3.5 w-3.5" />
                <span>使用「倒退卡」让对方倒退 1 格</span>
              </button>
            </div>
          )}
        </div>
      )}

      {state.turnPhase === 'choose-fork' && (
        <div className="cyber-card-glow rounded-3xl p-5 space-y-4">
          <div
            className="flex items-center gap-2 text-base"
            style={{ color: 'var(--accent-gold)' }}
          >
            <Split className="h-5 w-5" />
            <span>抵达命运岔路口 · 请选择前进路线</span>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <button
              type="button"
              disabled={!canAct}
              onClick={() => void onAction('choose-fork', { route: 'safe' })}
              className="rounded-2xl border p-4 text-left space-y-1 transition cursor-pointer disabled:opacity-45"
              style={{
                borderColor: 'var(--border-strong)',
                background: 'var(--bg-elevated)'
              }}
            >
              <div className="text-sm" style={{ color: 'var(--text-primary)' }}>
                稳妥微甜小路（进第 8 格）
              </div>
              <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>
                步步稳扎稳打，抽取推拉温和档位任务
              </p>
            </button>
            <button
              type="button"
              disabled={!canAct}
              onClick={() => void onAction('choose-fork', { route: 'shortcut' })}
              className="rounded-2xl border p-4 text-left space-y-1 transition cursor-pointer disabled:opacity-45"
              style={{
                borderColor: 'var(--accent-primary)',
                background: 'color-mix(in srgb, var(--accent-primary) 16%, var(--bg-elevated))'
              }}
            >
              <div className="text-sm" style={{ color: 'var(--text-primary)' }}>
                高能捷径（直跃第 10 格）
              </div>
              <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>
                领先 2 格大幅缩短距离，但立刻触发热辣高能事件
              </p>
            </button>
          </div>
        </div>
      )}

      {state.turnPhase === 'resolve-event' && state.activeEvent && (
        <div className="cyber-card-glow rounded-3xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span
              className="inline-flex items-center gap-1.5"
              style={{ color: 'var(--accent-gold)' }}
            >
              {state.activeEvent.kind === 'item' ? (
                <Gift className="h-4 w-4" />
              ) : (
                <Flame className="h-4 w-4" style={{ color: 'var(--accent-primary)' }} />
              )}
              <span>
                第 {state.activeEvent.tileIndex} 格 · {state.activeEvent.tileLabel}
              </span>
            </span>
            <span
              className="rounded-full border px-2.5 py-0.5"
              style={{ borderColor: 'var(--border-strong)', color: 'var(--accent-primary)' }}
            >
              {getDuoTemperatureMeta(state.activeEvent.temperature).shortLabel}
              {state.activeEvent.reversed ? ' · 已反转' : ''}
            </span>
          </div>

          <div className="space-y-1.5">
            <div className="text-xs" style={{ color: 'var(--text-secondary)' }}>
              执行方：{state.seats[state.activeEvent.executorSeat].avatar}{' '}
              {state.seats[state.activeEvent.executorSeat].name}
              {state.activeEvent.kind === 'overlap' ? '（双人协同贴贴事件）' : ''}
            </div>
            <div className="text-base sm:text-lg" style={{ color: 'var(--text-primary)' }}>
              {state.activeEvent.title}
            </div>
            <p className="text-sm leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
              {state.activeEvent.detail}
            </p>
          </div>

          {/* 可用道具卡（反转 / 跳过） */}
          {state.activeEvent.kind !== 'item' && (
            <div className="flex flex-wrap gap-2">
              {(['reverse', 'skip'] as IntimateBoardItemType[]).map((itemType) =>
                myItems.includes(itemType) ? (
                  <button
                    key={itemType}
                    type="button"
                    onClick={() =>
                      void onAction('use-item', {
                        item: itemType,
                        ...(isOnline ? {} : { seatId: activeBagSeat })
                      })
                    }
                    className="inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs transition cursor-pointer"
                    style={{
                      borderColor: 'var(--accent-gold)',
                      background: 'color-mix(in srgb, var(--accent-gold) 12%, var(--bg-surface))',
                      color: 'var(--accent-gold)'
                    }}
                  >
                    <Sparkles className="h-3.5 w-3.5" />
                    <span>使用「{INTIMATE_BOARD_ITEM_META[itemType].label}」</span>
                  </button>
                ) : null
              )}
            </div>
          )}

          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => void onAction('soft-skip')}
              className="inline-flex items-center justify-center gap-1.5 rounded-2xl border px-4 py-3 text-sm transition cursor-pointer"
              style={{
                borderColor: 'var(--border-subtle)',
                background: 'var(--bg-surface)',
                color: 'var(--text-secondary)'
              }}
            >
              <SkipForward className="h-4 w-4" />
              <span>温柔跳过</span>
            </button>
            <button
              type="button"
              onClick={() => void onAction('complete-event')}
              className="inline-flex items-center justify-center gap-1.5 rounded-2xl border px-4 py-3 text-sm transition cursor-pointer"
              style={{
                borderColor: 'var(--accent-primary)',
                background: 'color-mix(in srgb, var(--accent-primary) 18%, var(--bg-surface))',
                color: 'var(--text-primary)'
              }}
            >
              <CheckCircle2 className="h-4 w-4" />
              <span>完成兑现 · 换对方掷骰</span>
            </button>
          </div>
        </div>
      )}

      {/* 三幕 22 格暖木棋盘总览 */}
      <div className="cyber-card rounded-3xl p-4 sm:p-5 space-y-4">
        {(['act1', 'act2', 'act3'] as const).map((act) => {
          const tilesInAct = state.tiles.filter((t) => t.act === act);
          return (
            <div key={act} className="space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span style={{ color: 'var(--accent-gold)' }}>{ACT_TITLES[act].name}</span>
                <span style={{ color: 'var(--text-muted)' }}>{ACT_TITLES[act].range}</span>
              </div>
              <div className="grid grid-cols-4 sm:grid-cols-7 gap-2">
                {tilesInAct.map((tile) => {
                  const hasBottom = state.positions.bottom === tile.index;
                  const hasTop = state.positions.top === tile.index;
                  const bothHere = hasBottom && hasTop;

                  return (
                    <div
                      key={tile.index}
                      className="rounded-xl border p-2 text-xs space-y-1 transition"
                      style={{
                        borderColor: bothHere
                          ? 'var(--accent-primary)'
                          : hasBottom || hasTop
                            ? 'var(--accent-gold)'
                            : tile.type === 'fork' || tile.type === 'finish'
                              ? 'color-mix(in srgb, var(--accent-primary) 42%, var(--border-subtle))'
                              : 'var(--border-subtle)',
                        background:
                          hasBottom || hasTop
                            ? 'color-mix(in srgb, var(--accent-gold) 14%, var(--bg-elevated))'
                            : 'var(--bg-elevated)'
                      }}
                    >
                      <div className="flex items-center justify-between">
                        <span style={{ color: 'var(--text-muted)' }}>{tile.index}</span>
                        <span>
                          {hasBottom ? state.seats.bottom.avatar : ''}
                          {hasTop ? state.seats.top.avatar : ''}
                        </span>
                      </div>
                      <div className="truncate" style={{ color: 'var(--text-primary)' }}>
                        {tile.label}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>

      {/* 提前收官按钮 */}
      {state.history.length > 0 && (
        <div className="flex justify-end">
          <button
            type="button"
            onClick={() => void onAction('finish-session')}
            className="rounded-xl border px-3.5 py-2 text-xs transition cursor-pointer"
            style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
          >
            提前收官并保存本局战报
          </button>
        </div>
      )}
    </div>
  );
}
