import { z } from 'zod';

export const duoTemperatureSchema = z.enum(['sweet', 'flirt', 'spicy', 'intimate']);
export type DuoTemperature = z.infer<typeof duoTemperatureSchema>;

export const duoSceneSchema = z.enum(['offline', 'online', 'both']);
export type DuoScene = z.infer<typeof duoSceneSchema>;

export const duoBoundaryTagSchema = z.enum(['ex', 'kissing', 'roleplay', 'media', 'tease_bite']);
export type DuoBoundaryTag = z.infer<typeof duoBoundaryTagSchema>;

export interface DuoTemperatureMeta {
  id: DuoTemperature;
  order: number;
  label: string;
  shortLabel: string;
  stageHint: string;
  description: string;
  requiresConsent: boolean;
}

export const DUO_TEMPERATURES: readonly DuoTemperatureMeta[] = [
  {
    id: 'sweet',
    order: 1,
    label: '微甜破冰',
    shortLabel: '微甜',
    stageHint: '刚认识 / 暧昧初期',
    description: '轻甜试探、夸夸、眼神与生活偏好',
    requiresConsent: false
  },
  {
    id: 'flirt',
    order: 2,
    label: '推拉调情',
    shortLabel: '推拉',
    stageHint: '暧昧拉扯 / 心照不宣',
    description: '撩人试探、轻度挑逗、自然拉近距离',
    requiresConsent: false
  },
  {
    id: 'spicy',
    order: 3,
    label: '热辣挑逗',
    shortLabel: '热辣',
    stageHint: '暧昧升温 / 热恋情侣',
    description: '高能真心话、明显感官互动与大胆调情',
    requiresConsent: true
  },
  {
    id: 'intimate',
    order: 4,
    label: '深夜两性',
    shortLabel: '深夜',
    stageHint: '亲密情侣专属',
    description: '亲密偏好探索、两性话题与高张力感官引导',
    requiresConsent: true
  }
];

export interface DuoSceneMeta {
  id: DuoScene;
  label: string;
  description: string;
}

export const DUO_SCENES: readonly DuoSceneMeta[] = [
  {
    id: 'both',
    label: '智能通用（线下 + 连麦）',
    description: '同时兼容面对面与线上语音场景'
  },
  {
    id: 'offline',
    label: '面对面贴贴（线下同屏）',
    description: '优先包含眼神、牵手、近距离等面对面互动'
  },
  {
    id: 'online',
    label: '线上连麦（远程语音）',
    description: '自动过滤纯肢体动作，切换为声音、语言与指令挑逗'
  }
];

export interface DuoBoundaryTagMeta {
  id: DuoBoundaryTag;
  label: string;
  hint: string;
}

export const DUO_BOUNDARY_TAGS: readonly DuoBoundaryTagMeta[] = [
  { id: 'ex', label: '前任与过往感情', hint: '跳过涉及前任、暗恋旧事的话题' },
  { id: 'kissing', label: '亲吻与口腔接触', hint: '跳过亲吻、轻吻等直接唇部互动' },
  { id: 'roleplay', label: '角色扮演与羞耻台词', hint: '跳过情景扮演、称呼切换类指令' },
  { id: 'media', label: '拍照与语音留存', hint: '跳过自拍、录语音发给对方等留痕任务' },
  { id: 'tease_bite', label: '轻咬与疼痛刺激', hint: '跳过轻咬、掐捏等带痛感的挑逗' }
];

const TEMP_ORDER: readonly DuoTemperature[] = ['sweet', 'flirt', 'spicy', 'intimate'];

export function getDuoTemperatureMeta(temp: DuoTemperature): DuoTemperatureMeta {
  const found = DUO_TEMPERATURES.find((item) => item.id === temp);
  return found ?? DUO_TEMPERATURES[0]!;
}

export function getNextDuoTemperature(temp: DuoTemperature): DuoTemperature {
  const idx = TEMP_ORDER.indexOf(temp);
  if (idx < 0 || idx >= TEMP_ORDER.length - 1) return 'intimate';
  return TEMP_ORDER[idx + 1]!;
}

export function matchesDuoScene(itemScene: DuoScene | undefined, targetScene: DuoScene): boolean {
  const resolvedItem = itemScene ?? 'both';
  if (targetScene === 'both') return true;
  if (resolvedItem === 'both') return true;
  return resolvedItem === targetScene;
}

export function filterByDuoSceneAndBoundaries<
  T extends { scene?: DuoScene; boundaryTags?: readonly DuoBoundaryTag[] }
>(items: readonly T[], targetScene: DuoScene, blockedTags: readonly DuoBoundaryTag[] = []): T[] {
  const blocked = new Set(blockedTags);
  return items.filter((item) => {
    if (!matchesDuoScene(item.scene, targetScene)) return false;
    if (blocked.size > 0 && item.boundaryTags?.some((tag) => blocked.has(tag))) {
      return false;
    }
    return true;
  });
}
