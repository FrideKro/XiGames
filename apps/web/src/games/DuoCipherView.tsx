import { useEffect, useState } from 'react';
import type {
  DuoCipherClientState,
  DuoCipherColorWiresManual,
  DuoCipherColorWiresPanel,
  DuoCipherCoordMazeManual,
  DuoCipherCoordMazePanel,
  DuoCipherMazeDir,
  DuoCipherMazeWall,
  DuoCipherRhythmSwitchesManual,
  DuoCipherRhythmSwitchesPanel,
  DuoCipherSymbolKeypadManual,
  DuoCipherSymbolKeypadPanel,
  DuoCipherWireColor
} from '@xigames/games';
import { formatCoordLabel, WIRE_COLOR_META } from '@xigames/games';

interface DuoCipherViewProps {
  state: DuoCipherClientState;
  isAdmin: boolean;
  onAction: (type: string, payload?: unknown) => Promise<boolean>;
  onRestart: () => void;
}

const WIRE_STYLE: Record<
  DuoCipherWireColor,
  { bg: string; border: string; text: string; dot: string }
> = {
  crimson: {
    bg: 'rgba(190, 18, 60, 0.16)',
    border: 'rgba(190, 18, 60, 0.65)',
    text: '#fca5a5',
    dot: '#e11d48'
  },
  amber: {
    bg: 'rgba(217, 119, 6, 0.18)',
    border: 'rgba(217, 119, 6, 0.72)',
    text: '#fde68a',
    dot: '#f59e0b'
  },
  jade: {
    bg: 'rgba(21, 128, 61, 0.18)',
    border: 'rgba(22, 163, 74, 0.7)',
    text: '#86efac',
    dot: '#22c55e'
  },
  indigo: {
    bg: 'rgba(29, 78, 216, 0.18)',
    border: 'rgba(59, 130, 246, 0.7)',
    text: '#bfdbfe',
    dot: '#3b82f6'
  },
  ivory: {
    bg: 'rgba(245, 240, 230, 0.18)',
    border: 'rgba(231, 219, 198, 0.78)',
    text: '#fef3c7',
    dot: '#f5efe6'
  }
};

const DIFFICULTY_LABEL: Record<DuoCipherClientState['difficulty'], string> = {
  chill: '轻松微甜',
  standard: '标准默契',
  intense: '极限拆弹'
};

function useCountdownSeconds(
  targetEndsAt: number | null,
  pausedMs: number | null,
  serverNow: number
): number {
  const [clockOffset, setClockOffset] = useState(() => serverNow - Date.now());
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    setClockOffset(serverNow - Date.now());
  }, [serverNow]);

  useEffect(() => {
    if (!targetEndsAt) return;
    setNow(Date.now());
    const timer = window.setInterval(() => {
      setNow(Date.now());
    }, 200);
    return () => window.clearInterval(timer);
  }, [targetEndsAt]);

  if (targetEndsAt) {
    return Math.max(0, Math.ceil((targetEndsAt - (now + clockOffset)) / 1000));
  }
  if (typeof pausedMs === 'number') {
    return Math.max(0, Math.ceil(pausedMs / 1000));
  }
  return 0;
}

