import type { RoomPublicSnapshot } from '@xigames/shared';
import { useEffect, useRef } from 'react';
import { useAudioStore } from '../../stores/audioStore';

/**
 * 通用公屏阶段音效与关键节点语音提示 Hook。
 * 《一夜终极狼人杀》由其专属视图接管完整 MP3 语音法官，此处自动跳过避免重复播报。
 */
export function usePublicScreenAudio(snapshot: RoomPublicSnapshot) {
  const prevKeyRef = useRef<string | null>(null);
  const prevDangerSeqRef = useRef<number | null>(null);

  useEffect(() => {
    const { gameId, gameState, phase } = snapshot;
    if (phase === 'lobby' || !gameState || typeof gameState !== 'object') {
      prevKeyRef.current = null;
      prevDangerSeqRef.current = null;
      return;
    }
    if (gameId === 'one-night-werewolf') {
      prevKeyRef.current = null;
      prevDangerSeqRef.current = null;
      return;
    }

    const dangerCue = (
      gameState as {
        lastDangerCue?: { kind?: 'graze' | 'lockdown'; seq?: number } | null;
      }
    ).lastDangerCue;
    const store = useAudioStore.getState();
    if (gameId === 'number-bomb' && dangerCue && typeof dangerCue.seq === 'number') {
      if (prevDangerSeqRef.current !== null && prevDangerSeqRef.current !== dangerCue.seq) {
        if (store.enabled) {
          store.playSfx('tick-urgent');
          store.speakText(
            dangerCue.kind === 'lockdown'
              ? '封门绝杀！安全数清零！'
              : '擦边惊魂！贴着炸弹引线划过！'
          );
        }
      }
      prevDangerSeqRef.current = dangerCue.seq;
    }

    const stage = (gameState as { stage?: string }).stage ?? '';
    const round =
      (gameState as { round?: number; currentRound?: number; roundNumber?: number }).round ??
      (gameState as { currentRound?: number }).currentRound ??
      (gameState as { roundNumber?: number }).roundNumber ??
      0;
    const key = `${gameId}:${round}:${stage}`;

    if (prevKeyRef.current === null) {
      prevKeyRef.current = key;
      return;
    }
    if (prevKeyRef.current === key) {
      return;
    }
    prevKeyRef.current = key;

    if (!store.enabled) return;

    if (stage === 'exploded') {
      store.playSfx('reveal');
      store.speakText('砰！踩中数字炸弹！');
    } else if (stage === 'voting') {
      store.playSfx('vote-start');
      store.speakText('开始投票，请在手机上提交选择');
    } else if (stage === 'pk') {
      store.playSfx('vote-start');
      store.speakText('出现平票，进入加赛对决');
    } else if (stage === 'fake-guess' || stage === 'blank-guess') {
      store.playSfx('step-chime');
      store.speakText('进入终极反猜翻盘环节');
    } else if (stage === 'round-result' || stage === 'reveal') {
      store.playSfx('reveal');
      store.speakText('结果揭晓');
    } else if (stage === 'finished') {
      store.playSfx('reveal');
      store.speakText('本局结束，终局总榜揭晓');
    } else if (stage === 'guessing' || stage === 'predicting') {
      store.playSfx('step-chime');
    }
  }, [snapshot]);

  useEffect(() => {
    return () => {
      useAudioStore.getState().stopVoice();
    };
  }, []);
}
