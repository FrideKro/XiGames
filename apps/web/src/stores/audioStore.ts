import { create } from 'zustand';
import {
  playSynthesizedSfx,
  playVoiceSequence,
  setEngineVolume,
  stopVoicePlayback,
  subscribeSpeaking,
  unlockAudioEngine,
  type SfxName,
  type VoiceQueueItem
} from '../lib/audioEngine';
import { getSavedAudioPref, saveAudioPref } from '../lib/storage';

interface AudioStore {
  /** 本机公放总开关（每次进入会话默认关闭，避免线下多台手机同时发声重音） */
  enabled: boolean;
  sfxEnabled: boolean;
  voiceEnabled: boolean;
  volume: number;
  isSpeaking: boolean;
  enableAudio: (opts?: { playConfirmSfx?: boolean }) => void;
  disableAudio: () => void;
  setSfxEnabled: (val: boolean) => void;
  setVoiceEnabled: (val: boolean) => void;
  setVolume: (val: number) => void;
  playSfx: (name: SfxName) => void;
  speak: (items: readonly VoiceQueueItem[], gapMs?: number) => void;
  speakText: (text: string) => void;
  stopVoice: () => void;
}

const savedPref = getSavedAudioPref();
const initialSfxEnabled = savedPref?.sfxEnabled ?? true;
const initialVoiceEnabled = savedPref?.voiceEnabled ?? true;
const initialVolume = savedPref?.volume ?? 0.85;

setEngineVolume(initialVolume);

export const useAudioStore = create<AudioStore>((set, get) => {
  subscribeSpeaking((isSpeaking) => {
    set({ isSpeaking });
  });

  const persist = (next: { sfxEnabled: boolean; voiceEnabled: boolean; volume: number }) => {
    saveAudioPref(next);
  };

  return {
    enabled: false,
    sfxEnabled: initialSfxEnabled,
    voiceEnabled: initialVoiceEnabled,
    volume: initialVolume,
    isSpeaking: false,

    enableAudio(opts) {
      unlockAudioEngine();
      setEngineVolume(get().volume);
      set({ enabled: true });
      if (opts?.playConfirmSfx !== false && get().sfxEnabled) {
        playSynthesizedSfx('action-confirm');
      }
    },

    disableAudio() {
      stopVoicePlayback();
      set({ enabled: false });
    },

    setSfxEnabled(val) {
      set({ sfxEnabled: val });
      const { voiceEnabled, volume } = get();
      persist({ sfxEnabled: val, voiceEnabled, volume });
      if (val && get().enabled) {
        unlockAudioEngine();
        playSynthesizedSfx('action-confirm');
      }
    },

    setVoiceEnabled(val) {
      set({ voiceEnabled: val });
      const { sfxEnabled, volume } = get();
      persist({ sfxEnabled, voiceEnabled: val, volume });
      if (!val) {
        stopVoicePlayback();
      }
    },

    setVolume(val) {
      const clamped = Math.max(0.1, Math.min(1, val));
      setEngineVolume(clamped);
      set({ volume: clamped });
      const { sfxEnabled, voiceEnabled } = get();
      persist({ sfxEnabled, voiceEnabled, volume: clamped });
    },

    playSfx(name) {
      const { enabled, sfxEnabled } = get();
      if (!enabled || !sfxEnabled) return;
      playSynthesizedSfx(name);
    },

    speak(items, gapMs) {
      const { enabled, voiceEnabled } = get();
      if (!enabled || !voiceEnabled) return;
      void playVoiceSequence(items, gapMs);
    },

    speakText(text) {
      const { enabled, voiceEnabled } = get();
      if (!enabled || !voiceEnabled || !text.trim()) return;
      void playVoiceSequence([{ text }]);
    },

    stopVoice() {
      stopVoicePlayback();
    }
  };
});
