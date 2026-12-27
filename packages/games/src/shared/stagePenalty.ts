import type { GameId } from '@xigames/shared';
import {
  buildRoomPenaltyPool,
  drawFromPenaltyPool,
  drawInPlaceTruth,
  resolvePenaltyDisplayText,
  type ActivePenaltyDraw
} from './penaltyPool.js';

export const STAGE_PENALTY_SUPPORTED_GAMES: ReadonlySet<GameId> = new Set<GameId>([
  'undercover',
  'one-night-werewolf',
  'fake-artist',
  'taboo-head',
  'wavelength',
  'most-likely',
  'tall-tales',
  'duo-sync',
  'secret-missions',
  'minority-night',
  'who-said-it'
]);

export interface StagePenaltyCandidate {
  playerId: string;
  reason: string;
}

export interface StagePenaltyClientState {
  activePenalty: ActivePenaltyDraw | null;
  nonAlcohol: boolean;
  triggerTitle: string | null;
  suggestedTargets: StagePenaltyCandidate[];
}

export type StagePenaltyAction =
  | { type: 'stage-penalty:draw'; payload?: { targetPlayerId?: string; reason?: string } }
  | { type: 'stage-penalty:reroll' }
  | { type: 'stage-penalty:draw-truth' }
  | { type: 'stage-penalty:toggle-non-alcohol' }
  | { type: 'stage-penalty:resolve'; payload?: { skipped?: boolean } };

export function isStagePenaltyActionType(type: string): boolean {
  return type.startsWith('stage-penalty:');
}

function getBottomScorers(
  seatOrder: readonly string[],
  scores: Record<string, number> | undefined,
  reason: string
): StagePenaltyCandidate[] {
  if (!scores || seatOrder.length < 2) return [];
  const vals = seatOrder.map((pid) => scores[pid] ?? 0);
  const min = Math.min(...vals);
  const max = Math.max(...vals);
  if (min === max) return [];
  return seatOrder
    .filter((pid) => (scores[pid] ?? 0) === min)
    .map((playerId) => ({ playerId, reason }));
}

function dedupeCandidates(
  list: StagePenaltyCandidate[],
  validIds: Set<string>
): StagePenaltyCandidate[] {
  const seen = new Set<string>();
  const out: StagePenaltyCandidate[] = [];
  for (const item of list) {
    if (!validIds.has(item.playerId) || seen.has(item.playerId)) continue;
    seen.add(item.playerId);
    out.push(item);
  }
  return out;
}

