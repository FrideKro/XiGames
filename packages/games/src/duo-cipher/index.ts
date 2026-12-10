import { z } from 'zod';
import type {
  GameActionContext,
  GameConfigField,
  GameModule,
  GameRecordSummaryDraft,
  GameReduceResult
} from '@xigames/shared';

export type DuoCipherDifficulty = 'chill' | 'standard' | 'intense';
export type DuoCipherPlayMode = 'online-duo' | 'solo-relay';
export type DuoCipherStage =
  'briefing' | 'memorize' | 'handoff' | 'defusing' | 'stage-cleared' | 'stage-failed' | 'summary';
export type DuoCipherMechanismType =
  'color-wires' | 'symbol-keypad' | 'coord-maze' | 'rhythm-switches';

export type DuoCipherWireColor = 'crimson' | 'amber' | 'jade' | 'indigo' | 'ivory';
export type DuoCipherSymbolId =
  | 'sun'
  | 'moon'
  | 'star'
  | 'hourglass'
  | 'key'
  | 'feather'
  | 'compass'
  | 'flame'
  | 'anchor'
  | 'crown'
  | 'note'
  | 'leaf';
export type DuoCipherMazeDir = 'up' | 'down' | 'left' | 'right';
export type DuoCipherTimingRuleKind = 'even' | 'odd' | 'lucky-digits';

export interface DuoCipherCoord {
  row: number;
  col: number;
}

export interface DuoCipherMazeWall {
  row: number;
  col: number;
  dir: DuoCipherMazeDir;
}

export interface DuoCipherColorWireItem {
  index: number;
  color: DuoCipherWireColor;
}

export interface DuoCipherColorWiresPanel {
  kind: 'color-wires';
  serialLastDigit: number;
  sealColor: 'crimson' | 'amber' | 'jade';
  wires: DuoCipherColorWireItem[];
  targetLength: number;
  pressedIndices: number[];
}

export interface DuoCipherColorWiresManual {
  kind: 'color-wires';
  title: string;
  intro: string;
  rules: Array<{
    step: number;
    condition: string;
    action: string;
  }>;
}

export interface DuoCipherSymbolTile {
  id: DuoCipherSymbolId;
  glyph: string;
  label: string;
}

export interface DuoCipherSymbolKeypadPanel {
  kind: 'symbol-keypad';
  tiles: DuoCipherSymbolTile[];
  pressedIds: DuoCipherSymbolId[];
  orderHintBadge: string;
}

export interface DuoCipherSymbolKeypadManual {
  kind: 'symbol-keypad';
  title: string;
  intro: string;
  reverseOrder: boolean;
  columns: Array<{
    id: string;
    label: string;
    symbols: DuoCipherSymbolTile[];
  }>;
}

export interface DuoCipherCoordMazePanel {
  kind: 'coord-maze';
  gridSize: number;
  playerPos: DuoCipherCoord;
  goalPos: DuoCipherCoord;
  beacons: [DuoCipherCoord, DuoCipherCoord];
  hitWalls: DuoCipherMazeWall[];
  stepsTaken: number;
}

export interface DuoCipherCoordMazeManual {
  kind: 'coord-maze';
  title: string;
  intro: string;
  mazes: Array<{
    id: string;
    label: string;
    gridSize: number;
    beacons: [DuoCipherCoord, DuoCipherCoord];
    walls: DuoCipherMazeWall[];
    startPos?: DuoCipherCoord;
    goalPos?: DuoCipherCoord;
  }>;
}

export interface DuoCipherSwitchItem {
  index: number;
  label: string;
  ledColor: 'crimson' | 'amber' | 'jade' | 'indigo';
  isUp: boolean;
}

export interface DuoCipherRhythmSwitchesPanel {
  kind: 'rhythm-switches';
  freqLetter: 'A' | 'B' | 'C';
  freqDigit: number;
  switches: DuoCipherSwitchItem[];
}

export interface DuoCipherRhythmSwitchesManual {
  kind: 'rhythm-switches';
  title: string;
  intro: string;
  switchRules: Array<{
    label: string;
    ruleText: string;
  }>;
  timingRuleText: string;
}

export type DuoCipherOperatorPanel =
  | DuoCipherColorWiresPanel
  | DuoCipherSymbolKeypadPanel
  | DuoCipherCoordMazePanel
  | DuoCipherRhythmSwitchesPanel;

export type DuoCipherGuideManual =
  | DuoCipherColorWiresManual
  | DuoCipherSymbolKeypadManual
  | DuoCipherCoordMazeManual
  | DuoCipherRhythmSwitchesManual;

export interface DuoCipherStageRecord {
  stageNumber: number;
  mechanism: DuoCipherMechanismType;
  mechanismName: string;
  operatorId: string;
  operatorName: string;
  guideId: string | null;
  guideName: string;
  cleared: boolean;
  mistakes: number;
  elapsedSeconds: number;
  scoreEarned: number;
  failReason?: string;
}

interface DuoCipherInternalPuzzle {
  mechanism: DuoCipherMechanismType;
  mechanismName: string;
  panel: DuoCipherOperatorPanel;
  manual: DuoCipherGuideManual;
  solutionSummary: string;
  wireSolution?: number[];
  symbolSolution?: DuoCipherSymbolId[];
  mazeWalls?: DuoCipherMazeWall[];
  switchSolution?: boolean[];
  timingRuleKind?: DuoCipherTimingRuleKind;
}

export const duoCipherConfigSchema = z.object({
  difficulty: z.enum(['chill', 'standard', 'intense']).default('standard'),
  totalStages: z.number().int().min(3).max(8).default(4),
  swapRolesEachStage: z.boolean().default(true),
  memorizeSeconds: z.number().int().min(6).max(15).default(8)
});

export type DuoCipherConfig = z.infer<typeof duoCipherConfigSchema>;

export const duoCipherDefaultConfig: DuoCipherConfig = {
  difficulty: 'standard',
  totalStages: 4,
  swapRolesEachStage: true,
  memorizeSeconds: 8
};

export const duoCipherConfigFields: GameConfigField[] = [
  {
    key: 'difficulty',
    label: '拆弹难度',
    description: '轻松 90 秒 3 次容错 / 标准 65 秒 2 次容错 / 极限 45 秒 1 次容错',
    type: 'select',
    options: [
      { label: '轻松微甜（90秒 · 3次容错）', value: 'chill' },
      { label: '标准默契（65秒 · 2次容错）', value: 'standard' },
      { label: '极限拆弹（45秒 · 1次容错）', value: 'intense' }
    ]
  },
  {
    key: 'totalStages',
    label: '总关卡数',
    description: '每关随机生成一道木质机关并轮换角色',
    type: 'number',
    min: 3,
    max: 8,
    step: 1
  },
  {
    key: 'swapRolesEachStage',
    label: '每关互换角色',
    description: '通关后自动互换操作者与提示者身份',
    type: 'boolean'
  },
  {
    key: 'memorizeSeconds',
    label: '单机记忆时长（秒）',
    description: '仅单人单机记忆接力模式生效，提示者看图纸的时间',
    type: 'number',
    min: 6,
    max: 15,
    step: 1
  }
];

export interface DuoCipherServerState {
  config: DuoCipherConfig;
  effectiveDifficulty: DuoCipherDifficulty;
  playMode: DuoCipherPlayMode;
  players: Array<{
    id: string;
    name: string;
    avatar: string;
  }>;
  stage: DuoCipherStage;
  currentStageNumber: number;
  totalStages: number;
  attemptIndex: number;
  seedBase: number;
  operatorId: string;
  guideId: string | null;
  puzzle: DuoCipherInternalPuzzle;
  timeLimitSeconds: number;
  remainingMsAtPause: number | null;
  stageStartedAt: number | null;
  stageEndsAt: number | null;
  memorizeEndsAt: number | null;
  maxMistakes: number;
  mistakes: number;
  peekUsed: boolean;
  lastFeedback: {
    level: 'info' | 'warn' | 'error' | 'success';
    message: string;
    at: number;
  } | null;
  failReason: string | null;
  score: number;
  streak: number;
  bestStreak: number;
  clearedCount: number;
  flawlessCount: number;
  history: DuoCipherStageRecord[];
}

export interface DuoCipherClientState {
  kind: 'duo-cipher';
  playMode: DuoCipherPlayMode;
  difficulty: DuoCipherDifficulty;
  stage: DuoCipherStage;
  currentStageNumber: number;
  totalStages: number;
  mechanism: DuoCipherMechanismType;
  mechanismName: string;
  myRole: 'operator' | 'guide' | 'relay' | 'spectator';
  operatorId: string;
  operatorName: string;
  guideId: string | null;
  guideName: string;
  timeLimitSeconds: number;
  serverNow: number;
  stageEndsAt: number | null;
  memorizeEndsAt: number | null;
  remainingMsAtPause: number | null;
  maxMistakes: number;
  mistakes: number;
  peekAvailable: boolean;
  operatorPanel: DuoCipherOperatorPanel | null;
  guideManual: DuoCipherGuideManual | null;
  lastFeedback: {
    level: 'info' | 'warn' | 'error' | 'success';
    message: string;
    at: number;
  } | null;
  failReason: string | null;
  solutionSummary: string | null;
  canLowerDifficulty: boolean;
  score: number;
  streak: number;
  bestStreak: number;
  clearedCount: number;
  flawlessCount: number;
  rating: {
    grade: string;
    title: string;
    comment: string;
  };
  history: DuoCipherStageRecord[];
}

