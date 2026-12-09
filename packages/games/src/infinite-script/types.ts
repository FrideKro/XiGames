import { z } from 'zod';

export type InfiniteScriptScenarioId = 'subway-404' | 'snow-manor' | 'wasteland-train';
export type InfiniteScriptPace = 'fast' | 'standard';
export type InfiniteScriptStatKey = 'body' | 'observe' | 'social' | 'nerve';
export type InfiniteScriptSecretAgendaMode = 'off' | 'personal' | 'traitor';

export const infiniteScriptConfigSchema = z.object({
  scenarioId: z.enum(['subway-404', 'snow-manor', 'wasteland-train']).default('subway-404'),
  pace: z.enum(['fast', 'standard']).default('fast'),
  discussSeconds: z.number().int().min(0).max(600).default(0),
  autoVoiceNarration: z.boolean().default(true),
  secretAgendaMode: z.enum(['off', 'personal', 'traitor']).default('off')
});

export type InfiniteScriptConfig = z.infer<typeof infiniteScriptConfigSchema>;

export type InfiniteScriptPhase =
  | 'character-select'
  | 'scene-discuss'
  | 'action-assessing'
  | 'action-rolled'
  | 'scene-resolving'
  | 'ending';

export interface CharacterStats {
  body: number;
  observe: number;
  social: number;
  nerve: number;
}

export interface ScenarioItem {
  id: string;
  name: string;
  desc: string;
  consumable: boolean;
}

export interface ScenarioClueTemplate {
  id: string;
  title: string;
  content: string;
  keyClue: boolean;
}

export interface RoleTemplate {
  id: string;
  name: string;
  tagline: string;
  stats: CharacterStats;
  talentName: string;
  talentDesc: string;
  startingItemIds: [string, string];
}

export interface ScenarioSkeleton {
  id: InfiniteScriptScenarioId;
  title: string;
  genre: string;
  openingLocation: string;
  openingTitle: string;
  openingHook: string;
  openingVoice: string;
  openingSuggestedActions: string[];
  ironRules: string[];
  coreTruth: string;
  milestones: Array<{ actHint: number; event: string }>;
  cluePool: ScenarioClueTemplate[];
  itemPool: ScenarioItem[];
  winCondition: string;
  roleTemplates: RoleTemplate[];
}

export interface SecretObjective {
  id: string;
  title: string;
  desc: string;
  isTraitor: boolean;
  completed: boolean;
}

export interface CharacterSheet {
  playerId: string;
  roleId: string;
  roleName: string;
  tagline: string;
  stats: CharacterStats;
  hp: number;
  maxHp: number;
  san: number;
  maxSan: number;
  talentName: string;
  talentDesc: string;
  talentUsed: boolean;
  items: ScenarioItem[];
  secretObjective?: SecretObjective;
}

export interface PlayerActionSubmission {
  playerId: string;
  actionText: string;
  useItemId?: string;
  assistPlayerId?: string;
  submittedAt: number;
}

export type RollTier = 'auto' | 'crit-success' | 'success' | 'partial' | 'fail' | 'crit-fail';

export interface ActionRollResult {
  playerId: string;
  stat: InfiniteScriptStatKey | 'none';
  difficulty: number;
  dice: [number, number];
  bonus: number;
  total: number;
  tier: RollTier;
  reason: string;
  statBonus: number;
  itemBonus: number;
  assistBonus: number;
  collapsePenalty: number;
}

export interface UnlockedClue {
  id: string;
  title: string;
  content: string;
  discoveredAct: number;
  visibility: 'public' | 'private';
  ownerPlayerId?: string;
}

export interface SceneSnapshot {
  title: string;
  narrative: string;
  voiceSummary: string;
  location: string;
  suggestedActions: string[];
}

export interface ActHistoryEntry {
  actIndex: number;
  sceneTitle: string;
  location: string;
  summary: string;
  doomAfter: number;
  rollSummary: Array<{
    playerId: string;
    actionText: string;
    tier: RollTier;
    total: number;
    difficulty: number;
  }>;
  unlockedClueIds: string[];
}

export type EndingOutcome = 'victory' | 'pyrrhic' | 'defeat';
export type EndingGrade = 'S' | 'A' | 'B' | 'C';

export interface InfiniteScriptEnding {
  outcome: EndingOutcome;
  grade: EndingGrade;
  epilogue: string;
  highlights: string[];
  isFallback?: boolean;
}

export interface StateDeltaInput {
  playerId: string;
  hpDelta: number;
  sanDelta: number;
  consumeItemId?: string;
  gainItemId?: string;
}

