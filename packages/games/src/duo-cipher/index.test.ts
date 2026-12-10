import { describe, expect, it } from 'vitest';
import type { GamePlayerSeed } from '@xigames/shared';
import {
  duoCipherDefaultConfig,
  duoCipherModule,
  type DuoCipherCoord,
  type DuoCipherMazeDir,
  type DuoCipherMazeWall,
  type DuoCipherServerState
} from './index.js';

const TWO_PLAYERS: GamePlayerSeed[] = [
  { id: 'p1', name: '小鹿', avatar: '🦊', isAdmin: true },
  { id: 'p2', name: '阿川', avatar: '🐻', isAdmin: false }
];

const ONE_PLAYER: GamePlayerSeed[] = [{ id: 'p1', name: '小鹿', avatar: '🦊', isAdmin: true }];

function findShortestMazePath(
  gridSize: number,
  walls: readonly DuoCipherMazeWall[],
  start: DuoCipherCoord,
  goal: DuoCipherCoord
): DuoCipherMazeDir[] {
  const dirs: readonly DuoCipherMazeDir[] = ['up', 'down', 'left', 'right'];
  const queue: Array<{ pos: DuoCipherCoord; path: DuoCipherMazeDir[] }> = [
    { pos: start, path: [] }
  ];
  const visited = new Set<string>([`${start.row},${start.col}`]);

  while (queue.length > 0) {
    const cur = queue.shift()!;
    if (cur.pos.row === goal.row && cur.pos.col === goal.col) {
      return cur.path;
    }
    for (const dir of dirs) {
      if (walls.some((w) => w.row === cur.pos.row && w.col === cur.pos.col && w.dir === dir)) {
        continue;
      }
      const next: DuoCipherCoord =
        dir === 'up'
          ? { row: cur.pos.row - 1, col: cur.pos.col }
          : dir === 'down'
            ? { row: cur.pos.row + 1, col: cur.pos.col }
            : dir === 'left'
              ? { row: cur.pos.row, col: cur.pos.col - 1 }
              : { row: cur.pos.row, col: cur.pos.col + 1 };
      if (next.row < 0 || next.row >= gridSize || next.col < 0 || next.col >= gridSize) continue;
      const key = `${next.row},${next.col}`;
      if (!visited.has(key)) {
        visited.add(key);
        queue.push({ pos: next, path: [...cur.path, dir] });
      }
    }
  }
  throw new Error('Maze should always be solvable');
}

function solveCurrentStage(state: DuoCipherServerState, nowStart: number): DuoCipherServerState {
  let s = state;
  const ctx = (now: number) => ({
    playerId: s.operatorId,
    isAdmin: s.operatorId === 'p1',
    players: TWO_PLAYERS,
    now
  });

  if (s.puzzle.panel.kind === 'color-wires') {
    for (const wireIndex of s.puzzle.wireSolution ?? []) {
      s = duoCipherModule.reduce(
        s,
        { type: 'press-wire', payload: { wireIndex } },
        ctx(nowStart)
      ).state;
    }
    return s;
  }

  if (s.puzzle.panel.kind === 'symbol-keypad') {
    for (const symbolId of s.puzzle.symbolSolution ?? []) {
      s = duoCipherModule.reduce(
        s,
        { type: 'press-symbol', payload: { symbolId } },
        ctx(nowStart)
      ).state;
    }
    return s;
  }

  if (s.puzzle.panel.kind === 'coord-maze') {
    const path = findShortestMazePath(
      s.puzzle.panel.gridSize,
      s.puzzle.mazeWalls ?? [],
      s.puzzle.panel.playerPos,
      s.puzzle.panel.goalPos
    );
    for (const dir of path) {
      s = duoCipherModule.reduce(s, { type: 'move-maze', payload: { dir } }, ctx(nowStart)).state;
    }
    return s;
  }

  if (s.puzzle.panel.kind === 'rhythm-switches') {
    const sol = s.puzzle.switchSolution ?? [];
    const initialSwitches = s.puzzle.panel.switches;
    for (let i = 0; i < sol.length; i += 1) {
      if (initialSwitches[i]?.isUp !== sol[i]) {
        s = duoCipherModule.reduce(
          s,
          { type: 'toggle-switch', payload: { switchIndex: i } },
          ctx(nowStart)
        ).state;
      }
    }
    // 找到满足落闸时机的毫秒时刻
    const endsAt = s.stageEndsAt ?? nowStart + 60_000;
    let submitNow = nowStart;
    for (let offsetSec = 0; offsetSec < 12; offsetSec += 1) {
      const candidateNow = nowStart + offsetSec * 1000;
      const remSec = Math.max(0, Math.ceil((endsAt - candidateNow) / 1000));
      const kind = s.puzzle.timingRuleKind;
      const ok =
        kind === 'even'
          ? remSec % 2 === 0
          : kind === 'odd'
            ? remSec % 2 === 1
            : [0, 2, 5, 7, 9].includes(remSec % 10);
      if (ok) {
        submitNow = candidateNow;
        break;
      }
    }
    s = duoCipherModule.reduce(s, { type: 'submit-switches' }, ctx(submitNow)).state;
    return s;
  }

  return s;
}