export type DuoCipherAction =
  | { type: 'swap-roles' }
  | { type: 'start-stage' }
  | { type: 'finish-memorize' }
  | { type: 'confirm-handoff' }
  | { type: 'peek-manual' }
  | { type: 'press-wire'; payload?: { wireIndex?: number } }
  | { type: 'press-symbol'; payload?: { symbolId?: DuoCipherSymbolId } }
  | { type: 'move-maze'; payload?: { dir?: DuoCipherMazeDir } }
  | { type: 'toggle-switch'; payload?: { switchIndex?: number } }
  | { type: 'submit-switches' }
  | { type: 'next-stage' }
  | { type: 'retry-stage'; payload?: { lowerDifficulty?: boolean } }
  | { type: 'finish-game' }
  | {
      type: 'timeout-stage';
      payload?: {
        expectedStage?: DuoCipherStage;
        expectedStageNumber?: number;
        expectedAttempt?: number;
      };
    };

const DIFFICULTY_PARAMS: Record<
  DuoCipherDifficulty,
  { timeLimitSeconds: number; maxMistakes: number }
> = {
  chill: { timeLimitSeconds: 90, maxMistakes: 3 },
  standard: { timeLimitSeconds: 65, maxMistakes: 2 },
  intense: { timeLimitSeconds: 45, maxMistakes: 1 }
};

export const WIRE_COLOR_META: Record<DuoCipherWireColor, { label: string; shape: string }> = {
  crimson: { label: '绯红', shape: '◆' },
  amber: { label: '琥珀', shape: '●' },
  jade: { label: '翡翠', shape: '▲' },
  indigo: { label: '靛蓝', shape: '■' },
  ivory: { label: '象牙', shape: '★' }
};

const ALL_WIRE_COLORS: readonly DuoCipherWireColor[] = [
  'crimson',
  'amber',
  'jade',
  'indigo',
  'ivory'
];

const SYMBOL_CATALOG: Record<DuoCipherSymbolId, DuoCipherSymbolTile> = {
  sun: { id: 'sun', glyph: '☀', label: '太阳' },
  moon: { id: 'moon', glyph: '☽', label: '新月' },
  star: { id: 'star', glyph: '✦', label: '星芒' },
  hourglass: { id: 'hourglass', glyph: '⏳', label: '沙漏' },
  key: { id: 'key', glyph: '🔑', label: '钥匙' },
  feather: { id: 'feather', glyph: '🪶', label: '羽毛' },
  compass: { id: 'compass', glyph: '🧭', label: '罗盘' },
  flame: { id: 'flame', glyph: '🔥', label: '火苗' },
  anchor: { id: 'anchor', glyph: '⚓', label: '锚点' },
  crown: { id: 'crown', glyph: '👑', label: '皇冠' },
  note: { id: 'note', glyph: '♪', label: '音符' },
  leaf: { id: 'leaf', glyph: '🍃', label: '叶片' }
};

const SYMBOL_COLUMNS: ReadonlyArray<{
  id: string;
  label: string;
  ids: readonly DuoCipherSymbolId[];
}> = [
  {
    id: 'col-a',
    label: '图谱柱 · 甲',
    ids: ['sun', 'hourglass', 'key', 'compass', 'anchor', 'leaf']
  },
  {
    id: 'col-b',
    label: '图谱柱 · 乙',
    ids: ['moon', 'sun', 'feather', 'flame', 'crown', 'note']
  },
  {
    id: 'col-c',
    label: '图谱柱 · 丙',
    ids: ['star', 'moon', 'key', 'flame', 'anchor', 'leaf']
  },
  {
    id: 'col-d',
    label: '图谱柱 · 丁',
    ids: ['hourglass', 'star', 'feather', 'compass', 'crown', 'note']
  }
];

interface MazeTemplate {
  id: string;
  label: string;
  beacons: [DuoCipherCoord, DuoCipherCoord];
  /**
   * 墙体定义为双向障碍，仅需列出一侧即可，代码会自动镜像补齐
   */
  edges: ReadonlyArray<{ r: number; c: number; dir: 'right' | 'down' }>;
}

// 6 套 4x4 连通迷宫模板，每套都有独一无二的灯标坐标对，且 16 格完全连通
const MAZE_TEMPLATES: readonly MazeTemplate[] = [
  {
    id: 'maze-1',
    label: '图纸 · 壹',
    beacons: [
      { row: 0, col: 1 },
      { row: 2, col: 3 }
    ],
    edges: [
      { r: 0, c: 0, dir: 'right' },
      { r: 0, c: 2, dir: 'down' },
      { r: 1, c: 0, dir: 'down' },
      { r: 1, c: 1, dir: 'right' },
      { r: 1, c: 2, dir: 'down' },
      { r: 2, c: 0, dir: 'right' },
      { r: 2, c: 2, dir: 'right' },
      { r: 3, c: 1, dir: 'right' }
    ]
  },
  {
    id: 'maze-2',
    label: '图纸 · 贰',
    beacons: [
      { row: 1, col: 0 },
      { row: 3, col: 2 }
    ],
    edges: [
      { r: 0, c: 1, dir: 'right' },
      { r: 0, c: 0, dir: 'down' },
      { r: 1, c: 1, dir: 'down' },
      { r: 1, c: 2, dir: 'right' },
      { r: 2, c: 0, dir: 'right' },
      { r: 2, c: 1, dir: 'down' },
      { r: 2, c: 3, dir: 'down' },
      { r: 3, c: 0, dir: 'right' }
    ]
  },
  {
    id: 'maze-3',
    label: '图纸 · 叁',
    beacons: [
      { row: 0, col: 3 },
      { row: 2, col: 1 }
    ],
    edges: [
      { r: 0, c: 0, dir: 'down' },
      { r: 0, c: 2, dir: 'right' },
      { r: 1, c: 0, dir: 'right' },
      { r: 1, c: 1, dir: 'down' },
      { r: 1, c: 2, dir: 'down' },
      { r: 2, c: 0, dir: 'down' },
      { r: 2, c: 2, dir: 'right' },
      { r: 3, c: 2, dir: 'right' }
    ]
  },
  {
    id: 'maze-4',
    label: '图纸 · 肆',
    beacons: [
      { row: 1, col: 2 },
      { row: 3, col: 0 }
    ],
    edges: [
      { r: 0, c: 1, dir: 'down' },
      { r: 0, c: 2, dir: 'down' },
      { r: 1, c: 0, dir: 'right' },
      { r: 1, c: 2, dir: 'right' },
      { r: 2, c: 0, dir: 'down' },
      { r: 2, c: 1, dir: 'right' },
      { r: 2, c: 2, dir: 'down' },
      { r: 3, c: 1, dir: 'right' }
    ]
  },
  {
    id: 'maze-5',
    label: '图纸 · 伍',
    beacons: [
      { row: 0, col: 0 },
      { row: 3, col: 3 }
    ],
    edges: [
      { r: 0, c: 1, dir: 'right' },
      { r: 0, c: 1, dir: 'down' },
      { r: 1, c: 0, dir: 'down' },
      { r: 1, c: 2, dir: 'right' },
      { r: 1, c: 2, dir: 'down' },
      { r: 2, c: 1, dir: 'right' },
      { r: 2, c: 1, dir: 'down' },
      { r: 3, c: 0, dir: 'right' }
    ]
  },
  {
    id: 'maze-6',
    label: '图纸 · 陆',
    beacons: [
      { row: 1, col: 3 },
      { row: 2, col: 0 }
    ],
    edges: [
      { r: 0, c: 0, dir: 'right' },
      { r: 0, c: 2, dir: 'down' },
      { r: 1, c: 1, dir: 'right' },
      { r: 1, c: 1, dir: 'down' },
      { r: 1, c: 3, dir: 'down' },
      { r: 2, c: 0, dir: 'right' },
      { r: 2, c: 2, dir: 'down' },
      { r: 3, c: 1, dir: 'right' }
    ]
  }
];

function createPrng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function randInt(rng: () => number, min: number, max: number): number {
  return min + Math.floor(rng() * (max - min + 1));
}

function shuffleWithRng<T>(items: readonly T[], rng: () => number): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = arr[i];
    const swap = arr[j];
    if (tmp !== undefined && swap !== undefined) {
      arr[i] = swap;
      arr[j] = tmp;
    }
  }
  return arr;
}