export interface UnlockClueInput {
  clueId: string;
  visibility: 'public' | 'private';
  ownerPlayerId?: string;
}

export interface ObjectiveUpdateInput {
  playerId: string;
  completed: boolean;
}

export interface SceneResolutionPayload {
  sceneTitle: string;
  narrative: string;
  voiceSummary: string;
  location: string;
  suggestedActions: string[];
  stateDeltas: StateDeltaInput[];
  doomDelta: number;
  unlockClues: UnlockClueInput[];
  objectiveUpdates?: ObjectiveUpdateInput[];
  memorySummary: string;
  ending?: {
    outcome: EndingOutcome;
    grade: EndingGrade;
    epilogue: string;
    highlights: string[];
  };
}

export interface InfiniteScriptServerState {
  phase: InfiniteScriptPhase;
  scenarioId: InfiniteScriptScenarioId;
  scenarioTitle: string;
  scenarioGenre: string;
  ironRules: string[];
  pace: InfiniteScriptPace;
  discussSeconds: number;
  autoVoiceNarration: boolean;
  secretAgendaMode: InfiniteScriptSecretAgendaMode;
  actIndex: number;
  maxActs: number;
  doom: number;
  maxDoom: number;
  discussDeadlineAt: number | null;
  roleOptionsByPlayer: Record<string, RoleTemplate[]>;
  characters: Record<string, CharacterSheet>;
  currentScene: SceneSnapshot;
  submissions: Record<string, PlayerActionSubmission>;
  currentRolls: ActionRollResult[];
  clues: UnlockedClue[];
  memorySummary: string;
  history: ActHistoryEntry[];
  critSuccessCounts: Record<string, number>;
  critFailCounts: Record<string, number>;
  pendingAiJobId: string | null;
  lastAiError: string | null;
  ending: InfiniteScriptEnding | null;
  startedAt: number;
}

export interface PublicCharacterView {
  playerId: string;
  roleId: string;
  roleName: string;
  tagline: string;
  stats: CharacterStats;
  hp: number;
  maxHp: number;
  san: number;
  maxSan: number;
  talentName: string;
  talentDesc: string;
  talentUsed: boolean;
  items: ScenarioItem[];
  privateClueCount: number;
  hasSubmitted: boolean;
  critSuccessCount: number;
  critFailCount: number;
}

export interface InfiniteScriptClientState {
  kind: 'infinite-script';
  phase: InfiniteScriptPhase;
  scenarioId: InfiniteScriptScenarioId;
  scenarioTitle: string;
  scenarioGenre: string;
  ironRules: string[];
  pace: InfiniteScriptPace;
  discussSeconds: number;
  autoVoiceNarration: boolean;
  secretAgendaMode: InfiniteScriptSecretAgendaMode;
  actIndex: number;
  maxActs: number;
  doom: number;
  maxDoom: number;
  discussDeadlineAt: number | null;
  myRoleOptions: RoleTemplate[];
  myCharacter: CharacterSheet | null;
  characters: PublicCharacterView[];
  selectedPlayerIds: string[];
  currentScene: SceneSnapshot;
  mySubmission: PlayerActionSubmission | null;
  submittedPlayerIds: string[];
  submissions: PlayerActionSubmission[];
  currentRolls: ActionRollResult[];
  publicClues: UnlockedClue[];
  myPrivateClues: UnlockedClue[];
  history: ActHistoryEntry[];
  lastAiError: string | null;
  ending: InfiniteScriptEnding | null;
  revealedTruth?: string;
  allCluesRevealed?: UnlockedClue[];
  revealedObjectives?: Array<{
    playerId: string;
    roleName: string;
    objective: SecretObjective;
  }>;
}

export type InfiniteScriptAction =
  | { type: 'select-role'; payload: { roleId: string } }
  | { type: 'force-start-scene'; payload?: unknown }
  | {
      type: 'submit-action';
      payload: {
        actionText: string;
        useItemId?: string;
        assistPlayerId?: string;
      };
    }
  | { type: 'lock-actions'; payload?: { jobId?: string } }
  | {
      type: 'apply-assessment-rolls';
      payload: {
        jobId: string;
        results: ActionRollResult[];
      };
    }
  | { type: 'begin-resolve'; payload?: { jobId?: string } }
  | {
      type: 'apply-scene-resolution';
      payload: {
        jobId: string;
        resolution: SceneResolutionPayload;
      };
    }
  | {
      type: 'ai-failed';
      payload: {
        jobId?: string;
        message: string;
        revertPhase: 'scene-discuss' | 'action-rolled';
      };
    };