describe('duo-cipher game module', () => {
  it('supports deterministic 4-stage online-duo playthrough with strict role projection & role swap', () => {
    const baseNow = 1_700_000_000_000;
    let state = duoCipherModule.createInitialState({
      players: TWO_PLAYERS,
      config: { ...duoCipherDefaultConfig, totalStages: 4, swapRolesEachStage: true },
      now: baseNow,
      seed: 424242
    });

    expect(state.playMode).toBe('online-duo');
    expect(state.stage).toBe('briefing');
    expect(state.operatorId).toBe('p1');
    expect(state.guideId).toBe('p2');

    // 在 briefing 阶段允许互换角色
    state = duoCipherModule.reduce(
      state,
      { type: 'swap-roles' },
      { playerId: 'p2', isAdmin: false, players: TWO_PLAYERS, now: baseNow + 100 }
    ).state;
    expect(state.operatorId).toBe('p2');
    expect(state.guideId).toBe('p1');

    const seenMechanisms = new Set<string>();

    for (let stageNo = 1; stageNo <= 4; stageNo += 1) {
      expect(state.currentStageNumber).toBe(stageNo);
      seenMechanisms.add(state.puzzle.mechanism);

      // 开始拆弹
      state = duoCipherModule.reduce(
        state,
        { type: 'start-stage' },
        {
          playerId: state.operatorId,
          isAdmin: true,
          players: TWO_PLAYERS,
          now: baseNow + stageNo * 1000
        }
      ).state;
      expect(state.stage).toBe('defusing');

      // 视角裁剪：操作者看不到图纸，提示者看不到面板
      const opView = duoCipherModule.projectState(state, state.operatorId);
      const guideView = duoCipherModule.projectState(state, state.guideId!);
      expect(opView.myRole).toBe('operator');
      expect(opView.operatorPanel).not.toBeNull();
      expect(opView.guideManual).toBeNull();
      expect(opView.solutionSummary).toBeNull();

      expect(guideView.myRole).toBe('guide');
      expect(guideView.operatorPanel).toBeNull();
      expect(guideView.guideManual).not.toBeNull();
      expect(guideView.solutionSummary).toBeNull();

      // 提示者不能操作机关面板（保持状态不变并返回警告提示）
      const illegalRes = duoCipherModule.reduce(
        state,
        { type: 'press-wire', payload: { wireIndex: 0 } },
        {
          playerId: state.guideId!,
          isAdmin: false,
          players: TWO_PLAYERS,
          now: baseNow + stageNo * 1000 + 50
        }
      );
      expect(illegalRes.state).toBe(state);
      expect(illegalRes.toast?.message).toContain('只有本关操作者');

      // 操作者按正确解法通关
      const prevOperator = state.operatorId;
      state = solveCurrentStage(state, baseNow + stageNo * 1000 + 500);
      expect(state.stage).toBe('stage-cleared');
      expect(state.clearedCount).toBe(stageNo);
      expect(state.flawlessCount).toBe(stageNo);

      // 进入下一关或结算
      const nextRes = duoCipherModule.reduce(
        state,
        { type: 'next-stage' },
        { playerId: 'p1', isAdmin: true, players: TWO_PLAYERS, now: baseNow + stageNo * 1000 + 900 }
      );
      state = nextRes.state;
      if (stageNo < 4) {
        expect(state.stage).toBe('briefing');
        expect(state.operatorId).not.toBe(prevOperator);
      } else {
        expect(state.stage).toBe('summary');
        expect(nextRes.ended).toBe(true);
      }
    }

    // 4 关正好覆盖全部 4 种机关
    expect(seenMechanisms.size).toBe(4);

    // 战绩摘要提取正确
    const summary = duoCipherModule.extractRecordSummary?.(state, TWO_PLAYERS);
    expect(summary).not.toBeNull();
    expect(summary?.winnerSummary).toContain('S+');
    expect(summary?.winnerSummary).toContain('4/4');
  });

  it('supports solo-relay memorize -> handoff -> defusing -> peek-manual -> timeout & lowerDifficulty retry', () => {
    const baseNow = 1_700_000_100_000;
    let state = duoCipherModule.createInitialState({
      players: ONE_PLAYER,
      config: { ...duoCipherDefaultConfig, difficulty: 'intense', memorizeSeconds: 8 },
      now: baseNow,
      seed: 98765
    });

    expect(state.playMode).toBe('solo-relay');
    expect(state.maxMistakes).toBe(1);

    // 开始后进入记忆阶段，仅展示图纸不展示面板
    state = duoCipherModule.reduce(
      state,
      { type: 'start-stage' },
      { playerId: 'p1', isAdmin: true, players: ONE_PLAYER, now: baseNow }
    ).state;
    expect(state.stage).toBe('memorize');
    const memView = duoCipherModule.projectState(state, 'p1');
    expect(memView.guideManual).not.toBeNull();
    expect(memView.operatorPanel).toBeNull();

    // 记忆倒计时到期 -> 自动切到 handoff（图纸与面板双隐藏防窥）
    state = duoCipherModule.reduce(
      state,
      {
        type: 'timeout-stage',
        payload: { expectedStage: 'memorize', expectedStageNumber: 1, expectedAttempt: 0 }
      },
      { playerId: 'p1', isAdmin: true, players: ONE_PLAYER, now: baseNow + 8000 }
    ).state;
    expect(state.stage).toBe('handoff');
    const handoffView = duoCipherModule.projectState(state, 'p1');
    expect(handoffView.guideManual).toBeNull();
    expect(handoffView.operatorPanel).toBeNull();

    // 操作者确认接机 -> 进入拆弹
    state = duoCipherModule.reduce(
      state,
      { type: 'confirm-handoff' },
      { playerId: 'p1', isAdmin: true, players: ONE_PLAYER, now: baseNow + 10_000 }
    ).state;
    expect(state.stage).toBe('defusing');
    const defuseView = duoCipherModule.projectState(state, 'p1');
    expect(defuseView.operatorPanel).not.toBeNull();
    expect(defuseView.guideManual).toBeNull();
    expect(defuseView.peekAvailable).toBe(true);

    // 紧急回看图纸扣除 10 秒并切回 memorize
    state = duoCipherModule.reduce(
      state,
      { type: 'peek-manual' },
      { playerId: 'p1', isAdmin: true, players: ONE_PLAYER, now: baseNow + 15_000 }
    ).state;
    expect(state.stage).toBe('memorize');
    expect(state.peekUsed).toBe(true);
    expect(state.remainingMsAtPause).toBe(30_000);

    // 提前结束回看并接机
    state = duoCipherModule.reduce(
      state,
      { type: 'finish-memorize' },
      { playerId: 'p1', isAdmin: true, players: ONE_PLAYER, now: baseNow + 17_000 }
    ).state;
    state = duoCipherModule.reduce(
      state,
      { type: 'confirm-handoff' },
      { playerId: 'p1', isAdmin: true, players: ONE_PLAYER, now: baseNow + 18_000 }
    ).state;
    expect(state.stage).toBe('defusing');

    // 拆弹超时 -> 进入 stage-failed
    state = duoCipherModule.reduce(
      state,
      {
        type: 'timeout-stage',
        payload: { expectedStage: 'defusing', expectedStageNumber: 1, expectedAttempt: 0 }
      },
      { playerId: 'p1', isAdmin: true, players: ONE_PLAYER, now: baseNow + 50_000 }
    ).state;
    expect(state.stage).toBe('stage-failed');
    expect(state.failReason).toContain('倒计时归零');

    // 降低难度重试
    state = duoCipherModule.reduce(
      state,
      { type: 'retry-stage', payload: { lowerDifficulty: true } },
      { playerId: 'p1', isAdmin: true, players: ONE_PLAYER, now: baseNow + 52_000 }
    ).state;
    expect(state.stage).toBe('briefing');
    expect(state.effectiveDifficulty).toBe('standard');
    expect(state.maxMistakes).toBe(2);
    expect(state.attemptIndex).toBe(1);
  });

  it('blocks low-time peek exploit, outsider actions, and unauthorized mid-stage finish-game', () => {
    const baseNow = 1_700_200_000_000;

    // 1. 低剩余时间下不可使用紧急回看（防止反向续命）
    let solo = duoCipherModule.createInitialState({
      players: ONE_PLAYER,
      config: {
        difficulty: 'intense',
        totalStages: 3,
        memorizeSeconds: 6,
        swapRolesEachStage: true
      },
      now: baseNow,
      seed: 99
    });
    solo = duoCipherModule.reduce(
      solo,
      { type: 'start-stage' },
      { playerId: 'p1', isAdmin: true, players: ONE_PLAYER, now: baseNow + 1000 }
    ).state;
    solo = duoCipherModule.reduce(
      solo,
      { type: 'finish-memorize' },
      { playerId: 'p1', isAdmin: true, players: ONE_PLAYER, now: baseNow + 2000 }
    ).state;
    solo = duoCipherModule.reduce(
      solo,
      { type: 'confirm-handoff' },
      { playerId: 'p1', isAdmin: true, players: ONE_PLAYER, now: baseNow + 3000 }
    ).state;
    // stageEndsAt = baseNow + 3000 + 45000 = baseNow + 48000，在剩余 4 秒时点击 peek-manual
    const lowTimePeek = duoCipherModule.reduce(
      solo,
      { type: 'peek-manual' },
      { playerId: 'p1', isAdmin: true, players: ONE_PLAYER, now: baseNow + 44_000 }
    );
    expect(lowTimePeek.state.stage).toBe('defusing');
    expect(lowTimePeek.state.peekUsed).toBe(false);
    expect(lowTimePeek.toast?.level).toBe('warn');

    // 2. 非参与者无法操作流程动作，非房主无法在拆弹中途 finish-game
    let duo = duoCipherModule.createInitialState({
      players: TWO_PLAYERS,
      config: {
        difficulty: 'standard',
        totalStages: 3,
        memorizeSeconds: 8,
        swapRolesEachStage: true
      },
      now: baseNow,
      seed: 100
    });
    const outsiderStart = duoCipherModule.reduce(
      duo,
      { type: 'start-stage' },
      { playerId: 'outsider', isAdmin: false, players: TWO_PLAYERS, now: baseNow + 500 }
    );
    expect(outsiderStart.state.stage).toBe('briefing');
    expect(outsiderStart.toast?.level).toBe('warn');

    duo = duoCipherModule.reduce(
      duo,
      { type: 'start-stage' },
      { playerId: 'p1', isAdmin: true, players: TWO_PLAYERS, now: baseNow + 1000 }
    ).state;
    expect(duo.stage).toBe('defusing');

    const guestEarlyFinish = duoCipherModule.reduce(
      duo,
      { type: 'finish-game' },
      { playerId: 'p2', isAdmin: false, players: TWO_PLAYERS, now: baseNow + 2000 }
    );
    expect(guestEarlyFinish.state.stage).toBe('defusing');
    expect(guestEarlyFinish.ended).toBeUndefined();
    expect(guestEarlyFinish.toast?.level).toBe('warn');

    const adminEarlyFinish = duoCipherModule.reduce(
      duo,
      { type: 'finish-game' },
      { playerId: 'p1', isAdmin: true, players: TWO_PLAYERS, now: baseNow + 2500 }
    );
    expect(adminEarlyFinish.state.stage).toBe('summary');
    expect(adminEarlyFinish.ended).toBe(true);
  });
});