export function formatCoordLabel(coord: DuoCipherCoord): string {
  const colLetter = ['A', 'B', 'C', 'D', 'E'][coord.col] ?? String(coord.col + 1);
  return `${colLetter}${coord.row + 1}`;
}

function expandMazeWalls(template: MazeTemplate): DuoCipherMazeWall[] {
  const walls: DuoCipherMazeWall[] = [];
  for (const edge of template.edges) {
    if (edge.dir === 'right') {
      walls.push({ row: edge.r, col: edge.c, dir: 'right' });
      walls.push({ row: edge.r, col: edge.c + 1, dir: 'left' });
    } else {
      walls.push({ row: edge.r, col: edge.c, dir: 'down' });
      walls.push({ row: edge.r + 1, col: edge.c, dir: 'up' });
    }
  }
  return walls;
}

function hasMazeWall(
  walls: readonly DuoCipherMazeWall[],
  row: number,
  col: number,
  dir: DuoCipherMazeDir
): boolean {
  return walls.some((w) => w.row === row && w.col === col && w.dir === dir);
}

function stepCoord(coord: DuoCipherCoord, dir: DuoCipherMazeDir): DuoCipherCoord {
  if (dir === 'up') return { row: coord.row - 1, col: coord.col };
  if (dir === 'down') return { row: coord.row + 1, col: coord.col };
  if (dir === 'left') return { row: coord.row, col: coord.col - 1 };
  return { row: coord.row, col: coord.col + 1 };
}

function bfsMazeDistance(
  gridSize: number,
  walls: readonly DuoCipherMazeWall[],
  start: DuoCipherCoord,
  goal: DuoCipherCoord
): number {
  const queue: Array<{ pos: DuoCipherCoord; dist: number }> = [{ pos: start, dist: 0 }];
  const visited = new Set<string>([`${start.row},${start.col}`]);
  const dirs: readonly DuoCipherMazeDir[] = ['up', 'down', 'left', 'right'];

  while (queue.length > 0) {
    const current = queue.shift();
    if (!current) break;
    if (current.pos.row === goal.row && current.pos.col === goal.col) {
      return current.dist;
    }
    for (const dir of dirs) {
      if (hasMazeWall(walls, current.pos.row, current.pos.col, dir)) continue;
      const next = stepCoord(current.pos, dir);
      if (next.row < 0 || next.row >= gridSize || next.col < 0 || next.col >= gridSize) {
        continue;
      }
      const key = `${next.row},${next.col}`;
      if (!visited.has(key)) {
        visited.add(key);
        queue.push({ pos: next, dist: current.dist + 1 });
      }
    }
  }
  return -1;
}

function generateColorWiresPuzzle(
  rng: () => number,
  difficulty: DuoCipherDifficulty
): DuoCipherInternalPuzzle {
  const wireCount = difficulty === 'intense' ? 5 : 4;
  const targetLength = difficulty === 'intense' ? 4 : 3;
  const sealPool: readonly ('crimson' | 'amber' | 'jade')[] = ['crimson', 'amber', 'jade'];
  const sealColor = sealPool[randInt(rng, 0, sealPool.length - 1)] ?? 'amber';
  const serialLastDigit = randInt(rng, 0, 9);

  // 生成至少包含 3 种不同颜色的导线组合
  const shuffledColors = shuffleWithRng(ALL_WIRE_COLORS, rng);
  const pickedColors: DuoCipherWireColor[] = [];
  for (let i = 0; i < wireCount; i += 1) {
    if (i < 3) {
      pickedColors.push(shuffledColors[i] ?? 'crimson');
    } else {
      pickedColors.push(ALL_WIRE_COLORS[randInt(rng, 0, ALL_WIRE_COLORS.length - 1)] ?? 'amber');
    }
  }
  const finalColors = shuffleWithRng(pickedColors, rng);
  const wires: DuoCipherColorWireItem[] = finalColors.map((color, index) => ({
    index,
    color
  }));

  // 确定性构建 4 条条件规则并由同一逻辑求值，保证 100% 零歧义
  const rule1Color: DuoCipherWireColor =
    shuffledColors[0] === 'crimson' ? 'jade' : (shuffledColors[0] ?? 'jade');
  const rule2Seal: 'crimson' | 'amber' | 'jade' =
    sealPool[randInt(rng, 0, sealPool.length - 1)] ?? 'amber';
  const rule2AbsentColor: DuoCipherWireColor = rule1Color === 'jade' ? 'crimson' : 'indigo';
  const colorPriority = shuffleWithRng(ALL_WIRE_COLORS, rng);

  const uniquePush = (arr: number[], idx: number) => {
    if (idx >= 0 && idx < wireCount && !arr.includes(idx)) {
      arr.push(idx);
    }
  };

  const padRemaining = (arr: number[], fromRight: boolean): number[] => {
    const order = fromRight
      ? Array.from({ length: wireCount }, (_, i) => wireCount - 1 - i)
      : Array.from({ length: wireCount }, (_, i) => i);
    for (const idx of order) {
      if (arr.length >= targetLength) break;
      uniquePush(arr, idx);
    }
    return arr.slice(0, targetLength);
  };

  let solution: number[];
  let matchedRuleIndex: number;

  const firstRule1ColorIdx = wires.findIndex((w) => w.color === rule1Color);
  const hasRule2Absent = wires.some((w) => w.color === rule2AbsentColor);
  const lastWire = wires[wireCount - 1];

  if (serialLastDigit % 2 === 0 && firstRule1ColorIdx >= 0) {
    matchedRuleIndex = 1;
    const seq: number[] = [];
    uniquePush(seq, firstRule1ColorIdx);
    uniquePush(seq, 0);
    uniquePush(seq, wireCount - 1);
    solution = padRemaining(seq, false);
  } else if (sealColor === rule2Seal && !hasRule2Absent) {
    matchedRuleIndex = 2;
    solution = padRemaining([], true);
  } else if (lastWire && (lastWire.color === 'indigo' || lastWire.color === 'ivory')) {
    matchedRuleIndex = 3;
    const seq: number[] = [];
    uniquePush(seq, 1);
    uniquePush(seq, wireCount - 1);
    uniquePush(seq, 0);
    solution = padRemaining(seq, false);
  } else {
    matchedRuleIndex = 4;
    const seq: number[] = [];
    for (const c of colorPriority) {
      for (const w of wires) {
        if (w.color === c && seq.length < targetLength) {
          uniquePush(seq, w.index);
        }
      }
    }
    solution = padRemaining(seq, false);
  }

  const rule1ColorName = WIRE_COLOR_META[rule1Color].label;
  const rule2SealName = WIRE_COLOR_META[rule2Seal].label;
  const rule2AbsentName = WIRE_COLOR_META[rule2AbsentColor].label;
  const priorityText = colorPriority.map((c) => WIRE_COLOR_META[c].label).join(' → ');

  const manual: DuoCipherColorWiresManual = {
    kind: 'color-wires',
    title: '秘色导线 · 拆解图纸',
    intro: `从上到下核对第一条成立的条件，指挥操作者依次按下 ${targetLength} 枚木质按扣（若指定位置已按过则顺延补齐）`,
    rules: [
      {
        step: 1,
        condition: `铭牌尾数为偶数，且面板存在「${rule1ColorName}」`,
        action: `依次按：第 1 枚「${rule1ColorName}」→ 最上方 → 最下方${targetLength === 4 ? ' → 剩余最上' : ''}`
      },
      {
        step: 2,
        condition: `木纹印章为「${rule2SealName}」，且面板没有「${rule2AbsentName}」`,
        action: `从下往上依次按下前 ${targetLength} 枚导线`
      },
      {
        step: 3,
        condition: '面板最下方导线为「靛蓝」或「象牙」',
        action: `依次按：自上而下第 2 枚 → 最下方 → 最上方${targetLength === 4 ? ' → 剩余最上' : ''}`
      },
      {
        step: 4,
        condition: '以上三条均不满足（兜底规则）',
        action: `按色谱顺序「${priorityText}」依次按下面板上前 ${targetLength} 枚（同色先上后下）`
      }
    ]
  };

  const panel: DuoCipherColorWiresPanel = {
    kind: 'color-wires',
    serialLastDigit,
    sealColor,
    wires,
    targetLength,
    pressedIndices: []
  };

  const solLabels = solution
    .map((idx) => {
      const w = wires[idx];
      return w ? `#${idx + 1}(${WIRE_COLOR_META[w.color].label})` : `#${idx + 1}`;
    })
    .join(' → ');

  return {
    mechanism: 'color-wires',
    mechanismName: '秘色导线',
    panel,
    manual,
    solutionSummary: `命中规则 ${matchedRuleIndex}，正确顺序：${solLabels}`,
    wireSolution: solution
  };
}