function formatClock(sec: number): string {
  const safe = Math.max(0, Math.floor(sec));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function hasWall(
  walls: readonly DuoCipherMazeWall[],
  row: number,
  col: number,
  dir: DuoCipherMazeDir
): boolean {
  return walls.some((w) => w.row === row && w.col === col && w.dir === dir);
}

function ColorWiresPanelView({
  panel,
  busy,
  onPress
}: {
  panel: DuoCipherColorWiresPanel;
  busy: boolean;
  onPress: (wireIndex: number) => void;
}) {
  const sealMeta = WIRE_COLOR_META[panel.sealColor];
  const sealStyle = WIRE_STYLE[panel.sealColor];

  return (
    <div className="space-y-4">
      {/* 铭牌与进度 */}
      <div
        className="flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5"
        style={{ background: 'var(--bg-muted)', borderColor: 'var(--border-subtle)' }}
      >
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <span
            className="rounded-lg border px-2.5 py-1 text-xs"
            style={{
              background: 'var(--bg-elevated)',
              borderColor: 'var(--border-subtle)',
              color: 'var(--text-primary)'
            }}
          >
            铭牌尾数：{panel.serialLastDigit}（{panel.serialLastDigit % 2 === 0 ? '偶' : '奇'}）
          </span>
          <span
            className="inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs"
            style={{
              background: sealStyle.bg,
              borderColor: sealStyle.border,
              color: 'var(--text-primary)'
            }}
          >
            <span
              className="inline-block h-2.5 w-2.5 rounded-full"
              style={{ background: sealStyle.dot }}
            />
            木纹印章：{sealMeta.label}
          </span>
        </div>
        <div className="flex items-center gap-1.5 text-xs" style={{ color: 'var(--text-muted)' }}>
          <span>解锁进度</span>
          {Array.from({ length: panel.targetLength }, (_, idx) => {
            const lit = idx < panel.pressedIndices.length;
            return (
              <span
                key={idx}
                className="inline-block h-3 w-3 rounded-full border transition-all"
                style={{
                  background: lit ? '#22c55e' : 'transparent',
                  borderColor: lit ? '#22c55e' : 'var(--border-subtle)'
                }}
              />
            );
          })}
        </div>
      </div>

      {/* 导线按钮列表 */}
      <div className="grid gap-2.5">
        {panel.wires.map((wire) => {
          const meta = WIRE_COLOR_META[wire.color];
          const style = WIRE_STYLE[wire.color];
          const orderPos = panel.pressedIndices.indexOf(wire.index);
          const isPressed = orderPos >= 0;

          return (
            <button
              key={wire.index}
              type="button"
              disabled={busy || isPressed}
              onClick={() => onPress(wire.index)}
              className="flex min-h-[54px] items-center justify-between rounded-xl border px-4 py-3 text-left transition-all active:scale-[0.98] disabled:opacity-70"
              style={{
                background: isPressed ? 'rgba(34, 197, 94, 0.16)' : style.bg,
                borderColor: isPressed ? 'rgba(34, 197, 94, 0.72)' : style.border,
                color: 'var(--text-primary)'
              }}
            >
              <div className="flex items-center gap-3">
                <span
                  className="flex h-8 w-8 items-center justify-center rounded-lg text-sm"
                  style={{
                    background: style.dot,
                    color: wire.color === 'ivory' ? '#2c1d16' : '#ffffff'
                  }}
                >
                  {meta.shape}
                </span>
                <div>
                  <div className="text-sm">
                    第 {wire.index + 1} 枚 · {meta.label}导线
                  </div>
                  <div className="text-xs" style={{ color: 'var(--text-muted)' }}>
                    由上至下 #{wire.index + 1}
                  </div>
                </div>
              </div>
              <span
                className="rounded-full border px-2.5 py-1 text-xs"
                style={{
                  borderColor: isPressed ? 'rgba(34, 197, 94, 0.6)' : 'var(--border-subtle)',
                  color: isPressed ? '#22c55e' : 'var(--text-muted)'
                }}
              >
                {isPressed ? `已锁 #${orderPos + 1}` : '按下'}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

function ColorWiresManualView({ manual }: { manual: DuoCipherColorWiresManual }) {
  return (
    <div className="space-y-3">
      <div className="text-sm" style={{ color: 'var(--text-secondary)' }}>
        {manual.intro}
      </div>
      <div className="space-y-2.5">
        {manual.rules.map((rule) => (
          <div
            key={rule.step}
            className="rounded-xl border p-3.5"
            style={{ background: 'var(--bg-muted)', borderColor: 'var(--border-subtle)' }}
          >
            <div className="flex items-start gap-2.5">
              <span
                className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs"
                style={{ background: 'var(--accent-primary)', color: '#ffffff' }}
              >
                {rule.step}
              </span>
              <div className="space-y-1">
                <div className="text-sm" style={{ color: 'var(--text-primary)' }}>
                  条件：{rule.condition}
                </div>
                <div className="text-sm" style={{ color: 'var(--accent-primary)' }}>
                  操作：{rule.action}
                </div>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function SymbolKeypadPanelView({
  panel,
  busy,
  onPress
}: {
  panel: DuoCipherSymbolKeypadPanel;
  busy: boolean;
  onPress: (symbolId: DuoCipherSymbolKeypadPanel['tiles'][number]['id']) => void;
}) {
  return (
    <div className="space-y-4">
      <div
        className="flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 text-xs"
        style={{
          background: 'var(--bg-muted)',
          borderColor: 'var(--border-subtle)',
          color: 'var(--text-secondary)'
        }}
      >
        <span>{panel.orderHintBadge}</span>
        <span>
          已点亮 {panel.pressedIds.length} / {panel.tiles.length}
        </span>
      </div>

      <div className="grid grid-cols-2 gap-3">
        {panel.tiles.map((tile) => {
          const orderPos = panel.pressedIds.indexOf(tile.id);
          const isLit = orderPos >= 0;
          return (
            <button
              key={tile.id}
              type="button"
              disabled={busy || isLit}
              onClick={() => onPress(tile.id)}
              className="flex min-h-[96px] flex-col items-center justify-center gap-1.5 rounded-2xl border p-4 transition-all active:scale-[0.97] disabled:opacity-80"
              style={{
                background: isLit ? 'rgba(217, 119, 6, 0.22)' : 'var(--bg-elevated)',
                borderColor: isLit ? 'var(--accent-primary)' : 'var(--border-subtle)',
                color: 'var(--text-primary)'
              }}
            >
              <span className="text-3xl leading-none">{tile.glyph}</span>
              <span className="text-sm">{tile.label}</span>
              {isLit && (
                <span className="text-xs" style={{ color: 'var(--accent-primary)' }}>
                  第 {orderPos + 1} 步已亮
                </span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}

function SymbolKeypadManualView({ manual }: { manual: DuoCipherSymbolKeypadManual }) {
  return (
    <div className="space-y-3">
      <div className="text-sm" style={{ color: 'var(--text-secondary)' }}>
        {manual.intro}
      </div>
      <div
        className="rounded-xl border px-3 py-2 text-xs"
        style={{
          background: 'rgba(217, 119, 6, 0.12)',
          borderColor: 'rgba(217, 119, 6, 0.45)',
          color: 'var(--accent-primary)'
        }}
      >
        按压方向：{manual.reverseOrder ? '逆行（从下到上 ↑）' : '顺行（从上到下 ↓）'}
      </div>

      <div
        className={`grid gap-2.5 ${manual.columns.length === 1 ? 'grid-cols-1' : 'grid-cols-3'}`}
      >
        {manual.columns.map((col) => (
          <div
            key={col.id}
            className="rounded-xl border p-2.5"
            style={{ background: 'var(--bg-muted)', borderColor: 'var(--border-subtle)' }}
          >
            <div
              className="mb-2 border-b pb-1.5 text-center text-xs"
              style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-muted)' }}
            >
              {col.label}
            </div>
            <div className="space-y-1.5">
              {col.symbols.map((sym, idx) => (
                <div
                  key={sym.id}
                  className="flex items-center justify-between rounded-lg px-2 py-1.5 text-xs"
                  style={{ background: 'var(--bg-elevated)', color: 'var(--text-primary)' }}
                >
                  <span className="flex items-center gap-1.5">
                    <span className="text-base leading-none">{sym.glyph}</span>
                    <span>{sym.label}</span>
                  </span>
                  <span style={{ color: 'var(--text-muted)' }}>{idx + 1}</span>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function CoordMazePanelView({
  panel,
  busy,
  onMove
}: {
  panel: DuoCipherCoordMazePanel;
  busy: boolean;
  onMove: (dir: DuoCipherMazeDir) => void;
}) {
  const cols = ['A', 'B', 'C', 'D'].slice(0, panel.gridSize);

  return (
    <div className="space-y-4">
      <div
        className="flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 text-xs"
        style={{
          background: 'var(--bg-muted)',
          borderColor: 'var(--border-subtle)',
          color: 'var(--text-secondary)'
        }}
      >
        <span>
          绿色灯标：{formatCoordLabel(panel.beacons[0])} / {formatCoordLabel(panel.beacons[1])}
        </span>
        <span>
          当前 {formatCoordLabel(panel.playerPos)} → 出口 {formatCoordLabel(panel.goalPos)}
        </span>
      </div>

      {/* 4x4 迷宫棋盘 */}
      <div className="mx-auto max-w-[280px]">
        <div
          className="mb-1 grid grid-cols-[20px_repeat(4,1fr)] gap-1 text-center text-xs"
          style={{ color: 'var(--text-muted)' }}
        >
          <span />
          {cols.map((c) => (
            <span key={c}>{c}</span>
          ))}
        </div>
        <div className="space-y-1">
          {Array.from({ length: panel.gridSize }, (_, row) => (
            <div key={row} className="grid grid-cols-[20px_repeat(4,1fr)] items-center gap-1">
              <span className="text-center text-xs" style={{ color: 'var(--text-muted)' }}>
                {row + 1}
              </span>
              {Array.from({ length: panel.gridSize }, (_, col) => {
                const isPlayer = panel.playerPos.row === row && panel.playerPos.col === col;
                const isGoal = panel.goalPos.row === row && panel.goalPos.col === col;
                const isBeacon = panel.beacons.some((b) => b.row === row && b.col === col);
                const hitTop = hasWall(panel.hitWalls, row, col, 'up');
                const hitBottom = hasWall(panel.hitWalls, row, col, 'down');
                const hitLeft = hasWall(panel.hitWalls, row, col, 'left');
                const hitRight = hasWall(panel.hitWalls, row, col, 'right');

                return (
                  <div
                    key={col}
                    className="relative flex aspect-square items-center justify-center rounded-lg border text-sm"
                    style={{
                      background: isPlayer
                        ? 'rgba(217, 119, 6, 0.28)'
                        : isGoal
                          ? 'rgba(234, 179, 8, 0.16)'
                          : 'var(--bg-elevated)',
                      borderTopColor: hitTop ? '#ef4444' : 'var(--border-subtle)',
                      borderBottomColor: hitBottom ? '#ef4444' : 'var(--border-subtle)',
                      borderLeftColor: hitLeft ? '#ef4444' : 'var(--border-subtle)',
                      borderRightColor: hitRight ? '#ef4444' : 'var(--border-subtle)',
                      borderTopWidth: hitTop ? '3px' : '1px',
                      borderBottomWidth: hitBottom ? '3px' : '1px',
                      borderLeftWidth: hitLeft ? '3px' : '1px',
                      borderRightWidth: hitRight ? '3px' : '1px'
                    }}
                  >
                    {isBeacon && (
                      <span
                        className="pointer-events-none absolute inset-1.5 rounded-full border-2"
                        style={{ borderColor: '#22c55e' }}
                      />
                    )}
                    {isPlayer ? (
                      <span className="text-lg leading-none" title="当前位置">
                        🟠
                      </span>
                    ) : isGoal ? (
                      <span className="text-lg leading-none" title="出口锁孔">
                        🔓
                      </span>
                    ) : (
                      <span className="text-xs" style={{ color: 'var(--text-muted)' }}>
                        ·
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
          ))}
        </div>
      </div>

      {/* 十字方向触控键 */}
      <div className="mx-auto grid max-w-[220px] grid-cols-3 gap-2">
        <div />
        <button
          type="button"
          disabled={busy}
          onClick={() => onMove('up')}
          className="flex h-12 items-center justify-center rounded-xl border text-base transition-all active:scale-95"
          style={{
            background: 'var(--bg-elevated)',
            borderColor: 'var(--border-subtle)',
            color: 'var(--text-primary)'
          }}
        >
          ↑ 上
        </button>
        <div />
        <button
          type="button"
          disabled={busy}
          onClick={() => onMove('left')}
          className="flex h-12 items-center justify-center rounded-xl border text-base transition-all active:scale-95"
          style={{
            background: 'var(--bg-elevated)',
            borderColor: 'var(--border-subtle)',
            color: 'var(--text-primary)'
          }}
        >
          ← 左
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={() => onMove('down')}
          className="flex h-12 items-center justify-center rounded-xl border text-base transition-all active:scale-95"
          style={{
            background: 'var(--bg-elevated)',
            borderColor: 'var(--border-subtle)',
            color: 'var(--text-primary)'
          }}
        >
          ↓ 下
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={() => onMove('right')}
          className="flex h-12 items-center justify-center rounded-xl border text-base transition-all active:scale-95"
          style={{
            background: 'var(--bg-elevated)',
            borderColor: 'var(--border-subtle)',
            color: 'var(--text-primary)'
          }}
        >
          右 →
        </button>
      </div>
    </div>
  );
}

function CoordMazeManualView({ manual }: { manual: DuoCipherCoordMazeManual }) {
  const cols = ['A', 'B', 'C', 'D'];
  return (
    <div className="space-y-3">
      <div className="text-sm" style={{ color: 'var(--text-secondary)' }}>
        {manual.intro}
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        {manual.mazes.map((maze) => (
          <div
            key={maze.id}
            className="rounded-xl border p-3"
            style={{ background: 'var(--bg-muted)', borderColor: 'var(--border-subtle)' }}
          >
            <div className="mb-2 flex items-center justify-between text-xs">
              <span style={{ color: 'var(--text-primary)' }}>{maze.label}</span>
              <span style={{ color: '#22c55e' }}>
                灯标 {formatCoordLabel(maze.beacons[0])} / {formatCoordLabel(maze.beacons[1])}
              </span>
            </div>

            <div className="mx-auto max-w-[196px]">
              <div
                className="mb-1 grid grid-cols-[16px_repeat(4,1fr)] text-center text-xs"
                style={{ color: 'var(--text-muted)' }}
              >
                <span />
                {cols.map((c) => (
                  <span key={c}>{c}</span>
                ))}
              </div>
              {Array.from({ length: maze.gridSize }, (_, row) => (
                <div key={row} className="grid grid-cols-[16px_repeat(4,1fr)] items-center">
                  <span className="text-center text-xs" style={{ color: 'var(--text-muted)' }}>
                    {row + 1}
                  </span>
                  {Array.from({ length: maze.gridSize }, (_, col) => {
                    const isBeacon = maze.beacons.some((b) => b.row === row && b.col === col);
                    const isStart =
                      maze.startPos && maze.startPos.row === row && maze.startPos.col === col;
                    const isGoal =
                      maze.goalPos && maze.goalPos.row === row && maze.goalPos.col === col;
                    const wallTop = hasWall(maze.walls, row, col, 'up');
                    const wallBottom = hasWall(maze.walls, row, col, 'down');
                    const wallLeft = hasWall(maze.walls, row, col, 'left');
                    const wallRight = hasWall(maze.walls, row, col, 'right');

                    return (
                      <div
                        key={col}
                        className="relative flex aspect-square items-center justify-center text-xs"
                        style={{
                          background: 'var(--bg-elevated)',
                          borderTop: wallTop
                            ? '3px solid #d97706'
                            : '1px solid rgba(148,163,184,0.18)',
                          borderBottom: wallBottom
                            ? '3px solid #d97706'
                            : '1px solid rgba(148,163,184,0.18)',
                          borderLeft: wallLeft
                            ? '3px solid #d97706'
                            : '1px solid rgba(148,163,184,0.18)',
                          borderRight: wallRight
                            ? '3px solid #d97706'
                            : '1px solid rgba(148,163,184,0.18)'
                        }}
                      >
                        {isBeacon && (
                          <span
                            className="pointer-events-none absolute inset-1 rounded-full border-2"
                            style={{ borderColor: '#22c55e' }}
                          />
                        )}
                        {isStart ? '起' : isGoal ? '终' : ''}
                      </div>
                    );
                  })}
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function RhythmSwitchesPanelView({
  panel,
  remainingSeconds,
  busy,
  onToggle,
  onSubmit
}: {
  panel: DuoCipherRhythmSwitchesPanel;
  remainingSeconds: number;
  busy: boolean;
  onToggle: (switchIndex: number) => void;
  onSubmit: () => void;
}) {
  return (
    <div className="space-y-4">
      <div
        className="flex items-center justify-between rounded-xl border px-4 py-2.5"
        style={{ background: 'var(--bg-muted)', borderColor: 'var(--border-subtle)' }}
      >
        <div className="text-sm" style={{ color: 'var(--text-primary)' }}>
          频率码：{panel.freqLetter}-{panel.freqDigit}
        </div>
        <div className="text-xs" style={{ color: 'var(--accent-primary)' }}>
          当前剩余：{remainingSeconds} 秒（个位 {remainingSeconds % 10}）
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {panel.switches.map((sw) => {
          const ledMeta = WIRE_COLOR_META[sw.ledColor];
          const ledStyle = WIRE_STYLE[sw.ledColor];
          return (
            <button
              key={sw.index}
              type="button"
              disabled={busy}
              onClick={() => onToggle(sw.index)}
              className="flex flex-col items-center gap-2.5 rounded-2xl border p-3.5 transition-all active:scale-[0.97]"
              style={{
                background: sw.isUp ? 'rgba(217, 119, 6, 0.16)' : 'var(--bg-elevated)',
                borderColor: sw.isUp ? 'var(--accent-primary)' : 'var(--border-subtle)',
                color: 'var(--text-primary)'
              }}
            >
              <div className="flex items-center gap-1.5 text-xs">
                <span
                  className="inline-block h-2.5 w-2.5 rounded-full"
                  style={{ background: ledStyle.dot }}
                />
                <span>{ledMeta.label}</span>
              </div>
              <div className="text-base">拨片 {sw.label}</div>
              <div
                className="flex h-12 w-10 flex-col items-center justify-between rounded-full border p-1"
                style={{ background: 'var(--bg-muted)', borderColor: 'var(--border-subtle)' }}
              >
                <span
                  className="h-4 w-7 rounded-full transition-all"
                  style={{
                    background: sw.isUp ? 'var(--accent-primary)' : 'transparent'
                  }}
                />
                <span
                  className="h-4 w-7 rounded-full transition-all"
                  style={{
                    background: !sw.isUp ? 'var(--text-muted)' : 'transparent'
                  }}
                />
              </div>
              <span
                className="text-xs"
                style={{ color: sw.isUp ? 'var(--accent-primary)' : 'var(--text-muted)' }}
              >
                {sw.isUp ? '当前：上' : '当前：下'}
              </span>
            </button>
          );
        })}
      </div>

      <button
        type="button"
        disabled={busy}
        onClick={onSubmit}
        className="w-full rounded-xl py-3.5 text-base transition-all active:scale-[0.99] disabled:opacity-60"
        style={{ background: 'var(--accent-primary)', color: '#ffffff' }}
      >
        校准落闸（当前 {remainingSeconds} 秒）
      </button>
    </div>
  );
}

function RhythmSwitchesManualView({ manual }: { manual: DuoCipherRhythmSwitchesManual }) {
  return (
    <div className="space-y-3">
      <div className="text-sm" style={{ color: 'var(--text-secondary)' }}>
        {manual.intro}
      </div>
      <div className="space-y-2">
        {manual.switchRules.map((item) => (
          <div
            key={item.label}
            className="rounded-xl border px-3.5 py-2.5 text-sm"
            style={{ background: 'var(--bg-muted)', borderColor: 'var(--border-subtle)' }}
          >
            <span style={{ color: 'var(--accent-primary)' }}>{item.label}：</span>
            <span style={{ color: 'var(--text-primary)' }}>{item.ruleText}</span>
          </div>
        ))}
      </div>
      <div
        className="rounded-xl border p-3.5 text-sm"
        style={{
          background: 'rgba(217, 119, 6, 0.14)',
          borderColor: 'rgba(217, 119, 6, 0.5)',
          color: 'var(--text-primary)'
        }}
      >
        落闸时机：{manual.timingRuleText}
      </div>
    </div>
  );
}

export function DuoCipherView({ state, isAdmin, onAction, onRestart }: DuoCipherViewProps) {
  const [busy, setBusy] = useState(false);

  const activeEndsAt =
    state.stage === 'memorize'
      ? state.memorizeEndsAt
      : state.stage === 'defusing'
        ? state.stageEndsAt
        : null;

  const remainingSeconds = useCountdownSeconds(
    activeEndsAt,
    state.stage === 'handoff' ? state.remainingMsAtPause : null,
    state.serverNow
  );

  const runAction = async (type: string, payload?: unknown) => {
    if (busy) return;
    setBusy(true);
    try {
      await onAction(type, payload);
    } finally {
      setBusy(false);
    }
  };

  const renderManual = () => {
    const manual = state.guideManual;
    if (!manual) return null;
    switch (manual.kind) {
      case 'color-wires':
        return <ColorWiresManualView manual={manual} />;
      case 'symbol-keypad':
        return <SymbolKeypadManualView manual={manual} />;
      case 'coord-maze':
        return <CoordMazeManualView manual={manual} />;
      case 'rhythm-switches':
        return <RhythmSwitchesManualView manual={manual} />;
    }
  };

  const renderOperatorPanel = () => {
    const panel = state.operatorPanel;
    if (!panel) return null;
    switch (panel.kind) {
      case 'color-wires':
        return (
          <ColorWiresPanelView
            panel={panel}
            busy={busy}
            onPress={(wireIndex) => void runAction('press-wire', { wireIndex })}
          />
        );
      case 'symbol-keypad':
        return (
          <SymbolKeypadPanelView
            panel={panel}
            busy={busy}
            onPress={(symbolId) => void runAction('press-symbol', { symbolId })}
          />
        );
      case 'coord-maze':
        return (
          <CoordMazePanelView
            panel={panel}
            busy={busy}
            onMove={(dir) => void runAction('move-maze', { dir })}
          />
        );
      case 'rhythm-switches':
        return (
          <RhythmSwitchesPanelView
            panel={panel}
            remainingSeconds={remainingSeconds}
            busy={busy}
            onToggle={(switchIndex) => void runAction('toggle-switch', { switchIndex })}
            onSubmit={() => void runAction('submit-switches')}
          />
        );
    }
  };

  const isUrgent = state.stage === 'defusing' && remainingSeconds <= 15;

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      {/* 顶部仪表盘 */}
      <div className="cyber-card flex flex-wrap items-center justify-between gap-3 p-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-base" style={{ color: 'var(--text-primary)' }}>
              第 {state.currentStageNumber} / {state.totalStages} 关 · {state.mechanismName}
            </span>
            <span
              className="rounded-full border px-2 py-0.5 text-xs"
              style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-muted)' }}
            >
              {DIFFICULTY_LABEL[state.difficulty]}
            </span>
          </div>
          <div
            className="flex flex-wrap items-center gap-3 text-xs"
            style={{ color: 'var(--text-muted)' }}
          >
            <span>得分 {state.score}</span>
            <span>连击 {state.streak}</span>
            <span>
              容错 {Math.max(0, state.maxMistakes - state.mistakes)} / {state.maxMistakes}
            </span>
          </div>
        </div>

        {(state.stage === 'defusing' ||
          state.stage === 'memorize' ||
          state.stage === 'handoff') && (
          <div
            className={`rounded-xl border px-3.5 py-2 text-center font-mono text-xl ${
              isUrgent ? 'animate-pulse' : ''
            }`}
            style={{
              background: isUrgent ? 'rgba(225, 29, 72, 0.16)' : 'var(--bg-muted)',
              borderColor: isUrgent ? 'rgba(225, 29, 72, 0.7)' : 'var(--border-subtle)',
              color: isUrgent ? '#fb7185' : 'var(--accent-primary)'
            }}
          >
            {formatClock(remainingSeconds)}
          </div>
        )}
      </div>

      {/* 实时反馈条 */}
      {state.lastFeedback && state.stage === 'defusing' && (
        <div
          className="rounded-xl border px-3.5 py-2.5 text-sm"
          style={{
            background:
              state.lastFeedback.level === 'warn' || state.lastFeedback.level === 'error'
                ? 'rgba(225, 29, 72, 0.12)'
                : state.lastFeedback.level === 'success'
                  ? 'rgba(34, 197, 94, 0.12)'
                  : 'var(--bg-muted)',
            borderColor:
              state.lastFeedback.level === 'warn' || state.lastFeedback.level === 'error'
                ? 'rgba(225, 29, 72, 0.45)'
                : state.lastFeedback.level === 'success'
                  ? 'rgba(34, 197, 94, 0.45)'
                  : 'var(--border-subtle)',
            color: 'var(--text-primary)'
          }}
        >
          {state.lastFeedback.message}
        </div>
      )}

      {/* 阶段 1：关前准备 */}
      {state.stage === 'briefing' && (
        <div className="cyber-card-glow space-y-5 p-5">
          <div className="space-y-1.5 text-center">
            <div className="text-xs" style={{ color: 'var(--accent-primary)' }}>
              {state.playMode === 'solo-relay' ? '单机记忆接力模式' : '双端背靠背语音拆弹'}
            </div>
            <h3 className="text-xl" style={{ color: 'var(--text-primary)' }}>
              第 {state.currentStageNumber} 关：{state.mechanismName}
            </h3>
            <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>
              {state.playMode === 'solo-relay'
                ? '提示者先看图纸记忆规则，隐藏后将手机递给操作者，靠口头指挥完成拆弹'
                : '两人屏幕信息完全隔离，切勿偷看对方屏幕，请通过语音高效沟通'}
            </p>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div
              className="rounded-xl border p-3.5"
              style={{ background: 'var(--bg-muted)', borderColor: 'var(--border-subtle)' }}
            >
              <div className="text-xs" style={{ color: 'var(--text-muted)' }}>
                本关操作者（看机关面板）
              </div>
              <div className="mt-1 text-base" style={{ color: 'var(--text-primary)' }}>
                {state.playMode === 'solo-relay' ? '接机方' : state.operatorName}
                {state.myRole === 'operator' ? '（你）' : ''}
              </div>
            </div>
            <div
              className="rounded-xl border p-3.5"
              style={{ background: 'var(--bg-muted)', borderColor: 'var(--border-subtle)' }}
            >
              <div className="text-xs" style={{ color: 'var(--text-muted)' }}>
                本关提示者（看图纸说明书）
              </div>
              <div className="mt-1 text-base" style={{ color: 'var(--text-primary)' }}>
                {state.playMode === 'solo-relay' ? '先看图纸方' : state.guideName}
                {state.myRole === 'guide' ? '（你）' : ''}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap gap-2.5">
            {state.playMode === 'online-duo' && (
              <button
                type="button"
                disabled={busy}
                onClick={() => void runAction('swap-roles')}
                className="flex-1 rounded-xl border px-4 py-3 text-sm transition-all active:scale-[0.98]"
                style={{
                  background: 'var(--bg-elevated)',
                  borderColor: 'var(--border-subtle)',
                  color: 'var(--text-primary)'
                }}
              >
                互换角色
              </button>
            )}
            <button
              type="button"
              disabled={busy}
              onClick={() => void runAction('start-stage')}
              className="flex-[2] rounded-xl px-4 py-3 text-base transition-all active:scale-[0.98]"
              style={{ background: 'var(--accent-primary)', color: '#ffffff' }}
            >
              {state.playMode === 'solo-relay' ? '提示者查看图纸' : '开始本关拆弹'}
            </button>
          </div>
        </div>
      )}

      {/* 阶段 2（单机）：提示者记忆图纸 */}
      {state.stage === 'memorize' && (
        <div className="cyber-card-glow space-y-4 p-5">
          <div className="flex items-center justify-between gap-2">
            <div>
              <div className="text-xs" style={{ color: 'var(--accent-primary)' }}>
                提示者记忆阶段（请勿让操作者看到）
              </div>
              <h3 className="text-lg" style={{ color: 'var(--text-primary)' }}>
                {state.guideManual?.title ?? state.mechanismName}
              </h3>
            </div>
          </div>

          {renderManual()}

          <button
            type="button"
            disabled={busy}
            onClick={() => void runAction('finish-memorize')}
            className="w-full rounded-xl py-3 text-base transition-all active:scale-[0.98]"
            style={{ background: 'var(--accent-primary)', color: '#ffffff' }}
          >
            记住了，隐藏图纸并递给 TA
          </button>
        </div>
      )}

      {/* 阶段 3（单机）：防窥移交屏 */}
      {state.stage === 'handoff' && (
        <div className="cyber-card-glow space-y-5 p-6 text-center">
          <div className="text-3xl">🔒</div>
          <div className="space-y-1.5">
            <h3 className="text-lg" style={{ color: 'var(--text-primary)' }}>
              图纸已加密隐藏
            </h3>
            <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>
              请将手机递给操作者，准备好后点击下方按钮开启拆弹面板
            </p>
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={() => void runAction('confirm-handoff')}
            className="w-full rounded-xl py-3.5 text-base transition-all active:scale-[0.98]"
            style={{ background: 'var(--accent-primary)', color: '#ffffff' }}
          >
            我已接过手机，开始拆弹
          </button>
        </div>
      )}

      {/* 阶段 4：正式拆弹中 */}
      {state.stage === 'defusing' && (
        <div className="cyber-card-glow space-y-4 p-5">
          {state.operatorPanel ? (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="text-xs" style={{ color: 'var(--accent-primary)' }}>
                    操作者面板 · 请向提示者描述你看到的细节
                  </div>
                  <h3 className="text-lg" style={{ color: 'var(--text-primary)' }}>
                    {state.mechanismName}
                  </h3>
                </div>
                {state.peekAvailable && (
                  <button
                    type="button"
                    disabled={busy || remainingSeconds <= 10}
                    onClick={() => void runAction('peek-manual')}
                    className="rounded-lg border px-3 py-1.5 text-xs transition-all disabled:opacity-50"
                    style={{
                      background: 'var(--bg-muted)',
                      borderColor: 'var(--border-subtle)',
                      color: 'var(--text-primary)'
                    }}
                  >
                    {remainingSeconds <= 10 ? '剩余不足10秒不可回看' : '紧急回看图纸（-10秒）'}
                  </button>
                )}
              </div>
              {renderOperatorPanel()}
            </>
          ) : state.guideManual ? (
            <>
              <div>
                <div className="text-xs" style={{ color: 'var(--accent-primary)' }}>
                  提示者图纸 · 你看不到实时面板，请口头询问并指挥 {state.operatorName}
                </div>
                <h3 className="text-lg" style={{ color: 'var(--text-primary)' }}>
                  {state.guideManual.title}
                </h3>
              </div>
              {renderManual()}
            </>
          ) : (
            <div className="py-6 text-center text-sm" style={{ color: 'var(--text-muted)' }}>
              当前为双人信息不对称拆弹，旁观视角已自动隐藏面板与图纸
            </div>
          )}
        </div>
      )}

      {/* 阶段 5：单关通关 */}
      {state.stage === 'stage-cleared' && (
        <div className="cyber-card-glow space-y-4 p-5 text-center">
          <div className="text-3xl">✨</div>
          <div className="space-y-1">
            <h3 className="text-xl" style={{ color: 'var(--text-primary)' }}>
              第 {state.currentStageNumber} 关拆弹成功
            </h3>
            <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>
              {state.lastFeedback?.message ?? '机关已稳稳解除'}
            </p>
          </div>
          {state.solutionSummary && (
            <div
              className="rounded-xl border px-3.5 py-2.5 text-xs"
              style={{
                background: 'var(--bg-muted)',
                borderColor: 'var(--border-subtle)',
                color: 'var(--text-secondary)'
              }}
            >
              本关复盘：{state.solutionSummary}
            </div>
          )}
          <button
            type="button"
            disabled={busy}
            onClick={() => void runAction('next-stage')}
            className="w-full rounded-xl py-3.5 text-base transition-all active:scale-[0.98]"
            style={{ background: 'var(--accent-primary)', color: '#ffffff' }}
          >
            {state.currentStageNumber >= state.totalStages ? '查看最终默契评级' : '进入下一关'}
          </button>
        </div>
      )}

      {/* 阶段 6：单关失败 */}
      {state.stage === 'stage-failed' && (
        <div className="cyber-card-glow space-y-4 p-5 text-center">
          <div className="text-3xl">💥</div>
          <div className="space-y-1">
            <h3 className="text-xl" style={{ color: '#fb7185' }}>
              第 {state.currentStageNumber} 关机关引爆
            </h3>
            <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>
              {state.failReason ?? '差一点点就解开了'}
            </p>
          </div>
          {state.solutionSummary && (
            <div
              className="rounded-xl border px-3.5 py-2.5 text-xs"
              style={{
                background: 'var(--bg-muted)',
                borderColor: 'var(--border-subtle)',
                color: 'var(--text-secondary)'
              }}
            >
              正确解法：{state.solutionSummary}
            </div>
          )}
          <div className="flex flex-wrap gap-2.5">
            <button
              type="button"
              disabled={busy}
              onClick={() => void runAction('retry-stage', { lowerDifficulty: false })}
              className="flex-1 rounded-xl px-4 py-3 text-sm transition-all active:scale-[0.98]"
              style={{ background: 'var(--accent-primary)', color: '#ffffff' }}
            >
              原难度重试本关
            </button>
            {state.canLowerDifficulty && (
              <button
                type="button"
                disabled={busy}
                onClick={() => void runAction('retry-stage', { lowerDifficulty: true })}
                className="flex-1 rounded-xl border px-4 py-3 text-sm transition-all active:scale-[0.98]"
                style={{
                  background: 'var(--bg-elevated)',
                  borderColor: 'var(--border-subtle)',
                  color: 'var(--text-primary)'
                }}
              >
                降低难度重试
              </button>
            )}
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={() => void runAction('finish-game')}
            className="w-full rounded-xl border py-2.5 text-xs transition-all"
            style={{
              background: 'transparent',
              borderColor: 'var(--border-subtle)',
              color: 'var(--text-muted)'
            }}
          >
            提前结束并结算本局战绩
          </button>
        </div>
      )}

      {/* 阶段 7：整局结算 */}
      {state.stage === 'summary' && (
        <div className="cyber-card-glow space-y-5 p-5">
          <div className="space-y-1.5 text-center">
            <div className="text-xs" style={{ color: 'var(--accent-primary)' }}>
              默契拆弹总评
            </div>
            <div className="text-3xl" style={{ color: 'var(--text-primary)' }}>
              {state.rating.grade} · {state.rating.title}
            </div>
            <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>
              {state.rating.comment}
            </p>
          </div>

          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            <div
              className="rounded-xl border p-3 text-center"
              style={{ background: 'var(--bg-muted)', borderColor: 'var(--border-subtle)' }}
            >
              <div className="text-xs" style={{ color: 'var(--text-muted)' }}>
                累计通关
              </div>
              <div className="mt-1 text-lg" style={{ color: 'var(--text-primary)' }}>
                {state.clearedCount} / {state.totalStages}
              </div>
            </div>
            <div
              className="rounded-xl border p-3 text-center"
              style={{ background: 'var(--bg-muted)', borderColor: 'var(--border-subtle)' }}
            >
              <div className="text-xs" style={{ color: 'var(--text-muted)' }}>
                默契总分
              </div>
              <div className="mt-1 text-lg" style={{ color: 'var(--accent-primary)' }}>
                {state.score}
              </div>
            </div>
            <div
              className="rounded-xl border p-3 text-center"
              style={{ background: 'var(--bg-muted)', borderColor: 'var(--border-subtle)' }}
            >
              <div className="text-xs" style={{ color: 'var(--text-muted)' }}>
                最高连击
              </div>
              <div className="mt-1 text-lg" style={{ color: 'var(--text-primary)' }}>
                {state.bestStreak}
              </div>
            </div>
            <div
              className="rounded-xl border p-3 text-center"
              style={{ background: 'var(--bg-muted)', borderColor: 'var(--border-subtle)' }}
            >
              <div className="text-xs" style={{ color: 'var(--text-muted)' }}>
                无伤通关
              </div>
              <div className="mt-1 text-lg" style={{ color: 'var(--text-primary)' }}>
                {state.flawlessCount} 关
              </div>
            </div>
          </div>

          {state.history.length > 0 && (
            <div className="space-y-2">
              <div className="text-xs" style={{ color: 'var(--text-muted)' }}>
                关卡战绩明细
              </div>
              {state.history.map((item) => (
                <div
                  key={item.stageNumber}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 text-xs"
                  style={{ background: 'var(--bg-muted)', borderColor: 'var(--border-subtle)' }}
                >
                  <div style={{ color: 'var(--text-primary)' }}>
                    第 {item.stageNumber} 关 · {item.mechanismName}
                  </div>
                  <div className="flex items-center gap-3" style={{ color: 'var(--text-muted)' }}>
                    <span>耗时 {item.elapsedSeconds} 秒</span>
                    <span>失误 {item.mistakes} 次</span>
                    <span style={{ color: item.cleared ? '#22c55e' : '#fb7185' }}>
                      {item.cleared ? `+${item.scoreEarned} 分` : '未通关'}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}

          {isAdmin && (
            <button
              type="button"
              onClick={onRestart}
              className="w-full rounded-xl py-3.5 text-base transition-all active:scale-[0.98]"
              style={{ background: 'var(--accent-primary)', color: '#ffffff' }}
            >
              再来一局
            </button>
          )}
        </div>
      )}
    </div>
  );
}
