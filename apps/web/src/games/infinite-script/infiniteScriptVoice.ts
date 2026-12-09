import type { VoiceQueueItem } from '../../lib/audioEngine';

const BASE = '/audio/infinite-script';

export const INFINITE_SCRIPT_VOICE_CLIPS = {
  opening: {
    src: `${BASE}/opening.mp3`,
    text: '欢迎进入主神空间，副本已锁定，请选择你的轮回者身份'
  },
  rollStart: {
    src: `${BASE}/roll-start.mp3`,
    text: '全员行动已锁定，命运检定开始'
  },
  doomRising: {
    src: `${BASE}/doom-rising.mp3`,
    text: '警告，副本危机加剧，留给你们的时间不多了'
  },
  ending: {
    src: `${BASE}/ending.mp3`,
    text: '本场副本已结算，正在生成主神评价战报'
  }
} as const satisfies Record<string, VoiceQueueItem>;

export function getInfiniteScriptPreloadUrls(): string[] {
  return [
    INFINITE_SCRIPT_VOICE_CLIPS.opening.src,
    INFINITE_SCRIPT_VOICE_CLIPS.rollStart.src,
    INFINITE_SCRIPT_VOICE_CLIPS.doomRising.src,
    INFINITE_SCRIPT_VOICE_CLIPS.ending.src
  ];
}