function generateSymbolKeypadPuzzle(
  rng: () => number,
  difficulty: DuoCipherDifficulty,
  playMode: DuoCipherPlayMode
): DuoCipherInternalPuzzle {
  const tileCount = difficulty === 'intense' ? 5 : 4;
  const reverseOrder = difficulty === 'intense' && rng() > 0.45;
  const targetColIndex = randInt(rng, 0, SYMBOL_COLUMNS.length - 1);
  const targetCol = SYMBOL_COLUMNS[targetColIndex] ?? SYMBOL_COLUMNS[0]!;

  // 抽取一组仅被目标柱完整包含的符文组合
  let chosenIds: DuoCipherSymbolId[] = [];
  for (let attempt = 0; attempt < 25; attempt += 1) {
    const candidate = shuffleWithRng(targetCol.ids, rng).slice(0, tileCount);
    const otherContainsAll = SYMBOL_COLUMNS.some((col, idx) => {
      if (idx === targetColIndex) return false;
      return candidate.every((id) => col.ids.includes(id));
    });
    if (!otherContainsAll) {
      chosenIds = candidate;
      break;
    }
  }
  if (chosenIds.length === 0) {
    chosenIds = targetCol.ids.slice(0, tileCount);
  }

  // 按目标柱中的顺序排序，得到唯一正确顺序
  const orderedIds = targetCol.ids.filter((id) => chosenIds.includes(id));
  const solutionIds = reverseOrder ? [...orderedIds].reverse() : orderedIds;

  const panelTiles = shuffleWithRng(chosenIds, rng).map((id) => SYMBOL_CATALOG[id]);

  // 联机模式展示 3 列（含目标柱），单机记忆模式仅展示目标柱降低记忆负担
  const otherCols = SYMBOL_COLUMNS.filter((_, idx) => idx !== targetColIndex);
  const selectedCols =
    playMode === 'solo-relay'
      ? [targetCol]
      : shuffleWithRng([targetCol, ...shuffleWithRng(otherCols, rng).slice(0, 2)], rng);

  const manual: DuoCipherSymbolKeypadManual = {
    kind: 'symbol-keypad',
    title: '古木符文盘 · 图谱对照',
    intro:
      playMode === 'solo-relay'
        ? `记住下方图谱柱中与面板对应的符文，按${reverseOrder ? '从下到上' : '从上到下'}的顺序依次点亮`
        : `先让操作者报出面板上的 ${tileCount} 个符文，找出唯一同时包含全部符文的图谱柱，按${reverseOrder ? '从下到上' : '从上到下'}顺序指挥按下`,
    reverseOrder,
    columns: selectedCols.map((col) => ({
      id: col.id,
      label: col.label,
      symbols: col.ids.map((id) => SYMBOL_CATALOG[id])
    }))
  };

  const panel: DuoCipherSymbolKeypadPanel = {
    kind: 'symbol-keypad',
    tiles: panelTiles,
    pressedIds: [],
    orderHintBadge: reverseOrder ? '铭文印记：逆行（底→顶）' : '铭文印记：顺行（顶→底）'
  };

  const solutionSummary = `匹配${targetCol.label}（${reverseOrder ? '从下到上' : '从上到下'}）：${solutionIds
    .map((id) => SYMBOL_CATALOG[id].label)
    .join(' → ')}`;

  return {
    mechanism: 'symbol-keypad',
    mechanismName: '古木符文盘',
    panel,
    manual,
    solutionSummary,
    symbolSolution: solutionIds
  };
}

function generateCoordMazePuzzle(
  rng: () => number,
  playMode: DuoCipherPlayMode
): DuoCipherInternalPuzzle {
  const gridSize = 4;
  const targetIdx = randInt(rng, 0, MAZE_TEMPLATES.length - 1);
  const template = MAZE_TEMPLATES[targetIdx] ?? MAZE_TEMPLATES[0]!;
  const walls = expandMazeWalls(template);

  // 选择起点和终点，确保最短步数在 4~7 步之间
  let startPos: DuoCipherCoord = { row: 0, col: 0 };
  let goalPos: DuoCipherCoord = { row: 3, col: 3 };
  let bestDist = 0;

  for (let attempt = 0; attempt < 40; attempt += 1) {
    const s: DuoCipherCoord = { row: randInt(rng, 0, 3), col: randInt(rng, 0, 3) };
    const g: DuoCipherCoord = { row: randInt(rng, 0, 3), col: randInt(rng, 0, 3) };
    if (s.row === g.row && s.col === g.col) continue;
    const dist = bfsMazeDistance(gridSize, walls, s, g);
    if (dist >= 4 && dist <= 7) {
      startPos = s;
      goalPos = g;
      bestDist = dist;
      break;
    }
    if (dist > bestDist) {
      startPos = s;
      goalPos = g;
      bestDist = dist;
    }
  }

  const otherTemplates = MAZE_TEMPLATES.filter((_, idx) => idx !== targetIdx);
  const shownTemplates =
    playMode === 'solo-relay'
      ? [template]
      : shuffleWithRng([template, ...shuffleWithRng(otherTemplates, rng).slice(0, 2)], rng);

  const manual: DuoCipherCoordMazeManual = {
    kind: 'coord-maze',
    title: '机关木匣 · 迷宫图纸',
    intro:
      playMode === 'solo-relay'
        ? '记住下方木墙分布与路线，交机后指挥操作者从起点走到金色锁孔（撞墙会扣除容错）'
        : '先让操作者报出 2 个绿色圆环灯标坐标（如 B1 / D3）锁定唯一图纸，再口头指挥上下左右避墙抵达金色锁孔',
    mazes: shownTemplates.map((tpl) => ({
      id: tpl.id,
      label: tpl.label,
      gridSize,
      beacons: tpl.beacons,
      walls: expandMazeWalls(tpl),
      ...(playMode === 'solo-relay' ? { startPos, goalPos } : {})
    }))
  };

  const panel: DuoCipherCoordMazePanel = {
    kind: 'coord-maze',
    gridSize,
    playerPos: startPos,
    goalPos,
    beacons: template.beacons,
    hitWalls: [],
    stepsTaken: 0
  };

  const b1 = formatCoordLabel(template.beacons[0]);
  const b2 = formatCoordLabel(template.beacons[1]);
  const solutionSummary = `命中${template.label}（灯标 ${b1} / ${b2}），从 ${formatCoordLabel(startPos)} 至 ${formatCoordLabel(goalPos)}（最短 ${bestDist} 步）`;

  return {
    mechanism: 'coord-maze',
    mechanismName: '机关木匣迷宫',
    panel,
    manual,
    solutionSummary,
    mazeWalls: walls
  };
}

function generateRhythmSwitchesPuzzle(rng: () => number): DuoCipherInternalPuzzle {
  const letters: readonly ('A' | 'B' | 'C')[] = ['A', 'B', 'C'];
  const ledColors: readonly ('crimson' | 'amber' | 'jade' | 'indigo')[] = [
    'crimson',
    'amber',
    'jade',
    'indigo'
  ];
  const labels = ['I', 'II', 'III', 'IV'] as const;

  const freqLetter = letters[randInt(rng, 0, letters.length - 1)] ?? 'A';
  const freqDigit = randInt(rng, 1, 9);
  const switch4SameAs1 = rng() > 0.5;

  const leds = labels.map(() => ledColors[randInt(rng, 0, ledColors.length - 1)] ?? 'amber');

  const sol0 = leds[0] === 'crimson' || leds[0] === 'amber';
  const sol1 = freqDigit % 2 === 1;
  const sol2 = leds[2] === 'jade' || freqLetter === 'A';
  const sol3 = switch4SameAs1 ? sol0 : !sol0;
  const solution = [sol0, sol1, sol2, sol3];

  // 生成初始拨片状态，确保不会开局就全部吻合
  const initialStates = solution.map((target) => (rng() > 0.5 ? target : !target));
  if (initialStates.every((v, idx) => v === solution[idx])) {
    const flipIdx = randInt(rng, 0, 3);
    initialStates[flipIdx] = !initialStates[flipIdx];
  }

  const timingKinds: readonly DuoCipherTimingRuleKind[] = ['even', 'odd', 'lucky-digits'];
  const timingRuleKind = timingKinds[randInt(rng, 0, timingKinds.length - 1)] ?? 'even';

  const timingRuleText =
    timingRuleKind === 'even'
      ? '四个拨片全部就位后，在倒计时剩余秒数为【偶数】时按下「校准落闸」'
      : timingRuleKind === 'odd'
        ? '四个拨片全部就位后，在倒计时剩余秒数为【奇数】时按下「校准落闸」'
        : '四个拨片全部就位后，在倒计时个位为【0 / 2 / 5 / 7 / 9】时按下「校准落闸」';

  const manual: DuoCipherRhythmSwitchesManual = {
    kind: 'rhythm-switches',
    title: '拨片密码闸 · 校准手册',
    intro:
      '根据操作者面板上的频率码与各拨片指示灯颜色，确定每个拨片应拨至「上」还是「下」，并按时机落闸',
    switchRules: [
      {
        label: '拨片 I',
        ruleText: '指示灯为「绯红」或「琥珀」→ 拨至【上】；否则拨至【下】'
      },
      {
        label: '拨片 II',
        ruleText: '顶部频率码数字为奇数 → 拨至【上】；偶数 → 拨至【下】'
      },
      {
        label: '拨片 III',
        ruleText: '指示灯为「翡翠」或频率码字母为 A → 拨至【上】；否则拨至【下】'
      },
      {
        label: '拨片 IV',
        ruleText: switch4SameAs1
          ? '与「拨片 I」的目标方向保持【相同】'
          : '与「拨片 I」的目标方向保持【相反】'
      }
    ],
    timingRuleText
  };

  const panel: DuoCipherRhythmSwitchesPanel = {
    kind: 'rhythm-switches',
    freqLetter,
    freqDigit,
    switches: labels.map((label, index) => ({
      index,
      label,
      ledColor: leds[index] ?? 'amber',
      isUp: initialStates[index] ?? false
    }))
  };

  const solStr = solution.map((up, i) => `${labels[i]}:${up ? '上' : '下'}`).join(' · ');
  const timingShort =
    timingRuleKind === 'even'
      ? '偶数秒落闸'
      : timingRuleKind === 'odd'
        ? '奇数秒落闸'
        : '个位 0/2/5/7/9 落闸';

  return {
    mechanism: 'rhythm-switches',
    mechanismName: '拨片密码闸',
    panel,
    manual,
    solutionSummary: `拨片目标 ${solStr}，${timingShort}`,
    switchSolution: solution,
    timingRuleKind
  };
}

