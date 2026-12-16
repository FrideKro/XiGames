import type {
  CodenamesServerState,
  FakeArtistServerState,
  NumberBombServerState,
  OneNightWerewolfServerState,
  PartyToolboxServerState,
  TabooHeadServerState,
  TruthOrDareServerState,
  UndercoverServerState,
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

    if (room.gameId === 'party-toolbox') {
      const tb = room.gameState as PartyToolboxServerState;
      const candidates: Array<{
        deadline: number;
        kind: 'vote' | 'event-trigger' | 'event-timeout';
        payload: Record<string, unknown>;
      }> = [];
      if (tb.vote && tb.vote.status === 'voting' && typeof tb.vote.endsAt === 'number') {
        candidates.push({
          deadline: tb.vote.endsAt,
          kind: 'vote',
          payload: { voteId: tb.vote.voteId, endsAt: tb.vote.endsAt }
        });
      }
      const ev = tb.dinnerEvent;
      if (ev) {
        if (
          ev.status === 'waiting' &&
          ev.activeEvent === null &&
          typeof ev.nextTriggerAt === 'number'
        ) {
          candidates.push({
            deadline: ev.nextTriggerAt,
            kind: 'event-trigger',
            payload: { nextTriggerAt: ev.nextTriggerAt }
          });
        } else if (
          ev.status === 'active' &&
          ev.activeEvent &&
          typeof ev.activeEvent.endsAt === 'number'
        ) {
          candidates.push({
            deadline: ev.activeEvent.endsAt,
            kind: 'event-timeout',
            payload: { eventId: ev.activeEvent.eventId, endsAt: ev.activeEvent.endsAt }
          });
        }
      }

      if (candidates.length === 0) return;
      candidates.sort((a, b) => a.deadline - b.deadline);
      const next = candidates[0]!;
      const delayMs = Math.max(20, next.deadline - Date.now());
      const timer = setTimeout(() => {
        if (this.roomTimers.get(roomId) !== timer) return;
        this.roomTimers.delete(roomId);

        const latestRoom = this.deps.roomManager.getRoom(roomId);
        if (
          !latestRoom ||
          latestRoom.phase !== 'playing' ||
          latestRoom.gameId !== 'party-toolbox' ||
          latestRoom.sessionEpoch !== expectedEpoch
        ) {
          return;
        }
        const latestState = latestRoom.gameState as PartyToolboxServerState | null;
        if (!latestState) return;

        if (next.kind === 'vote') {
          if (
            !latestState.vote ||
            latestState.vote.status !== 'voting' ||
            latestState.vote.voteId !== next.payload.voteId ||
            latestState.vote.endsAt !== next.payload.endsAt
          ) {
            return;
          }
          const actorId = latestRoom.players[0]?.id ?? '';
          const applied = this.deps.roomManager.applyInternalGameAction(
            roomId,
            actorId,
            { type: 'timeout-vote', payload: next.payload },
            { expectedEpoch }
          );
          this.handleApplied(applied);
          return;
        }

        if (next.kind === 'event-trigger') {
          // 空房不触发新事件，避免空房自发卡或延长寿命
          if (!latestRoom.players.some((p) => p.online)) {
            return;
          }
          const latestEv = latestState.dinnerEvent;
          if (
            !latestEv ||
            latestEv.status !== 'waiting' ||
            latestEv.activeEvent !== null ||
            latestEv.nextTriggerAt !== next.payload.nextTriggerAt
          ) {
            return;
          }
          const actorId = latestRoom.players[0]?.id ?? '';
          const applied = this.deps.roomManager.applyInternalGameAction(
            roomId,
            actorId,
            { type: 'trigger-event', payload: next.payload },
            { expectedEpoch }
          );
          this.handleApplied(applied);
          return;
        }

        if (next.kind === 'event-timeout') {
          const latestEv = latestState.dinnerEvent;
          if (
            !latestEv ||
            latestEv.status !== 'active' ||
            !latestEv.activeEvent ||
            latestEv.activeEvent.eventId !== next.payload.eventId ||
            latestEv.activeEvent.endsAt !== next.payload.endsAt
          ) {
            return;
          }
          const actorId = latestRoom.players[0]?.id ?? '';
          const applied = this.deps.roomManager.applyInternalGameAction(
            roomId,
            actorId,
            { type: 'timeout-event', payload: next.payload },
            { expectedEpoch }
          );
          this.handleApplied(applied);
        }
      }, delayMs);
      timer.unref();
      this.roomTimers.set(roomId, timer);
      return;
    }

    if (room.gameId === 'number-bomb') {
      const nb = room.gameState as NumberBombServerState;
      if (nb.stage === 'playing' && typeof nb.turnEndsAt === 'number') {
        const expectedStartedAt = nb.startedAt;
        const expectedTurnSeq = nb.turnSeq ?? 0;
        const expectedDeadline = nb.turnEndsAt;
        const delayMs = Math.max(20, expectedDeadline - Date.now());
        const timer = setTimeout(() => {
          if (this.roomTimers.get(roomId) !== timer) return;
          this.roomTimers.delete(roomId);

          const latestRoom = this.deps.roomManager.getRoom(roomId);
          if (
            !latestRoom ||
            latestRoom.phase !== 'playing' ||
            latestRoom.gameId !== 'number-bomb' ||
            latestRoom.sessionEpoch !== expectedEpoch
          ) {
            return;
          }
          const latestState = latestRoom.gameState as NumberBombServerState | null;
          if (
            !latestState ||
            latestState.stage !== 'playing' ||
            latestState.startedAt !== expectedStartedAt ||
            (latestState.turnSeq ?? 0) !== expectedTurnSeq ||
            latestState.turnEndsAt !== expectedDeadline
          ) {
            return;
          }

          const onlinePlayerIds = latestRoom.players.filter((p) => p.online).map((p) => p.id);
          if (onlinePlayerIds.length === 0) {
            return;
          }

          const actorId = onlinePlayerIds[0] ?? latestRoom.players[0]?.id ?? '';
          const applied = this.deps.roomManager.applyInternalGameAction(
            roomId,
            actorId,
            {
              type: 'timeout-turn',
              payload: {
                startedAt: expectedStartedAt,
                turnSeq: expectedTurnSeq,
                deadline: expectedDeadline,
                onlinePlayerIds
              }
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

    if (room.gameId === 'undercover') {
      const uc = room.gameState as UndercoverServerState;
      if (uc.stage === 'elimination-window' && typeof uc.eliminationWindowEndsAt === 'number') {
        const expectedStartedAt = uc.startedAt;
        const expectedRound = uc.round;
        const expectedEliminatedCount = uc.eliminatedPlayerIds.length;
        const expectedDeadline = uc.eliminationWindowEndsAt;
        const delayMs = Math.max(20, expectedDeadline - Date.now());
        const timer = setTimeout(() => {
          if (this.roomTimers.get(roomId) !== timer) return;
          this.roomTimers.delete(roomId);

          const latestRoom = this.deps.roomManager.getRoom(roomId);
          if (
            !latestRoom ||
            latestRoom.phase !== 'playing' ||
            latestRoom.gameId !== 'undercover' ||
            latestRoom.sessionEpoch !== expectedEpoch
          ) {
            return;
          }
          const latestState = latestRoom.gameState as UndercoverServerState | null;
          if (
            !latestState ||
            latestState.stage !== 'elimination-window' ||
            latestState.startedAt !== expectedStartedAt ||
            latestState.round !== expectedRound ||
            latestState.eliminatedPlayerIds.length !== expectedEliminatedCount ||
            latestState.eliminationWindowEndsAt !== expectedDeadline
          ) {
            return;
          }

          const actorId = latestRoom.players[0]?.id ?? '';
          const applied = this.deps.roomManager.applyInternalGameAction(
            roomId,
            actorId,
            {
              type: 'timeout-elimination-window',
              payload: {
                startedAt: expectedStartedAt,
                round: expectedRound,
                eliminatedCount: expectedEliminatedCount,
                deadline: expectedDeadline
              }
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
      if (
        fa.stage === 'drawing' &&
        typeof fa.turnEndsAt === 'number' &&
        !fa.blindRoundInvalidReason
      ) {
        const expectedStartedAt = fa.startedAt;
        const expectedRound = fa.currentRound;
        const expectedTurnIndex = fa.currentTurnIndex;
        const expectedDeadline = fa.turnEndsAt;
        const delayMs = Math.max(20, expectedDeadline - Date.now());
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
            latestState.startedAt !== expectedStartedAt ||
            latestState.currentRound !== expectedRound ||
            latestState.currentTurnIndex !== expectedTurnIndex ||
            latestState.turnEndsAt !== expectedDeadline ||
            Boolean(latestState.blindRoundInvalidReason)
          ) {
            return;
          }

          const actorId = latestRoom.players[0]?.id ?? '';
          const applied = this.deps.roomManager.applyInternalGameAction(
            roomId,
            actorId,
            {
              type: 'timeout-turn',
              payload: {
                expectedStartedAt,
                expectedRound,
                expectedTurnIndex,
                expectedDeadline
              }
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