export function deriveStagePenaltySuggestions(
  gameId: GameId,
  gameState: unknown,
  players: readonly { id: string; name: string }[]
): { triggerTitle: string | null; suggestedTargets: StagePenaltyCandidate[] } {
  if (!STAGE_PENALTY_SUPPORTED_GAMES.has(gameId) || !gameState || typeof gameState !== 'object') {
    return { triggerTitle: null, suggestedTargets: [] };
  }
  const st = gameState as Record<string, unknown>;
  const stage = typeof st.stage === 'string' ? st.stage : '';
  const validIds = new Set(players.map((p) => p.id));

  if (gameId === 'undercover') {
    if (stage === 'round-result') {
      const rounds = Array.isArray(st.rounds)
        ? (st.rounds as Array<{ eliminatedPlayerId?: string | null }>)
        : [];
      const latest = rounds[rounds.length - 1];
      if (latest?.eliminatedPlayerId) {
        return {
          triggerTitle: '本轮出局惩罚',
          suggestedTargets: dedupeCandidates(
            [{ playerId: latest.eliminatedPlayerId, reason: '本轮被投出局' }],
            validIds
          )
        };
      }
    }
    if (stage === 'finished') {
      const winner = typeof st.winner === 'string' ? st.winner : null;
      const roles = (st.roles ?? {}) as Record<string, string>;
      if (winner === 'civilian') {
        const losers = Object.entries(roles)
          .filter(([, role]) => role === 'undercover' || role === 'blank')
          .map(([playerId, role]) => ({
            playerId,
            reason: role === 'blank' ? '败方白板' : '败方卧底'
          }));
        return {
          triggerTitle: '潜伏阵营落败惩罚',
          suggestedTargets: dedupeCandidates(losers, validIds)
        };
      }
      if (winner === 'undercover' || winner === 'blank') {
        const losers = Object.entries(roles)
          .filter(([, role]) => role !== winner)
          .map(([playerId]) => ({ playerId, reason: '本局落败阵营' }));
        return {
          triggerTitle: '落败阵营惩罚',
          suggestedTargets: dedupeCandidates(losers, validIds)
        };
      }
    }
    return { triggerTitle: null, suggestedTargets: [] };
  }

  if (gameId === 'one-night-werewolf') {
    if (stage === 'finished') {
      const winningTeams = Array.isArray(st.winningTeams)
        ? new Set(st.winningTeams as string[])
        : new Set<string>();
      const eliminated = Array.isArray(st.eliminatedPlayerIds)
        ? new Set(st.eliminatedPlayerIds as string[])
        : new Set<string>();
      const currentRoles = (st.currentRoles ?? {}) as Record<string, string>;
      const roleTeam = (role: string): string => {
        if (role === 'werewolf' || role === 'minion') return 'werewolf';
        if (role === 'tanner') return 'tanner';
        return 'village';
      };
      const losers = Object.entries(currentRoles)
        .filter(([, role]) => !winningTeams.has(roleTeam(role)))
        .map(([playerId]) => ({
          playerId,
          reason: eliminated.has(playerId) ? '落败且被放逐' : '终局落败阵营'
        }))
        .sort((a, b) => Number(eliminated.has(b.playerId)) - Number(eliminated.has(a.playerId)));
      const targets = dedupeCandidates(losers, validIds);
      if (targets.length > 0) {
        return { triggerTitle: '终局落败阵营惩罚', suggestedTargets: targets };
      }
    }
    return { triggerTitle: null, suggestedTargets: [] };
  }

  if (gameId === 'fake-artist') {
    if (stage === 'finished') {
      const winner = typeof st.winner === 'string' ? st.winner : null;
      const fakePlayerId = typeof st.fakePlayerId === 'string' ? st.fakePlayerId : null;
      const turnOrder = Array.isArray(st.turnOrder) ? (st.turnOrder as string[]) : [];
      if (winner === 'artists' && fakePlayerId) {
        return {
          triggerTitle: '卧底被揪出惩罚',
          suggestedTargets: dedupeCandidates(
            [{ playerId: fakePlayerId, reason: '画作卧底落败' }],
            validIds
          )
        };
      }
      if (winner === 'fake' && fakePlayerId) {
        const losers = turnOrder
          .filter((pid) => pid !== fakePlayerId)
          .map((playerId) => ({ playerId, reason: '没抓住卧底' }));
        return {
          triggerTitle: '画家全员漏网惩罚',
          suggestedTargets: dedupeCandidates(losers, validIds)
        };
      }
    }
    return { triggerTitle: null, suggestedTargets: [] };
  }

  if (gameId === 'taboo-head') {
    if (stage === 'playing' && !st.activeRescue) {
      const events = Array.isArray(st.events)
        ? (st.events as Array<{ type?: string; targetPlayerId?: string }>)
        : [];
      const latest = events[events.length - 1];
      if (
        latest &&
        (latest.type === 'hit' || latest.type === 'self-report') &&
        latest.targetPlayerId
      ) {
        return {
          triggerTitle: '踩雷现行惩罚',
          suggestedTargets: dedupeCandidates(
            [
              {
                playerId: latest.targetPlayerId,
                reason: latest.type === 'self-report' ? '主动自首踩雷' : '刚刚踩雷被抓'
              }
            ],
            validIds
          )
        };
      }
    }
    if (stage === 'finished') {
      const playerMap = (st.players ?? {}) as Record<
        string,
        { score?: number; lives?: number; eliminated?: boolean }
      >;
      const entries = Object.entries(playerMap);
      const config = (st.config ?? {}) as { mode?: string };
      if (config.mode === 'points') {
        const scores: Record<string, number> = {};
        for (const [pid, slot] of entries) scores[pid] = slot.score ?? 0;
        const targets = dedupeCandidates(
          getBottomScorers(
            entries.map(([pid]) => pid),
            scores,
            '积分垫底'
          ),
          validIds
        );
        if (targets.length > 0) {
          return { triggerTitle: '终局积分垫底惩罚', suggestedTargets: targets };
        }
      } else {
        const eliminated = entries
          .filter(([, slot]) => slot.eliminated)
          .map(([playerId]) => ({ playerId, reason: '本局已淘汰' }));
        const targets = dedupeCandidates(eliminated, validIds);
        if (targets.length > 0) {
          return { triggerTitle: '淘汰玩家惩罚', suggestedTargets: targets };
        }
      }
    }
    return { triggerTitle: null, suggestedTargets: [] };
  }

  if (gameId === 'most-likely') {
    const lastRound = st.lastRoundResult as
      { isAllAbstain?: boolean; winnerIds?: string[] } | null | undefined;
    if (
      stage === 'round-result' &&
      lastRound &&
      !lastRound.isAllAbstain &&
      Array.isArray(lastRound.winnerIds)
    ) {
      const targets = dedupeCandidates(
        lastRound.winnerIds.map((playerId) => ({ playerId, reason: '本轮票王' })),
        validIds
      );
      if (targets.length > 0) {
        return { triggerTitle: '本轮票王领罚', suggestedTargets: targets };
      }
    }
    if (stage === 'finished') {
      const received = (st.receivedVotes ?? {}) as Record<string, number>;
      const maxRec = Math.max(0, ...Object.values(received));
      const seatOrder = Array.isArray(st.seatOrder) ? (st.seatOrder as string[]) : [];
      const candidates: StagePenaltyCandidate[] = [];
      if (maxRec > 0) {
        for (const pid of seatOrder) {
          if ((received[pid] ?? 0) === maxRec) {
            candidates.push({ playerId: pid, reason: `累计被投 ${maxRec} 票` });
          }
        }
      }
      candidates.push(
        ...getBottomScorers(
          seatOrder,
          st.scores as Record<string, number> | undefined,
          '预测分垫底'
        )
      );
      const targets = dedupeCandidates(candidates, validIds);
      if (targets.length > 0) {
        return { triggerTitle: '终局票王/垫底惩罚', suggestedTargets: targets };
      }
    }
    return { triggerTitle: null, suggestedTargets: [] };
  }

  if (gameId === 'minority-night') {
    if (stage === 'round-result') {
      const summary = st.lastRoundSummary as
        { voided?: boolean; loneWolfTargetId?: string | null } | null | undefined;
      if (summary?.loneWolfTargetId) {
        return {
          triggerTitle: '独狼暴击点名受罚',
          suggestedTargets: dedupeCandidates(
            [{ playerId: summary.loneWolfTargetId, reason: '被独狼暴击点名' }],
            validIds
          )
        };
      }
      if (summary && !summary.voided) {
        const outcomes = (st.lastRoundOutcomes ?? {}) as Record<
          string,
          {
            choice?: string | null;
            predictedMinority?: boolean | null;
            predictionCorrect?: boolean;
          }
        >;
        const wrong = Object.entries(outcomes)
          .filter(
            ([, o]) => o.choice && o.predictedMinority !== null && o.predictionCorrect === false
          )
          .map(([playerId]) => ({ playerId, reason: '本轮预测失误' }));
        const targets = dedupeCandidates(wrong, validIds);
        if (targets.length > 0) {
          return { triggerTitle: '本轮预测翻车惩罚', suggestedTargets: targets };
        }
      }
    }
    if (stage === 'finished') {
      const seatOrder = Array.isArray(st.seatOrder) ? (st.seatOrder as string[]) : [];
      const targets = dedupeCandidates(
        getBottomScorers(
          seatOrder,
          st.scores as Record<string, number> | undefined,
          '终局积分垫底'
        ),
        validIds
      );
      if (targets.length > 0) {
        return { triggerTitle: '终局垫底惩罚', suggestedTargets: targets };
      }
    }
    return { triggerTitle: null, suggestedTargets: [] };
  }

  if (gameId === 'duo-sync') {
    if (stage === 'round-result') {
      const lastRound = st.lastRoundResult as
        | {
            skipped?: boolean;
            incomplete?: boolean;
            matched?: boolean;
            duoIds?: string[];
          }
        | null
        | undefined;
      if (
        lastRound &&
        !lastRound.skipped &&
        !lastRound.incomplete &&
        lastRound.matched === false &&
        Array.isArray(lastRound.duoIds)
      ) {
        const targets = dedupeCandidates(
          lastRound.duoIds.map((playerId) => ({ playerId, reason: '默契翻车' })),
          validIds
        );
        if (targets.length > 0) {
          return { triggerTitle: '双人默契翻车惩罚', suggestedTargets: targets };
        }
      }
    }
    if (stage === 'finished') {
      const seatOrder = Array.isArray(st.seatOrder) ? (st.seatOrder as string[]) : [];
      const targets = dedupeCandidates(
        getBottomScorers(
          seatOrder,
          st.scores as Record<string, number> | undefined,
          '终局积分垫底'
        ),
        validIds
      );
      if (targets.length > 0) {
        return { triggerTitle: '终局垫底惩罚', suggestedTargets: targets };
      }
    }
    return { triggerTitle: null, suggestedTargets: [] };
  }

  if (gameId === 'wavelength') {
    if (stage === 'finished' && (st.targetMode === 'classic' || st.targetMode === 'know_me')) {
      const board = Array.isArray(st.leaderboard)
        ? (st.leaderboard as Array<{ playerId: string; score: number }>)
        : [];
      const scores: Record<string, number> = {};
      for (const row of board) scores[row.playerId] = row.score;
      const targets = dedupeCandidates(
        getBottomScorers(
          board.map((r) => r.playerId),
          scores,
          '电波积分垫底'
        ),
        validIds
      );
      if (targets.length > 0) {
        return { triggerTitle: '终局垫底惩罚', suggestedTargets: targets };
      }
    }
    return { triggerTitle: null, suggestedTargets: [] };
  }

  // who-said-it, tall-tales, secret-missions
  if (stage === 'finished') {
    const seatOrder = Array.isArray(st.seatOrder) ? (st.seatOrder as string[]) : [];
    const targets = dedupeCandidates(
      getBottomScorers(seatOrder, st.scores as Record<string, number> | undefined, '终局积分垫底'),
      validIds
    );
    if (targets.length > 0) {
      return { triggerTitle: '终局垫底惩罚', suggestedTargets: targets };
    }
  }

  return { triggerTitle: null, suggestedTargets: [] };
}

