import type { OnuwNightStepRole } from '@xigames/games';
import type { VoiceQueueItem } from '../../lib/audioEngine';

const BASE = '/audio/onuw';

export const ONUW_VOICE_CLIPS = {
  testVoice: {
    src: `${BASE}/test-voice.mp3`,
    text: '语音法官已就绪，天黑请闭眼'
  },
  nightStart: {
    src: `${BASE}/night-start.mp3`,
    text: '天黑请闭眼，夜幕降临，请各位玩家闭上眼睛'
  },
  nightClose: {
    src: `${BASE}/night-close.mp3`,
    text: '时间到，请闭眼'
  },
  dayBreak: {
    src: `${BASE}/day-break.mp3`,
    text: '天亮了，请所有玩家睁开眼睛，开始自由讨论'
  },
  votingStart: {
    src: `${BASE}/voting-start.mp3`,
    text: '讨论结束，请所有玩家立即投票'
  },
  revealResult: {
    src: `${BASE}/reveal-result.mp3`,
    text: '投票结束，真相即将揭晓'
  }
} as const satisfies Record<string, VoiceQueueItem>;

export const ONUW_ROLE_WAKE_CLIPS: Record<OnuwNightStepRole, VoiceQueueItem> = {
  werewolf: {
    src: `${BASE}/wake-werewolf.mp3`,
    text: '狼人请睁眼，确认你的同伴。独狼可查看一张中央底牌'
  },
  minion: {
    src: `${BASE}/wake-minion.mp3`,
    text: '爪牙请睁眼，查看场上的狼人身份'
  },
  mason: {
    src: `${BASE}/wake-mason.mp3`,
    text: '守夜人请睁眼，确认另一位守夜人'
  },
  seer: {
    src: `${BASE}/wake-seer.mp3`,
    text: '预言家请睁眼，查验一名玩家，或两张中央底牌'
  },
  robber: {
    src: `${BASE}/wake-robber.mp3`,
    text: '强盗请睁眼，选择一名玩家交换并查看新底牌'
  },
  troublemaker: {
    src: `${BASE}/wake-troublemaker.mp3`,
    text: '捣蛋鬼请睁眼，秘密互换另外两名玩家的底牌'
  },
  drunk: {
    src: `${BASE}/wake-drunk.mp3`,
    text: '酒鬼请睁眼，将你的底牌与一张中央底牌互换'
  },
  insomniac: {
    src: `${BASE}/wake-insomniac.mp3`,
    text: '失眠者请睁眼，查看你当前的最终身份'
  }
};

export function getOnuwPreloadUrls(steps: readonly OnuwNightStepRole[]): string[] {
  const urls: string[] = [
    ONUW_VOICE_CLIPS.nightStart.src,
    ONUW_VOICE_CLIPS.nightClose.src,
    ONUW_VOICE_CLIPS.dayBreak.src,
    ONUW_VOICE_CLIPS.votingStart.src,
    ONUW_VOICE_CLIPS.revealResult.src
  ];
  for (const role of steps) {
    const clip = ONUW_ROLE_WAKE_CLIPS[role];
    if (clip?.src) {
      urls.push(clip.src);
    }
  }
  return urls;
}
