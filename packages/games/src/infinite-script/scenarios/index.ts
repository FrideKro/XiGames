import type { InfiniteScriptScenarioId, ScenarioSkeleton } from '../types.js';
import { RAINY_SUITE_SCENARIO } from './rainySuite.js';
import { SNOW_MANOR_SCENARIO } from './snowManor.js';
import { SUBWAY_404_SCENARIO } from './subway404.js';
import { WASTELAND_TRAIN_SCENARIO } from './wastelandTrain.js';

export const INFINITE_SCRIPT_SCENARIOS: Record<InfiniteScriptScenarioId, ScenarioSkeleton> = {
  'subway-404': SUBWAY_404_SCENARIO,
  'snow-manor': SNOW_MANOR_SCENARIO,
  'wasteland-train': WASTELAND_TRAIN_SCENARIO,
  'rainy-suite': RAINY_SUITE_SCENARIO
};

export const INFINITE_SCRIPT_SCENARIO_OPTIONS: ReadonlyArray<{
  value: InfiniteScriptScenarioId;
  label: string;
}> = [
  { value: 'subway-404', label: '《末班 404 号地铁》（中式规则怪谈）' },
  { value: 'snow-manor', label: '《暴风雪孤岛山庄》（经典悬疑推理）' },
  { value: 'wasteland-train', label: '《永夜废土列车》（动作求生逃脱）' },
  { value: 'rainy-suite', label: '《雨夜顶层套房》（双人暧昧微醺）' }
];

export function getScenarioSkeleton(id: InfiniteScriptScenarioId): ScenarioSkeleton {
  return INFINITE_SCRIPT_SCENARIOS[id] ?? SUBWAY_404_SCENARIO;
}
