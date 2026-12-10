import { create } from 'zustand';
import type { SceneMood } from '../lib/gameVisuals';

export type BurstVariant = 'gold' | 'party' | 'mystery';

interface SceneState {
  mood: SceneMood;
  burstSeq: number;
  burstVariant: BurstVariant;
  setMood: (mood: SceneMood) => void;
  resetMood: () => void;
  triggerBurst: (variant?: BurstVariant) => void;
}

export const useSceneStore = create<SceneState>((set) => ({
  mood: 'salon',
  burstSeq: 0,
  burstVariant: 'gold',
  setMood: (mood) => set({ mood }),
  resetMood: () => set({ mood: 'salon' }),
  triggerBurst: (variant = 'gold') =>
    set((state) => ({
      burstSeq: state.burstSeq + 1,
      burstVariant: variant
    }))
}));
