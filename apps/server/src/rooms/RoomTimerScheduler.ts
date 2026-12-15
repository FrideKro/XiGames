import type {
  CodenamesServerState,
  FakeArtistServerState,
  OneNightWerewolfServerState,
  TabooHeadServerState,
  TruthOrDareServerState,
  WavelengthServerState
} from '@xigames/games';
import type { RoomManager, RoomRecord } from './RoomManager.js';

export interface RoomTimerSchedulerDeps {
  roomManager: RoomManager;
  broadcastRoomSnapshots: (room: RoomRecord) => void;
  broadcastToast: (
    room: RoomRecord,
    toast?: { level: 'info' | 'warn' | 'error' | 'success'; message: string }
  ) => void;
  persistRoomMatchRecord: (room: RoomRecord) => void;
}

export class RoomTimerScheduler {
  private readonly roomTimers = new Map<string, NodeJS.Timeout>();

  constructor(private readonly deps: RoomTimerSchedulerDeps) {}

  clearRoomTimer(roomId: string): void {
    const existing = this.roomTimers.get(roomId);
    if (existing) {
      clearTimeout(existing);
      this.roomTimers.delete(roomId);
    }
  }

  clearAll(): void {
    for (const timer of this.roomTimers.values()) {
      clearTimeout(timer);
    }
    this.roomTimers.clear();
  }

  private handleApplied(applied: {
    ok: boolean;
    room?: RoomRecord;
    toast?: { level: 'info' | 'warn' | 'error' | 'success'; message: string };
  }): void {
    if (!applied.ok || !applied.room) return;
    if (applied.room.phase === 'ended') {
      this.clearRoomTimer(applied.room.roomId);
      this.deps.persistRoomMatchRecord(applied.room);
    } else {
      this.syncRoomTimer(applied.room);
    }
    this.deps.broadcastRoomSnapshots(applied.room);
    this.deps.broadcastToast(applied.room, applied.toast);
  }

