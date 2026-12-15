import type { TruthOrDareServerState as State } from './index.js';

export interface Interaction {
  proxyId: string | null;
  phase:
    'proxy' | 'proxy-reveal' | 'compare' | 'follow-up' | 'speak' | 'answer' | 'vote' | 'revealed';
  answers: Record<string, number>;
  deadline: number | null;
}
export function canRerollTruth(state: State) {
  return (
    state.stage === 'prompt' &&
    (!state.interaction || ['proxy', 'answer', 'vote', 'speak'].includes(state.interaction.phase))
  );
}
export function createInteraction(state: State): Interaction {
  const candidates = state.wheelPlayerIds.filter((id) => id !== state.selectedPlayerId);
  const proxyId = ['proxy', 'oral'].includes(state.config.truthMode)
    ? candidates[Math.floor(Math.random() * candidates.length)]!
    : null;
  return { proxyId, phase: proxyId ? 'proxy' : 'answer', answers: {}, deadline: null };
}
export type InteractionAction =
  | { type: 'spoken' | 'reveal-answer'; payload: { version: string } }
  | { type: 'compare-answers'; payload: { version: string; same: boolean } }
  | { type: 'finish-follow-up'; payload: { version: string; skipped: boolean } }
  | { type: 'lock-answer'; payload: { version: string; index: number } }
  | { type: 'end-vote'; payload: { version: string } }
  | { type: 'truth-timeout'; payload: { version: string; deadline: number } };

export function updateInteraction(
  state: State,
  action: InteractionAction,
  context: { playerId: string; isAdmin: boolean; now: number }
): State {
  const round = state.interaction;
  const { playerId, now } = context;
  if (!round || round.phase === 'revealed' || action.payload?.version !== state.version)
    return state;
  const reveal = (answers = round.answers): State => ({
    ...state,
    interaction: { ...round, answers, phase: 'revealed', deadline: null }
  });
  if (action.type === 'truth-timeout')
    return round.deadline !== null &&
      round.deadline === action.payload.deadline &&
      now >= round.deadline
      ? reveal()
      : state;
  if (action.type === 'end-vote')
    return context.isAdmin && round.phase === 'vote' ? reveal() : state;
  const hero = playerId === state.selectedPlayerId;
  const manage = hero || context.isAdmin;
  const mode = state.config.truthMode;
  const move = (phase: Interaction['phase'], answers = round.answers): State => ({
    ...state,
    interaction: { ...round, phase, answers, deadline: phase === 'vote' ? now + 30000 : null }
  });
  if (action.type === 'spoken') {
    if (mode === 'oral' && round.phase === 'proxy' && playerId === round.proxyId)
      return move('answer');
    if (mode === 'oral' && round.phase === 'answer' && hero) return move('compare');
    if (round.phase === 'speak' && hero) return move('vote');
    return state;
  }
  if (action.type === 'compare-answers')
    return manage && round.phase === 'compare' && typeof action.payload.same === 'boolean'
      ? move(action.payload.same ? 'revealed' : 'follow-up')
      : state;
  if (action.type === 'finish-follow-up')
    return manage && round.phase === 'follow-up' && typeof action.payload.skipped === 'boolean'
      ? reveal()
      : state;
  if (action.type === 'reveal-answer')
    return manage && round.phase === 'proxy-reveal'
      ? move(
          round.answers[round.proxyId!] === round.answers[state.selectedPlayerId!]
            ? 'revealed'
            : 'follow-up'
        )
      : state;
  if (action.type !== 'lock-answer') return state;
  const { index } = action.payload;
  if (
    !Number.isInteger(index) ||
    index < 0 ||
    index >= (state.currentPrompt?.options?.length ?? 0) ||
    !state.wheelPlayerIds.includes(playerId) ||
    Object.hasOwn(round.answers, playerId)
  )
    return state;
  const answers = { ...round.answers, [playerId]: index };
  if (round.phase === 'proxy' && playerId === round.proxyId) return move('answer', answers);
  if (round.phase === 'answer' && hero)
    return move(mode === 'proxy' ? 'proxy-reveal' : mode === 'bluff' ? 'speak' : 'vote', answers);
  if (round.deadline === null || now >= round.deadline) return state;
  return Object.keys(answers).length === state.wheelPlayerIds.length
    ? reveal(answers)
    : { ...state, interaction: { ...round, answers } };
}

function tally(state: State, round: Interaction) {
  const answer = round.answers[state.selectedPlayerId!];
  const votes = Object.entries(round.answers).filter(
    ([id]) => id !== state.selectedPlayerId && id !== round.proxyId
  );
  const wrong = votes.filter(([, v]) => v !== answer).length;
  const fooledMajority =
    state.config.truthMode === 'bluff' && round.phase === 'revealed' && wrong * 2 > votes.length;
  return {
    answer,
    votes,
    fooledMajority,
    perfect: fooledMajority && wrong === state.wheelPlayerIds.length - 1
  };
}
export function projectInteraction(state: State, playerId: string) {
  const round = state.interaction;
  if (!round || !state.selectedPlayerId) return null;
  const { phase, proxyId } = round;
  const revealed = phase === 'revealed' || phase === 'follow-up';
  const { answer, votes, fooledMajority, perfect } = tally(state, round);
  const proxyIndex =
    proxyId && (revealed || phase === 'proxy-reveal') ? (round.answers[proxyId] ?? null) : null;
  const options = state.currentPrompt?.options;
  return {
    phase,
    proxyId,
    proxyIndex,
    fooledMajority,
    perfect,
    followUp:
      phase !== 'follow-up'
        ? null
        : options && proxyIndex !== null
          ? `为什么你选了「${options[answer!]}」，代答者却觉得你会选「${options[proxyIndex]}」？`
          : `关于「${state.currentPrompt?.text}」，哪件往事让对方猜错了你？`,
    deadline: round.deadline,
    ownIndex: round.answers[playerId] ?? null,
    answerIndex: revealed ? (answer ?? null) : null,
    voteCount: votes.length,
    counts:
      revealed && !proxyId
        ? (options ?? []).map((_, i) => votes.filter(([, v]) => v === i).length)
        : []
  };
}
export function settlePoints(state: State) {
  const round = state.interaction;
  const hero = state.selectedPlayerId;
  if (!round || !hero || round.proxyId) return state.points;
  const points = { ...state.points };
  const { answer, votes, fooledMajority } = tally(state, round);
  for (const [id, index] of votes) if (index === answer) points[id] = (points[id] ?? 0) + 1;
  if (fooledMajority) points[hero] = (points[hero] ?? 0) + 1;
  return points;
}
