import type {
  ActionRollResult,
  InfiniteScriptServerState,
  InfiniteScriptStatKey,
  ScenarioSkeleton,
  SceneResolutionPayload,
  StateDeltaInput
} from './types.js';
import { buildFallbackEnding } from './rules.js';

export interface OfflineAssessmentDraft {
  playerId: string;
  stat: InfiniteScriptStatKey;
  difficulty: number;
  itemBonus: number;
  reason: string;
}

/** 根据玩家行动关键词与角色特长做确定性无 AI 检定评估 */
export function buildOfflineAssessmentDrafts(
  state: InfiniteScriptServerState
): OfflineAssessmentDraft[] {
  const drafts: OfflineAssessmentDraft[] = [];

  for (const sub of Object.values(state.submissions)) {
    const sheet = state.characters[sub.playerId];
    if (!sheet) continue;

    const text = sub.actionText;
    let stat: InfiniteScriptStatKey;
    if (/[撬撞推拉跑挡冲破打救背抬]/.test(text)) {
      stat = 'body';
    } else if (/[问劝聊谈交涉安抚说服套话]/.test(text)) {
      stat = 'social';
    } else if (/[忍冷静稳住直视硬闯抵抗镇定]/.test(text)) {
      stat = 'nerve';
    } else if (/[查搜看听找翻检观察分析]/.test(text)) {
      stat = 'observe';
    } else {
      // 回退到该角色最高属性
      const entries = Object.entries(sheet.stats) as Array<[InfiniteScriptStatKey, number]>;
      entries.sort((a, b) => b[1] - a[1]);
      stat = entries[0]?.[0] ?? 'observe';
    }

    const difficulty = state.doom >= Math.ceil(state.maxDoom * 0.6) ? 11 : 9;
    const itemBonus = sub.useItemId ? 1 : 0;
    drafts.push({
      playerId: sub.playerId,
      stat,
      difficulty,
      itemBonus,
      reason: '离线骨架规则自动评估'
    });
  }

  return drafts;
}

/** 无 AI 极端断网兜底：按剧本骨架里程碑 + 2d6 确定性结果推进下一幕 */
export function buildOfflineSceneResolution(
  state: InfiniteScriptServerState,
  scenario: ScenarioSkeleton,
  rolls: ActionRollResult[]
): SceneResolutionPayload {
  const nextAct = state.actIndex + 1;
  const milestone =
    scenario.milestones.find((m) => m.actHint >= state.actIndex) ??
    scenario.milestones[scenario.milestones.length - 1];

  const successCount = rolls.filter(
    (r) => r.tier === 'crit-success' || r.tier === 'success' || r.tier === 'auto'
  ).length;
  const critFailCount = rolls.filter((r) => r.tier === 'crit-fail').length;
  const failCount = rolls.filter((r) => r.tier === 'fail' || r.tier === 'crit-fail').length;

  const stateDeltas: StateDeltaInput[] = [];
  for (const r of rolls) {
    if (r.tier === 'crit-fail') {
      stateDeltas.push({
        playerId: r.playerId,
        hpDelta: -2,
        sanDelta: -2,
        addStatus: 'panicked'
      });
    } else if (r.tier === 'fail') {
      stateDeltas.push({
        playerId: r.playerId,
        hpDelta: -1,
        sanDelta: -1
      });
    } else if (r.tier === 'partial') {
      stateDeltas.push({
        playerId: r.playerId,
        hpDelta: 0,
        sanDelta: -1
      });
    } else if (r.tier === 'crit-success') {
      stateDeltas.push({
        playerId: r.playerId,
        hpDelta: 1,
        sanDelta: 1,
        removeStatus: 'panicked'
      });
    }
  }

  const unlockedIds = new Set(state.clues.map((c) => c.id));
  const nextClue =
    successCount > 0 ? scenario.cluePool.find((c) => !unlockedIds.has(c.id)) : undefined;

  const doomDelta = critFailCount > 0 ? 2 : failCount > successCount ? 1 : 1;
  const nextDoom = Math.min(state.maxDoom, state.doom + doomDelta);
  const reachedLimit = state.actIndex >= state.maxActs || nextDoom >= state.maxDoom;

  const summaryParts = [
    `【离线骨架推进 · 第 ${state.actIndex} 幕结算】`,
    milestone ? `剧情节点推进：${milestone.event}。` : '小队在未知压迫感中继续向前探索。',
    successCount > 0
      ? `小队共有 ${successCount} 项行动取得进展${nextClue ? `，顺藤摸瓜发现了关键线索「${nextClue.title}」` : ''}。`
      : '本幕尝试屡屡受挫，四周异常气息愈发逼近。',
    critFailCount > 0 ? `有 ${critFailCount} 次大失败引发了剧烈反噬，危机迅速升温！` : ''
  ].filter(Boolean);

  const narrative = summaryParts.join('');
  const voiceSummary = nextClue
    ? `离线推进完成，小队发现线索${nextClue.title}，当前危机升至${nextDoom}格。`
    : `离线推进完成，剧情迈向下一阶段，当前危机升至${nextDoom}格。`;

  const ending = reachedLimit ? buildFallbackEnding(state, scenario, false, nextDoom) : undefined;

  return {
    sceneTitle: reachedLimit ? '终局时刻' : `第 ${nextAct} 幕 · 离线推进`,
    narrative,
    voiceSummary,
    location: state.currentScene.location,
    suggestedActions: ['沿最新线索深入调查', '互相掩护处理伤势与异常状态', '分工试探副本核心机关'],
    stateDeltas,
    doomDelta,
    unlockClues: nextClue ? [{ clueId: nextClue.id, visibility: 'public' }] : [],
    memorySummary:
      `${state.memorySummary} 第${state.actIndex}幕离线推进：${milestone?.event ?? '继续探索'}。`.slice(
        -550
      ),
    ...(ending
      ? {
          ending: {
            outcome: ending.outcome,
            grade: ending.grade,
            epilogue: ending.epilogue,
            highlights: ending.highlights
          }
        }
      : {})
  };
}