function pickMechanismForStage(
  stageNumber: number,
  seedBase: number,
  attemptIndex: number
): DuoCipherMechanismType {
  const pool: readonly DuoCipherMechanismType[] = [
    'color-wires',
    'symbol-keypad',
    'coord-maze',
    'rhythm-switches'
  ];
  const rng = createPrng(seedBase + 7919);
  const shuffled = shuffleWithRng(pool, rng);
  const idx = (stageNumber - 1 + attemptIndex) % shuffled.length;
  return shuffled[idx] ?? 'color-wires';
}

function buildPuzzleForStage(
  stageNumber: number,
  seedBase: number,
  attemptIndex: number,
  difficulty: DuoCipherDifficulty,
  playMode: DuoCipherPlayMode
): DuoCipherInternalPuzzle {
  const mechanism = pickMechanismForStage(stageNumber, seedBase, attemptIndex);
  const rng = createPrng(seedBase + stageNumber * 1009 + attemptIndex * 313);
  switch (mechanism) {
    case 'color-wires':
      return generateColorWiresPuzzle(rng, difficulty);
    case 'symbol-keypad':
      return generateSymbolKeypadPuzzle(rng, difficulty, playMode);
    case 'coord-maze':
      return generateCoordMazePuzzle(rng, playMode);
    case 'rhythm-switches':
      return generateRhythmSwitchesPuzzle(rng);
  }
}

function checkTimingWindow(remainingSeconds: number, kind: DuoCipherTimingRuleKind): boolean {
  const sec = Math.max(0, Math.ceil(remainingSeconds));
  if (kind === 'even') return sec % 2 === 0;
  if (kind === 'odd') return sec % 2 === 1;
  const unit = sec % 10;
  return unit === 0 || unit === 2 || unit === 5 || unit === 7 || unit === 9;
}

function computeRating(state: {
  clearedCount: number;
  totalStages: number;
  flawlessCount: number;
}): { grade: string; title: string; comment: string } {
  const ratio = state.totalStages > 0 ? state.clearedCount / state.totalStages : 0;
  if (state.clearedCount === state.totalStages && state.flawlessCount === state.totalStages) {
    return {
      grade: 'S+',
      title: '灵魂拆弹官',
      comment: '零失误全通关，你们的语音指令几乎像心电感应一样精准'
    };
  }
  if (state.clearedCount === state.totalStages) {
    return {
      grade: 'S',
      title: '黄金搭档',
      comment: '默契扛住倒计时压力，所有木质机关都被你们稳稳解开'
    };
  }
  if (ratio >= 0.7) {
    return {
      grade: 'A',
      title: '默契特工',
      comment: '配合节奏很稳，只差一点点就能达成全员满分拆弹'
    };
  }
  if (ratio >= 0.4) {
    return {
      grade: 'B',
      title: '惊险生还',
      comment: '手忙脚乱里藏着满满笑点，再来一局默契肯定翻倍'
    };
  }
  return {
    grade: 'C',
    title: '欢喜冤家',
    comment: '机关虽然炸了，但刚才的互喊和笑声已经值回票价'
  };
}

function resolvePlayerName(
  players: ReadonlyArray<{ id: string; name: string }>,
  id: string | null,
  fallback: string
): string {
  if (!id) return fallback;
  return players.find((p) => p.id === id)?.name ?? fallback;
}

function lowerDifficultyOf(diff: DuoCipherDifficulty): DuoCipherDifficulty {
  if (diff === 'intense') return 'standard';
  return 'chill';
}

function applyMistake(
  state: DuoCipherServerState,
  now: number,
  reason: string,
  updatedPanel: DuoCipherOperatorPanel
): GameReduceResult<DuoCipherServerState> {
  const nextMistakes = state.mistakes + 1;
  const puzzleWithPanel: DuoCipherInternalPuzzle = {
    ...state.puzzle,
    panel: updatedPanel
  };

  if (nextMistakes >= state.maxMistakes) {
    const remainingSec = state.stageEndsAt
      ? Math.max(0, Math.ceil((state.stageEndsAt - now) / 1000))
      : 0;
    const elapsedSeconds = Math.max(1, state.timeLimitSeconds - remainingSec);
    const record: DuoCipherStageRecord = {
      stageNumber: state.currentStageNumber,
      mechanism: state.puzzle.mechanism,
      mechanismName: state.puzzle.mechanismName,
      operatorId: state.operatorId,
      operatorName: resolvePlayerName(state.players, state.operatorId, '操作者'),
      guideId: state.guideId,
      guideName:
        state.playMode === 'solo-relay'
          ? '提示者（同机）'
          : resolvePlayerName(state.players, state.guideId, '提示者'),
      cleared: false,
      mistakes: nextMistakes,
      elapsedSeconds,
      scoreEarned: 0,
      failReason: `容错耗尽：${reason}`
    };

    return {
      state: {
        ...state,
        puzzle: puzzleWithPanel,
        stage: 'stage-failed',
        mistakes: nextMistakes,
        streak: 0,
        stageEndsAt: null,
        memorizeEndsAt: null,
        remainingMsAtPause: null,
        failReason: `容错耗尽（${nextMistakes}/${state.maxMistakes}）：${reason}`,
        lastFeedback: { level: 'error', message: `机关引爆！${reason}`, at: now },
        history: [
          ...state.history.filter((h) => h.stageNumber !== state.currentStageNumber),
          record
        ]
      },
      toast: { level: 'error', message: `第 ${state.currentStageNumber} 关机关引爆！` }
    };
  }

  return {
    state: {
      ...state,
      puzzle: puzzleWithPanel,
      mistakes: nextMistakes,
      lastFeedback: {
        level: 'warn',
        message: `${reason}（剩余容错 ${state.maxMistakes - nextMistakes} 次）`,
        at: now
      }
    },
    toast: { level: 'warn', message: reason }
  };
}

function completeCurrentStage(
  state: DuoCipherServerState,
  now: number,
  updatedPanel: DuoCipherOperatorPanel
): GameReduceResult<DuoCipherServerState> {
  const remainingSec = state.stageEndsAt
    ? Math.max(0, Math.ceil((state.stageEndsAt - now) / 1000))
    : 0;
  const elapsedSeconds = Math.max(1, state.timeLimitSeconds - remainingSec);
  const nextStreak = state.streak + 1;
  const nextBestStreak = Math.max(state.bestStreak, nextStreak);
  const flawless = state.mistakes === 0;
  const scoreEarned =
    100 +
    (flawless ? 30 : 0) +
    (nextStreak > 1 ? (nextStreak - 1) * 15 : 0) +
    Math.min(40, remainingSec);

  const record: DuoCipherStageRecord = {
    stageNumber: state.currentStageNumber,
    mechanism: state.puzzle.mechanism,
    mechanismName: state.puzzle.mechanismName,
    operatorId: state.operatorId,
    operatorName: resolvePlayerName(state.players, state.operatorId, '操作者'),
    guideId: state.guideId,
    guideName:
      state.playMode === 'solo-relay'
        ? '提示者（同机）'
        : resolvePlayerName(state.players, state.guideId, '提示者'),
    cleared: true,
    mistakes: state.mistakes,
    elapsedSeconds,
    scoreEarned
  };

  return {
    state: {
      ...state,
      puzzle: {
        ...state.puzzle,
        panel: updatedPanel
      },
      stage: 'stage-cleared',
      stageEndsAt: null,
      memorizeEndsAt: null,
      remainingMsAtPause: null,
      failReason: null,
      score: state.score + scoreEarned,
      streak: nextStreak,
      bestStreak: nextBestStreak,
      clearedCount: state.clearedCount + 1,
      flawlessCount: state.flawlessCount + (flawless ? 1 : 0),
      lastFeedback: {
        level: 'success',
        message: flawless ? `无伤拆弹！+${scoreEarned} 分` : `机关解除！+${scoreEarned} 分`,
        at: now
      },
      history: [...state.history.filter((h) => h.stageNumber !== state.currentStageNumber), record]
    },
    toast: {
      level: 'success',
      message: `第 ${state.currentStageNumber} 关拆弹成功！+${scoreEarned} 分`
    }
  };
}