  syncRoomTimer(room: RoomRecord): void {
    this.clearRoomTimer(room.roomId);
    if (room.phase !== 'playing' || !room.gameState) {
      return;
    }

    const expectedEpoch = room.sessionEpoch;
    const roomId = room.roomId;

    if (room.gameId === 'truth-or-dare') {
      const { version, interaction } = room.gameState as TruthOrDareServerState;
      const deadline = interaction?.deadline;
      if (deadline == null) return;
      const timer = setTimeout(
        () => {
          if (this.roomTimers.get(roomId) !== timer) return;
          this.roomTimers.delete(roomId);
          const latest = this.deps.roomManager.getRoom(roomId);
          if (
            latest?.phase !== 'playing' ||
            latest.gameId !== 'truth-or-dare' ||
            latest.sessionEpoch !== expectedEpoch
          )
            return;
          const state = latest.gameState as TruthOrDareServerState | null;
          if (state?.version !== version || state.interaction?.deadline !== deadline) return;
          this.handleApplied(
            this.deps.roomManager.applyInternalGameAction(
              roomId,
              latest.players[0]!.id,
              { type: 'truth-timeout', payload: { version, deadline } },
              { expectedEpoch }
            )
          );
        },
        Math.max(1, deadline - Date.now())
      );
      timer.unref();
      this.roomTimers.set(roomId, timer);
      return;
    }

    if (room.gameId === 'taboo-head') {
      const { endsAt, stage, pendingRescue, matchId } = room.gameState as TabooHeadServerState;
      const rescue =
        pendingRescue && (endsAt == null || pendingRescue.deadline < endsAt) ? pendingRescue : null;
      const deadline = rescue?.deadline ?? endsAt;
      if (stage !== 'playing' || deadline == null) return;
      const timer = setTimeout(
        () => {
          if (this.roomTimers.get(roomId) !== timer) return;
          this.roomTimers.delete(roomId);
          const latest = this.deps.roomManager.getRoom(roomId);
          if (
            latest?.phase !== 'playing' ||
            latest.gameId !== 'taboo-head' ||
            latest.sessionEpoch !== expectedEpoch
          )
            return;
          const state = latest.gameState as TabooHeadServerState | null;
          if (
            state?.stage !== 'playing' ||
            state.matchId !== matchId ||
            state.endsAt !== endsAt ||
            (rescue &&
              (state.pendingRescue?.id !== rescue.id || state.pendingRescue.deadline !== deadline))
          )
            return;
          this.handleApplied(
            this.deps.roomManager.applyInternalGameAction(
              roomId,
              state.playerOrder[0]!,
              rescue
                ? {
                    type: 'timeout-rescue',
                    payload: { matchId, accusationId: rescue.id, deadline }
                  }
                : { type: 'timeout-taboo', payload: { expectedEndsAt: endsAt } },
              { expectedEpoch }
            )
          );
        },
        Math.max(1, deadline - Date.now())
      );
      timer.unref();
      this.roomTimers.set(roomId, timer);
      return;
    }

    if (room.gameId === 'codenames') {
      const cn = room.gameState as CodenamesServerState;
      if ((cn.stage === 'clue' || cn.stage === 'guess') && typeof cn.turnEndsAt === 'number') {
        const expectedStage = cn.stage;
        const expectedTurnNumber = cn.turnNumber;
        const delayMs = Math.max(20, cn.turnEndsAt - Date.now());
        const timer = setTimeout(() => {
          if (this.roomTimers.get(roomId) !== timer) return;
          this.roomTimers.delete(roomId);

          const latestRoom = this.deps.roomManager.getRoom(roomId);
          if (
            !latestRoom ||
            latestRoom.phase !== 'playing' ||
            latestRoom.gameId !== 'codenames' ||
            latestRoom.sessionEpoch !== expectedEpoch
          ) {
            return;
          }
          const latestState = latestRoom.gameState as CodenamesServerState | null;
          if (
            !latestState ||
            latestState.stage !== expectedStage ||
            latestState.turnNumber !== expectedTurnNumber
          ) {
            return;
          }

          const actorId = latestRoom.players[0]?.id ?? '';
          const applied = this.deps.roomManager.applyInternalGameAction(
            roomId,
            actorId,
            {
              type: 'timeout-turn',
              payload: { expectedTurnNumber, expectedStage }
            },
            { expectedEpoch }
          );
          this.handleApplied(applied);
        }, delayMs);
        timer.unref();
        this.roomTimers.set(roomId, timer);
      }
      return;
    }

    if (room.gameId === 'wavelength') {
      const wl = room.gameState as WavelengthServerState;
      if (wl.stage === 'guessing' && typeof wl.phaseEndsAt === 'number') {
        const {
          currentRound: expectedRound,
          matchId,
          rerollUsedInRound: expectedReroll,
          phaseEndsAt: expectedDeadline
        } = wl;
        const payload =
          wl.targetMode === 'know_me' || wl.targetMode === 'table'
            ? { expectedRound, matchId, expectedReroll, expectedDeadline }
            : { expectedRound };
        const delayMs = Math.max(20, expectedDeadline - Date.now());
        const timer = setTimeout(() => {
          if (this.roomTimers.get(roomId) !== timer) return;
          this.roomTimers.delete(roomId);

          const latestRoom = this.deps.roomManager.getRoom(roomId);
          if (
            !latestRoom ||
            latestRoom.phase !== 'playing' ||
            latestRoom.gameId !== 'wavelength' ||
            latestRoom.sessionEpoch !== expectedEpoch
          ) {
            return;
          }
          const latestState = latestRoom.gameState as WavelengthServerState | null;
          if (
            !latestState ||
            latestState.stage !== 'guessing' ||
            latestState.currentRound !== expectedRound
          ) {
            return;
          }

          const actorId = latestRoom.players[0]?.id ?? '';
          const applied = this.deps.roomManager.applyInternalGameAction(
            roomId,
            actorId,
            { type: 'timeout-guess', payload },
            { expectedEpoch }
          );
          this.handleApplied(applied);
        }, delayMs);
        timer.unref();
        this.roomTimers.set(roomId, timer);
      }
      return;
    }

    if (room.gameId === 'fake-artist') {
      const fa = room.gameState as FakeArtistServerState;
      if (fa.stage === 'drawing' && typeof fa.turnEndsAt === 'number') {
        const expectedRound = fa.currentRound;
        const expectedTurnIndex = fa.currentTurnIndex;
        const delayMs = Math.max(20, fa.turnEndsAt - Date.now());
        const timer = setTimeout(() => {
          if (this.roomTimers.get(roomId) !== timer) return;
          this.roomTimers.delete(roomId);

          const latestRoom = this.deps.roomManager.getRoom(roomId);
          if (
            !latestRoom ||
            latestRoom.phase !== 'playing' ||
            latestRoom.gameId !== 'fake-artist' ||
            latestRoom.sessionEpoch !== expectedEpoch
          ) {
            return;
          }
          const latestState = latestRoom.gameState as FakeArtistServerState | null;
          if (
            !latestState ||
            latestState.stage !== 'drawing' ||
            latestState.currentRound !== expectedRound ||
            latestState.currentTurnIndex !== expectedTurnIndex
          ) {
            return;
          }

          const actorId = latestRoom.players[0]?.id ?? '';
          const applied = this.deps.roomManager.applyInternalGameAction(
            roomId,
            actorId,
            { type: 'timeout-turn' },
            { expectedEpoch }
          );
          this.handleApplied(applied);
        }, delayMs);
        timer.unref();
        this.roomTimers.set(roomId, timer);
      }
      return;
    }

    if (room.gameId !== 'one-night-werewolf') {
      return;
    }

    const onuw = room.gameState as OneNightWerewolfServerState;

    if (onuw.stage === 'night' && typeof onuw.stepEndsAt === 'number') {
      const expectedStepIndex = onuw.nightStepIndex;
      const delayMs = Math.max(20, onuw.stepEndsAt - Date.now());
      const timer = setTimeout(() => {
        if (this.roomTimers.get(roomId) !== timer) return;
        this.roomTimers.delete(roomId);

        const latestRoom = this.deps.roomManager.getRoom(roomId);
        if (
          !latestRoom ||
          latestRoom.phase !== 'playing' ||
          latestRoom.gameId !== 'one-night-werewolf' ||
          latestRoom.sessionEpoch !== expectedEpoch
        ) {
          return;
        }
        const latestState = latestRoom.gameState as OneNightWerewolfServerState | null;
        if (
          !latestState ||
          latestState.stage !== 'night' ||
          latestState.nightStepIndex !== expectedStepIndex
        ) {
          return;
        }

        const actorId = latestRoom.players[0]?.id ?? '';
        const applied = this.deps.roomManager.applyInternalGameAction(
          roomId,
          actorId,
          { type: 'advance-night-step', payload: { expectedStepIndex } },
          { expectedEpoch }
        );
        this.handleApplied(applied);
      }, delayMs);
      timer.unref();
      this.roomTimers.set(roomId, timer);
      return;
    }

    if (onuw.stage === 'discussion' && typeof onuw.discussionEndsAt === 'number') {
      const delayMs = Math.max(20, onuw.discussionEndsAt - Date.now());
      const timer = setTimeout(() => {
        if (this.roomTimers.get(roomId) !== timer) return;
        this.roomTimers.delete(roomId);

        const latestRoom = this.deps.roomManager.getRoom(roomId);
        if (
          !latestRoom ||
          latestRoom.phase !== 'playing' ||
          latestRoom.gameId !== 'one-night-werewolf' ||
          latestRoom.sessionEpoch !== expectedEpoch
        ) {
          return;
        }
        const latestState = latestRoom.gameState as OneNightWerewolfServerState | null;
        if (!latestState || latestState.stage !== 'discussion') {
          return;
        }

        const actorId = latestRoom.players[0]?.id ?? '';
        const applied = this.deps.roomManager.applyInternalGameAction(
          roomId,
          actorId,
          { type: 'auto-start-voting' },
          { expectedEpoch }
        );
        this.handleApplied(applied);
      }, delayMs);
      timer.unref();
      this.roomTimers.set(roomId, timer);
    }
  }
}