export interface StagePenaltyStateContext {
  gameId: GameId;
  players: readonly { id: string; name: string }[];
  usedPenaltyIds: string[];
  customPenalties: string[];
  nonAlcohol: boolean;
  activePenalty: ActivePenaltyDraw | null;
  now: number;
}

export interface StagePenaltyActionResult {
  ok: boolean;
  error?: string;
  usedPenaltyIds: string[];
  nonAlcohol: boolean;
  activePenalty: ActivePenaltyDraw | null;
  toast?: { level: 'info' | 'warn' | 'success'; message: string };
}

export function applyStagePenaltyAction(
  ctx: StagePenaltyStateContext,
  action: StagePenaltyAction
): StagePenaltyActionResult {
  const pool = buildRoomPenaltyPool(ctx.customPenalties);

  if (action.type === 'stage-penalty:draw') {
    const targetId = action.payload?.targetPlayerId;
    const targetPlayer = targetId ? ctx.players.find((p) => p.id === targetId) : undefined;
    if (!targetPlayer) {
      return {
        ok: false,
        error: '请选择有效的受罚玩家',
        usedPenaltyIds: ctx.usedPenaltyIds,
        nonAlcohol: ctx.nonAlcohol,
        activePenalty: ctx.activePenalty
      };
    }
    const drawn = drawFromPenaltyPool(pool, ctx.usedPenaltyIds, {
      filter: {
        playerCount: ctx.players.length,
        nonAlcoholOnly: ctx.nonAlcohol
      }
    });
    if (drawn.exhausted || !drawn.item) {
      return {
        ok: false,
        error: '当前筛选下没有可用惩罚条目',
        usedPenaltyIds: ctx.usedPenaltyIds,
        nonAlcohol: ctx.nonAlcohol,
        activePenalty: ctx.activePenalty
      };
    }
    const activePenalty: ActivePenaltyDraw = {
      triggerKey: `stage-${ctx.gameId}-${ctx.now}`,
      source: 'pool',
      itemId: drawn.item.id,
      category: drawn.item.category,
      text: drawn.displayText,
      originalText: drawn.item.text,
      ...(drawn.item.nonAlcoholAlternative
        ? { nonAlcoholAlternative: drawn.item.nonAlcoholAlternative }
        : {}),
      involvesAlcohol: drawn.item.involvesAlcohol,
      nonAlcoholApplied: drawn.nonAlcoholApplied,
      isCustom: Boolean(drawn.item.isCustom),
      targetPlayerId: targetPlayer.id,
      targetPlayerName: targetPlayer.name,
      rerollCount: 0,
      poolRotated: drawn.rotated,
      createdAt: ctx.now
    };
    return {
      ok: true,
      usedPenaltyIds: drawn.usedIds,
      nonAlcohol: ctx.nonAlcohol,
      activePenalty,
      toast: {
        level: 'warn',
        message: `已为 ${targetPlayer.name} 抽出惩罚卡${drawn.rotated ? '（本场惩罚池已重洗）' : ''}`
      }
    };
  }

  const cur = ctx.activePenalty;
  if (!cur) {
    return {
      ok: false,
      error: '当前没有活跃的惩罚卡',
      usedPenaltyIds: ctx.usedPenaltyIds,
      nonAlcohol: ctx.nonAlcohol,
      activePenalty: null
    };
  }

  if (action.type === 'stage-penalty:toggle-non-alcohol') {
    const nextNonAlcohol = !ctx.nonAlcohol;
    const fakeItem = {
      id: cur.itemId,
      category: cur.category === 'truth' ? 'custom' : cur.category,
      text: cur.originalText,
      minPlayers: 1,
      relation: 'any' as const,
      intensity: 2 as const,
      involvesAlcohol: cur.involvesAlcohol,
      ...(cur.nonAlcoholAlternative ? { nonAlcoholAlternative: cur.nonAlcoholAlternative } : {}),
      isCustom: cur.isCustom
    };
    const resolved =
      cur.source === 'pool'
        ? resolvePenaltyDisplayText(fakeItem, nextNonAlcohol)
        : { displayText: cur.text, nonAlcoholApplied: false };
    return {
      ok: true,
      usedPenaltyIds: ctx.usedPenaltyIds,
      nonAlcohol: nextNonAlcohol,
      activePenalty: {
        ...cur,
        text: resolved.displayText,
        nonAlcoholApplied: resolved.nonAlcoholApplied
      },
      toast: {
        level: 'info',
        message: nextNonAlcohol ? '已切换为非饮酒替代模式' : '已切换为完整酒局惩罚模式'
      }
    };
  }

  if (action.type === 'stage-penalty:reroll') {
    const drawn = drawFromPenaltyPool(pool, ctx.usedPenaltyIds, {
      filter: {
        playerCount: ctx.players.length,
        nonAlcoholOnly: ctx.nonAlcohol
      },
      excludeId: cur.itemId
    });
    if (drawn.exhausted || !drawn.item) {
      return {
        ok: false,
        error: '没有可替换的惩罚条目',
        usedPenaltyIds: ctx.usedPenaltyIds,
        nonAlcohol: ctx.nonAlcohol,
        activePenalty: cur
      };
    }
    return {
      ok: true,
      usedPenaltyIds: drawn.usedIds,
      nonAlcohol: ctx.nonAlcohol,
      activePenalty: {
        ...cur,
        source: 'pool',
        itemId: drawn.item.id,
        category: drawn.item.category,
        text: drawn.displayText,
        originalText: drawn.item.text,
        nonAlcoholAlternative: drawn.item.nonAlcoholAlternative,
        involvesAlcohol: drawn.item.involvesAlcohol,
        nonAlcoholApplied: drawn.nonAlcoholApplied,
        isCustom: Boolean(drawn.item.isCustom),
        rerollCount: cur.rerollCount + 1,
        poolRotated: drawn.rotated
      },
      toast: drawn.rotated
        ? { level: 'info', message: '本场惩罚池已轮完，已重新洗牌换题' }
        : { level: 'info', message: '已换一张新惩罚卡' }
    };
  }

  if (action.type === 'stage-penalty:draw-truth') {
    const truth = drawInPlaceTruth(ctx.usedPenaltyIds, cur.itemId);
    return {
      ok: true,
      usedPenaltyIds: truth.usedIds,
      nonAlcohol: ctx.nonAlcohol,
      activePenalty: {
        ...cur,
        source: 'truth',
        itemId: truth.id,
        category: 'truth',
        text: truth.text,
        originalText: truth.text,
        nonAlcoholAlternative: undefined,
        involvesAlcohol: false,
        nonAlcoholApplied: false,
        isCustom: false,
        rerollCount: cur.rerollCount + 1,
        poolRotated: truth.rotated
      },
      toast: { level: 'info', message: '已切换为原位犀利真心话' }
    };
  }

  if (action.type === 'stage-penalty:resolve') {
    const skipped = Boolean(action.payload?.skipped);
    return {
      ok: true,
      usedPenaltyIds: ctx.usedPenaltyIds,
      nonAlcohol: ctx.nonAlcohol,
      activePenalty: null,
      toast: {
        level: skipped ? 'info' : 'success',
        message: `${cur.targetPlayerName ?? '玩家'}${skipped ? '已跳过本轮惩罚' : '已完成惩罚'}`
      }
    };
  }

  return {
    ok: false,
    error: '不支持的惩罚操作',
    usedPenaltyIds: ctx.usedPenaltyIds,
    nonAlcohol: ctx.nonAlcohol,
    activePenalty: cur
  };
}