function ensureParticipant(state: DuoCipherServerState, context: GameActionContext): string | null {
  if (!state.players.some((p) => p.id === context.playerId)) {
    return '当前身份不是本局参与者，无法执行此操作';
  }
  return null;
}

function ensureOperatorPermission(
  state: DuoCipherServerState,
  context: GameActionContext
): string | null {
  const participantErr = ensureParticipant(state, context);
  if (participantErr) return participantErr;
  if (state.stage !== 'defusing') {
    return '当前不在拆弹阶段';
  }
  if (state.playMode === 'online-duo' && context.playerId !== state.operatorId) {
    return '只有本关操作者可以操作机关面板';
  }
  return null;
}

export const duoCipherModule: GameModule<
  DuoCipherConfig,
  DuoCipherServerState,
  DuoCipherClientState,
  DuoCipherAction
> = {
  meta: {
    id: 'duo-cipher',
    name: '双人密码锁',
    category: 'reasoning',
    tagline: '一人看图纸、一人拆机关，语音倒计时默契拆弹',
    description:
      '信息不对称双人语音协作解谜：操作者面对秘色导线、古木符文盘、机关木匣迷宫与拨片密码闸，提示者手握对应图纸口头指挥。支持双端联机背靠背与单机记忆接力模式',
    minPlayers: 1,
    maxPlayers: 2,
    estimatedMinutes: '5-10 分钟',
    tags: ['双人协作', '语音拆弹', '记忆接力'],
    aiPowered: false,
    status: 'ready'
  },
  configSchema: duoCipherConfigSchema,
  defaultConfig: duoCipherDefaultConfig,
  configFields: duoCipherConfigFields,

  createInitialState({ players, config, now, seed }) {
    const parsed = duoCipherConfigSchema.parse(config);
    const playMode: DuoCipherPlayMode = players.length >= 2 ? 'online-duo' : 'solo-relay';
    const seedBase =
      typeof seed === 'number' && Number.isFinite(seed)
        ? Math.floor(seed)
        : typeof seed === 'object' &&
            seed !== null &&
            typeof (seed as { seedBase?: unknown }).seedBase === 'number'
          ? Math.floor((seed as { seedBase: number }).seedBase)
          : Math.floor(now % 1_000_000_007);

    const normalizedPlayers = players.slice(0, 2).map((p) => ({
      id: p.id,
      name: p.name,
      avatar: p.avatar
    }));
    const operatorId = normalizedPlayers[0]?.id ?? '';
    const guideId = playMode === 'online-duo' ? (normalizedPlayers[1]?.id ?? null) : null;
    const diffParams = DIFFICULTY_PARAMS[parsed.difficulty];

    const puzzle = buildPuzzleForStage(1, seedBase, 0, parsed.difficulty, playMode);

    return {
      config: parsed,
      effectiveDifficulty: parsed.difficulty,
      playMode,
      players: normalizedPlayers,
      stage: 'briefing',
      currentStageNumber: 1,
      totalStages: parsed.totalStages,
      attemptIndex: 0,
      seedBase,
      operatorId,
      guideId,
      puzzle,
      timeLimitSeconds: diffParams.timeLimitSeconds,
      remainingMsAtPause: null,
      stageStartedAt: null,
      stageEndsAt: null,
      memorizeEndsAt: null,
      maxMistakes: diffParams.maxMistakes,
      mistakes: 0,
      peekUsed: false,
      lastFeedback: null,
      failReason: null,
      score: 0,
      streak: 0,
      bestStreak: 0,
      clearedCount: 0,
      flawlessCount: 0,
      history: []
    };
  },

  reduce(state, action, context): GameReduceResult<DuoCipherServerState> {
    const { now } = context;

    switch (action.type) {
      case 'swap-roles': {
        const err = ensureParticipant(state, context);
        if (err) return { state, toast: { level: 'warn', message: err } };
        if (state.stage !== 'briefing') {
          return { state, toast: { level: 'warn', message: '仅可在关前准备阶段互换角色' } };
        }
        if (state.playMode !== 'online-duo' || !state.guideId) {
          return { state };
        }
        return {
          state: {
            ...state,
            operatorId: state.guideId,
            guideId: state.operatorId
          },
          toast: { level: 'info', message: '已互换操作者与提示者角色' }
        };
      }

      case 'start-stage': {
        const err = ensureParticipant(state, context);
        if (err) return { state, toast: { level: 'warn', message: err } };
        if (state.stage !== 'briefing') {
          return { state, toast: { level: 'warn', message: '当前阶段无法启动关卡' } };
        }
        if (state.playMode === 'solo-relay') {
          const memorizeMs = state.config.memorizeSeconds * 1000;
          return {
            state: {
              ...state,
              stage: 'memorize',
              memorizeEndsAt: now + memorizeMs,
              stageEndsAt: null,
              remainingMsAtPause: state.timeLimitSeconds * 1000,
              lastFeedback: {
                level: 'info',
                message: `提示者请抓紧 ${state.config.memorizeSeconds} 秒记住图纸`,
                at: now
              }
            }
          };
        }

        return {
          state: {
            ...state,
            stage: 'defusing',
            stageStartedAt: now,
            stageEndsAt: now + state.timeLimitSeconds * 1000,
            memorizeEndsAt: null,
            remainingMsAtPause: null,
            lastFeedback: {
              level: 'info',
              message: `第 ${state.currentStageNumber} 关开始！请通过语音协作拆弹`,
              at: now
            }
          }
        };
      }

      case 'finish-memorize': {
        const err = ensureParticipant(state, context);
        if (err) return { state, toast: { level: 'warn', message: err } };
        if (state.playMode !== 'solo-relay' || state.stage !== 'memorize') {
          return { state, toast: { level: 'warn', message: '当前不在单机记忆图纸阶段' } };
        }
        return {
          state: {
            ...state,
            stage: 'handoff',
            memorizeEndsAt: null,
            lastFeedback: {
              level: 'info',
              message: '图纸已隐藏，请将手机递给操作者',
              at: now
            }
          }
        };
      }

      case 'confirm-handoff': {
        const err = ensureParticipant(state, context);
        if (err) return { state, toast: { level: 'warn', message: err } };
        if (state.playMode !== 'solo-relay' || state.stage !== 'handoff') {
          return { state, toast: { level: 'warn', message: '当前不在移交手机阶段' } };
        }
        const remainingMs = Math.max(
          1000,
          state.remainingMsAtPause ?? state.timeLimitSeconds * 1000
        );
        return {
          state: {
            ...state,
            stage: 'defusing',
            stageStartedAt: state.stageStartedAt ?? now,
            stageEndsAt: now + remainingMs,
            remainingMsAtPause: null,
            lastFeedback: {
              level: 'info',
              message: '操作者已接机，拆弹倒计时启动！',
              at: now
            }
          }
        };
      }

      case 'peek-manual': {
        const err = ensureParticipant(state, context);
        if (err) return { state, toast: { level: 'warn', message: err } };
        if (state.playMode !== 'solo-relay' || state.stage !== 'defusing') {
          return { state, toast: { level: 'warn', message: '仅单机拆弹中支持紧急回看图纸' } };
        }
        if (state.peekUsed) {
          return { state, toast: { level: 'warn', message: '本关紧急回看次数已用完' } };
        }
        const remainingMs = state.stageEndsAt ? Math.max(0, state.stageEndsAt - now) : 0;
        if (remainingMs <= 10_000) {
          return {
            state,
            toast: { level: 'warn', message: '剩余时间不足 10 秒，无法使用紧急回看' }
          };
        }
        const penalizedMs = Math.max(1000, remainingMs - 10_000);
        return {
          state: {
            ...state,
            stage: 'memorize',
            peekUsed: true,
            stageEndsAt: null,
            remainingMsAtPause: penalizedMs,
            memorizeEndsAt: now + 4000,
            lastFeedback: {
              level: 'warn',
              message: '已消耗 10 秒换取 4 秒紧急回看图纸',
              at: now
            }
          },
          toast: { level: 'warn', message: '紧急回看图纸（-10 秒）' }
        };
      }

      case 'press-wire': {
        const err = ensureOperatorPermission(state, context);
        if (err) return { state, toast: { level: 'warn', message: err } };
        if (state.puzzle.panel.kind !== 'color-wires' || !state.puzzle.wireSolution) {
          return { state, toast: { level: 'warn', message: '当前关卡不是秘色导线机关' } };
        }
        const wireIndex = action.payload?.wireIndex;
        if (
          typeof wireIndex !== 'number' ||
          !Number.isInteger(wireIndex) ||
          wireIndex < 0 ||
          wireIndex >= state.puzzle.panel.wires.length
        ) {
          return { state, toast: { level: 'warn', message: '无效的导线位置' } };
        }
        const panel = state.puzzle.panel;
        if (panel.pressedIndices.includes(wireIndex)) {
          return { state };
        }
        const expectedIndex = state.puzzle.wireSolution[panel.pressedIndices.length];
        if (wireIndex === expectedIndex) {
          const nextPressed = [...panel.pressedIndices, wireIndex];
          const updatedPanel: DuoCipherColorWiresPanel = {
            ...panel,
            pressedIndices: nextPressed
          };
          if (nextPressed.length >= state.puzzle.wireSolution.length) {
            return completeCurrentStage(state, now, updatedPanel);
          }
          return {
            state: {
              ...state,
              puzzle: { ...state.puzzle, panel: updatedPanel },
              lastFeedback: {
                level: 'success',
                message: `第 ${nextPressed.length}/${state.puzzle.wireSolution.length} 枚导线锁定正确`,
                at: now
              }
            }
          };
        }

        return applyMistake(state, now, '按错了导线顺序，序列已重置', {
          ...panel,
          pressedIndices: []
        });
      }

      case 'press-symbol': {
        const err = ensureOperatorPermission(state, context);
        if (err) return { state, toast: { level: 'warn', message: err } };
        if (state.puzzle.panel.kind !== 'symbol-keypad' || !state.puzzle.symbolSolution) {
          return { state, toast: { level: 'warn', message: '当前关卡不是古木符文盘机关' } };
        }
        const symbolId = action.payload?.symbolId;
        const panel = state.puzzle.panel;
        if (!symbolId || !panel.tiles.some((t) => t.id === symbolId)) {
          return { state, toast: { level: 'warn', message: '无效的符文方砖' } };
        }
        if (panel.pressedIds.includes(symbolId)) {
          return { state };
        }
        const expectedId = state.puzzle.symbolSolution[panel.pressedIds.length];
        if (symbolId === expectedId) {
          const nextPressed = [...panel.pressedIds, symbolId];
          const updatedPanel: DuoCipherSymbolKeypadPanel = {
            ...panel,
            pressedIds: nextPressed
          };
          if (nextPressed.length >= state.puzzle.symbolSolution.length) {
            return completeCurrentStage(state, now, updatedPanel);
          }
          return {
            state: {
              ...state,
              puzzle: { ...state.puzzle, panel: updatedPanel },
              lastFeedback: {
                level: 'success',
                message: `符文「${SYMBOL_CATALOG[symbolId].label}」点亮（${nextPressed.length}/${state.puzzle.symbolSolution.length}）`,
                at: now
              }
            }
          };
        }

        return applyMistake(state, now, '符文顺序有误，方砖已熄灭重置', {
          ...panel,
          pressedIds: []
        });
      }

      case 'move-maze': {
        const err = ensureOperatorPermission(state, context);
        if (err) return { state, toast: { level: 'warn', message: err } };
        if (state.puzzle.panel.kind !== 'coord-maze' || !state.puzzle.mazeWalls) {
          return { state, toast: { level: 'warn', message: '当前关卡不是机关木匣迷宫' } };
        }
        const dir = action.payload?.dir;
        if (dir !== 'up' && dir !== 'down' && dir !== 'left' && dir !== 'right') {
          return { state, toast: { level: 'warn', message: '无效的移动方向' } };
        }
        const panel = state.puzzle.panel;
        const nextPos = stepCoord(panel.playerPos, dir);
        const outOfBounds =
          nextPos.row < 0 ||
          nextPos.row >= panel.gridSize ||
          nextPos.col < 0 ||
          nextPos.col >= panel.gridSize;

        if (outOfBounds) {
          return applyMistake(state, now, '撞到了木匣外框边界', panel);
        }
        if (hasMazeWall(state.puzzle.mazeWalls, panel.playerPos.row, panel.playerPos.col, dir)) {
          const alreadyKnown = hasMazeWall(
            panel.hitWalls,
            panel.playerPos.row,
            panel.playerPos.col,
            dir
          );
          const nextHitWalls = alreadyKnown
            ? panel.hitWalls
            : [...panel.hitWalls, { row: panel.playerPos.row, col: panel.playerPos.col, dir }];
          return applyMistake(state, now, '撞到了暗墙！该处墙体已在面板标红', {
            ...panel,
            hitWalls: nextHitWalls
          });
        }

        const updatedPanel: DuoCipherCoordMazePanel = {
          ...panel,
          playerPos: nextPos,
          stepsTaken: panel.stepsTaken + 1
        };

        if (nextPos.row === panel.goalPos.row && nextPos.col === panel.goalPos.col) {
          return completeCurrentStage(state, now, updatedPanel);
        }

        return {
          state: {
            ...state,
            puzzle: { ...state.puzzle, panel: updatedPanel },
            lastFeedback: {
              level: 'info',
              message: `已移动至 ${formatCoordLabel(nextPos)}`,
              at: now
            }
          }
        };
      }

      case 'toggle-switch': {
        const err = ensureOperatorPermission(state, context);
        if (err) return { state, toast: { level: 'warn', message: err } };
        if (state.puzzle.panel.kind !== 'rhythm-switches') {
          return { state, toast: { level: 'warn', message: '当前关卡不是拨片密码闸' } };
        }
        const switchIndex = action.payload?.switchIndex;
        if (
          typeof switchIndex !== 'number' ||
          !Number.isInteger(switchIndex) ||
          switchIndex < 0 ||
          switchIndex >= state.puzzle.panel.switches.length
        ) {
          return { state, toast: { level: 'warn', message: '无效的拨片编号' } };
        }
        const updatedSwitches = state.puzzle.panel.switches.map((sw) =>
          sw.index === switchIndex ? { ...sw, isUp: !sw.isUp } : sw
        );
        return {
          state: {
            ...state,
            puzzle: {
              ...state.puzzle,
              panel: {
                ...state.puzzle.panel,
                switches: updatedSwitches
              }
            }
          }
        };
      }

      case 'submit-switches': {
        const err = ensureOperatorPermission(state, context);
        if (err) return { state, toast: { level: 'warn', message: err } };
        if (
          state.puzzle.panel.kind !== 'rhythm-switches' ||
          !state.puzzle.switchSolution ||
          !state.puzzle.timingRuleKind
        ) {
          return { state, toast: { level: 'warn', message: '当前关卡不是拨片密码闸' } };
        }
        const panel = state.puzzle.panel;
        const switchesMatch = panel.switches.every(
          (sw, idx) => sw.isUp === state.puzzle.switchSolution?.[idx]
        );
        if (!switchesMatch) {
          return applyMistake(state, now, '拨片上下组合与手册不符', panel);
        }
        const remainingSeconds = state.stageEndsAt
          ? Math.max(0, (state.stageEndsAt - now) / 1000)
          : 0;
        const timingOk = checkTimingWindow(remainingSeconds, state.puzzle.timingRuleKind);
        if (!timingOk) {
          return applyMistake(state, now, '拨片正确，但落闸时机未踩中指定秒数', panel);
        }
        return completeCurrentStage(state, now, panel);
      }

      case 'next-stage': {
        const err = ensureParticipant(state, context);
        if (err) return { state, toast: { level: 'warn', message: err } };
        if (state.stage !== 'stage-cleared') {
          return { state, toast: { level: 'warn', message: '当前不在过关结算阶段' } };
        }
        if (state.currentStageNumber >= state.totalStages) {
          return {
            state: {
              ...state,
              stage: 'summary',
              stageEndsAt: null,
              memorizeEndsAt: null
            },
            ended: true
          };
        }
        const nextStageNumber = state.currentStageNumber + 1;
        const shouldSwap =
          state.playMode === 'online-duo' &&
          state.config.swapRolesEachStage &&
          state.guideId !== null;
        const nextOperatorId = shouldSwap && state.guideId ? state.guideId : state.operatorId;
        const nextGuideId = shouldSwap ? state.operatorId : state.guideId;
        const diffParams = DIFFICULTY_PARAMS[state.effectiveDifficulty];
        const nextPuzzle = buildPuzzleForStage(
          nextStageNumber,
          state.seedBase,
          0,
          state.effectiveDifficulty,
          state.playMode
        );

        return {
          state: {
            ...state,
            stage: 'briefing',
            currentStageNumber: nextStageNumber,
            attemptIndex: 0,
            operatorId: nextOperatorId,
            guideId: nextGuideId,
            puzzle: nextPuzzle,
            timeLimitSeconds: diffParams.timeLimitSeconds,
            maxMistakes: diffParams.maxMistakes,
            mistakes: 0,
            peekUsed: false,
            stageStartedAt: null,
            stageEndsAt: null,
            memorizeEndsAt: null,
            remainingMsAtPause: null,
            failReason: null,
            lastFeedback: null
          }
        };
      }

      case 'retry-stage': {
        const err = ensureParticipant(state, context);
        if (err) return { state, toast: { level: 'warn', message: err } };
        if (state.stage !== 'stage-failed') {
          return { state, toast: { level: 'warn', message: '当前不在失败重试阶段' } };
        }
        const nextDifficulty = action.payload?.lowerDifficulty
          ? lowerDifficultyOf(state.effectiveDifficulty)
          : state.effectiveDifficulty;
        const nextAttempt = state.attemptIndex + 1;
        const diffParams = DIFFICULTY_PARAMS[nextDifficulty];
        const nextPuzzle = buildPuzzleForStage(
          state.currentStageNumber,
          state.seedBase,
          nextAttempt,
          nextDifficulty,
          state.playMode
        );

        return {
          state: {
            ...state,
            effectiveDifficulty: nextDifficulty,
            stage: 'briefing',
            attemptIndex: nextAttempt,
            puzzle: nextPuzzle,
            timeLimitSeconds: diffParams.timeLimitSeconds,
            maxMistakes: diffParams.maxMistakes,
            mistakes: 0,
            peekUsed: false,
            stageStartedAt: null,
            stageEndsAt: null,
            memorizeEndsAt: null,
            remainingMsAtPause: null,
            failReason: null,
            lastFeedback: {
              level: 'info',
              message: action.payload?.lowerDifficulty
                ? '已降低难度并重新生成木质机关'
                : '已重新生成本关机关，准备再战',
              at: now
            }
          }
        };
      }

      case 'finish-game': {
        const err = ensureParticipant(state, context);
        if (err) return { state, toast: { level: 'warn', message: err } };
        if (state.stage === 'summary') {
          return { state, ended: true };
        }
        if (state.stage !== 'stage-failed' && !context.isAdmin) {
          return {
            state,
            toast: { level: 'warn', message: '仅可在关卡失败后或由房主提前结束本局' }
          };
        }
        return {
          state: {
            ...state,
            stage: 'summary',
            stageEndsAt: null,
            memorizeEndsAt: null,
            remainingMsAtPause: null
          },
          ended: true
        };
      }

      case 'timeout-stage': {
        const expectedStage = action.payload?.expectedStage;
        const expectedStageNumber = action.payload?.expectedStageNumber;
        const expectedAttempt = action.payload?.expectedAttempt;
        if (
          (expectedStage && state.stage !== expectedStage) ||
          (typeof expectedStageNumber === 'number' &&
            state.currentStageNumber !== expectedStageNumber) ||
          (typeof expectedAttempt === 'number' && state.attemptIndex !== expectedAttempt)
        ) {
          return { state };
        }

        if (state.stage === 'memorize' && state.playMode === 'solo-relay') {
          return {
            state: {
              ...state,
              stage: 'handoff',
              memorizeEndsAt: null,
              lastFeedback: {
                level: 'info',
                message: '记忆时间到！图纸已隐藏，请递给操作者',
                at: now
              }
            },
            toast: { level: 'info', message: '记忆倒计时结束，请移交手机给操作者' }
          };
        }

        if (state.stage === 'defusing') {
          const record: DuoCipherStageRecord = {
            stageNumber: state.currentStageNumber,
            mechanism: state.puzzle.mechanism,
            mechanismName: state.puzzle.mechanismName,
            operatorId: state.operatorId,
            operatorName: resolvePlayerName(state.players, state.operatorId, '操作者'),
            guideId: state.guideId,
            guideName:
              state.playMode === 'solo-relay'
                ? '提示者（同机）'
                : resolvePlayerName(state.players, state.guideId, '提示者'),
            cleared: false,
            mistakes: state.mistakes,
            elapsedSeconds: state.timeLimitSeconds,
            scoreEarned: 0,
            failReason: '倒计时归零，机关超时引爆'
          };
          return {
            state: {
              ...state,
              stage: 'stage-failed',
              streak: 0,
              stageEndsAt: null,
              memorizeEndsAt: null,
              remainingMsAtPause: null,
              failReason: '倒计时归零，机关超时引爆',
              lastFeedback: {
                level: 'error',
                message: '时间到！木质密码锁引爆了',
                at: now
              },
              history: [
                ...state.history.filter((h) => h.stageNumber !== state.currentStageNumber),
                record
              ]
            },
            toast: { level: 'error', message: `第 ${state.currentStageNumber} 关倒计时归零！` }
          };
        }

        return { state };
      }

      default:
        return { state };
    }
  },

  projectState(state, playerId): DuoCipherClientState {
    const myRole: 'operator' | 'guide' | 'relay' | 'spectator' =
      state.playMode === 'solo-relay'
        ? playerId === state.operatorId
          ? 'relay'
          : 'spectator'
        : playerId === state.operatorId
          ? 'operator'
          : playerId === state.guideId
            ? 'guide'
            : 'spectator';

    let operatorPanel: DuoCipherOperatorPanel | null = null;
    let guideManual: DuoCipherGuideManual | null = null;

    if (state.playMode === 'online-duo') {
      if (state.stage === 'defusing') {
        if (myRole === 'operator') {
          operatorPanel = state.puzzle.panel;
        } else if (myRole === 'guide') {
          guideManual = state.puzzle.manual;
        }
      }
    } else if (myRole === 'relay') {
      // solo-relay：严格按阶段隔离图纸与面板
      if (state.stage === 'memorize') {
        guideManual = state.puzzle.manual;
      } else if (state.stage === 'defusing') {
        operatorPanel = state.puzzle.panel;
      }
    }

    const showSolution = state.stage === 'stage-cleared' || state.stage === 'stage-failed';

    return {
      kind: 'duo-cipher',
      playMode: state.playMode,
      difficulty: state.effectiveDifficulty,
      stage: state.stage,
      currentStageNumber: state.currentStageNumber,
      totalStages: state.totalStages,
      mechanism: state.puzzle.mechanism,
      mechanismName: state.puzzle.mechanismName,
      myRole,
      operatorId: state.operatorId,
      operatorName: resolvePlayerName(state.players, state.operatorId, '操作者'),
      guideId: state.guideId,
      guideName:
        state.playMode === 'solo-relay'
          ? '提示者（同机接力）'
          : resolvePlayerName(state.players, state.guideId, '提示者'),
      timeLimitSeconds: state.timeLimitSeconds,
      serverNow: Date.now(),
      stageEndsAt: state.stageEndsAt,
      memorizeEndsAt: state.memorizeEndsAt,
      remainingMsAtPause: state.remainingMsAtPause,
      maxMistakes: state.maxMistakes,
      mistakes: state.mistakes,
      peekAvailable:
        state.playMode === 'solo-relay' && state.stage === 'defusing' && !state.peekUsed,
      operatorPanel,
      guideManual,
      lastFeedback: state.lastFeedback,
      failReason: state.failReason,
      solutionSummary: showSolution ? state.puzzle.solutionSummary : null,
      canLowerDifficulty: state.effectiveDifficulty !== 'chill',
      score: state.score,
      streak: state.streak,
      bestStreak: state.bestStreak,
      clearedCount: state.clearedCount,
      flawlessCount: state.flawlessCount,
      rating: computeRating(state),
      history: state.history
    };
  },

  extractRecordSummary(state, players): GameRecordSummaryDraft | null {
    if (state.stage !== 'summary') {
      return null;
    }
    const rating = computeRating(state);
    const allCleared = state.clearedCount >= state.totalStages;
    return {
      winnerSummary: `${rating.grade} · ${rating.title}（通关 ${state.clearedCount}/${state.totalStages}）`,
      topicSummary: `双人密码锁 · ${state.playMode === 'solo-relay' ? '单机记忆接力' : '双端语音拆弹'} · ${state.score} 分`,
      result: {
        playMode: state.playMode,
        difficulty: state.effectiveDifficulty,
        clearedCount: state.clearedCount,
        totalStages: state.totalStages,
        flawlessCount: state.flawlessCount,
        bestStreak: state.bestStreak,
        score: state.score,
        ratingGrade: rating.grade,
        ratingTitle: rating.title,
        stageHighlights: state.history.map((h) => ({
          stageNumber: h.stageNumber,
          mechanismName: h.mechanismName,
          cleared: h.cleared,
          mistakes: h.mistakes,
          elapsedSeconds: h.elapsedSeconds
        }))
      },
      players: players.map((p) => ({
        playerSeatId: p.id,
        roleLabel:
          state.playMode === 'solo-relay'
            ? '记忆接力搭档'
            : p.id === state.operatorId
              ? '末关操作者'
              : '末关提示者',
        isWinner: allCleared || state.clearedCount >= Math.ceil(state.totalStages / 2),
        score: state.score
      }))
    };
  }
};
