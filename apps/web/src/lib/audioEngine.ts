/**
 * 全局音频引擎：
 * 1. 基于 Web Audio API 的零依赖合成音效（倒计时、阶段切换、入夜、天亮、揭晓等）
 * 2. 混合语音播报队列：固定台词优先播放预生成 MP3 音频包，失败或动态文本回退浏览器 Web Speech API
 * 3. 适配移动端 iOS Safari 与微信内置浏览器的手势解锁与防重音中断机制
 */

export type SfxName =
  | 'tick'
  | 'tick-urgent'
  | 'phase-start'
  | 'night-fall'
  | 'day-break'
  | 'step-chime'
  | 'vote-start'
  | 'action-confirm'
  | 'reveal'
  | 'victory'
  | 'alarm'
  | 'dice-roll'
  | 'crit-success'
  | 'crit-fail'
  | 'clue-found';

export interface VoiceQueueItem {
  /** 静态音频路径（如 /audio/onuw/night-start.mp3），缺省时直接走浏览器语音合成 */
  src?: string;
  /** 静态音频加载失败或未提供 src 时的回退朗读文本 */
  text: string;
}

type SpeakingListener = (speaking: boolean) => void;

const speakingListeners = new Set<SpeakingListener>();
let audioCtx: AudioContext | null = null;
let sharedVoiceEl: HTMLAudioElement | null = null;
let activeVoiceSource: AudioBufferSourceNode | null = null;
let activeVoiceGain: GainNode | null = null;
let currentRunToken = 0;
let isSpeakingNow = false;
let currentVolume = 0.85;
const preloadedUrls = new Set<string>();
const decodedBufferCache = new Map<string, AudioBuffer>();
const decodingPromises = new Map<string, Promise<AudioBuffer | null>>();

function notifySpeaking(speaking: boolean): void {
  if (isSpeakingNow === speaking) return;
  isSpeakingNow = speaking;
  for (const listener of speakingListeners) {
    try {
      listener(speaking);
    } catch {
      // ignore listener errors
    }
  }
}

export function subscribeSpeaking(listener: SpeakingListener): () => void {
  speakingListeners.add(listener);
  return () => {
    speakingListeners.delete(listener);
  };
}

export function setEngineVolume(volume: number): void {
  currentVolume = Math.max(0, Math.min(1, volume));
  if (activeVoiceGain && audioCtx) {
    try {
      activeVoiceGain.gain.setValueAtTime(currentVolume, audioCtx.currentTime);
    } catch {
      activeVoiceGain.gain.value = currentVolume;
    }
  }
  if (sharedVoiceEl) {
    sharedVoiceEl.volume = currentVolume;
  }
}

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (!audioCtx) {
    const Ctor =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return null;
    try {
      audioCtx = new Ctor();
    } catch {
      return null;
    }
  }
  if (audioCtx.state === 'suspended') {
    void audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

function getSharedVoiceElement(): HTMLAudioElement | null {
  if (typeof window === 'undefined' || typeof Audio === 'undefined') return null;
  if (!sharedVoiceEl) {
    sharedVoiceEl = new Audio();
    sharedVoiceEl.preload = 'auto';
    sharedVoiceEl.setAttribute('playsinline', 'true');
  }
  sharedVoiceEl.volume = currentVolume;
  return sharedVoiceEl;
}

/**
 * 必须在用户点击手势事件内同步调用，用于解锁 iOS Safari / 微信内置浏览器的音频播放权限
 */
export function unlockAudioEngine(): void {
  const ctx = getAudioContext();
  if (ctx) {
    try {
      const buffer = ctx.createBuffer(1, 1, 22050);
      const src = ctx.createBufferSource();
      src.buffer = buffer;
      src.connect(ctx.destination);
      src.start(0);
    } catch {
      // ignore
    }
  }

  // 预创建单例 Audio 元素，便于后续异步播放
  getSharedVoiceElement();
}

/**
 * 获取并解码静态音频为 Web Audio AudioBuffer（带内存缓存）
 */
async function loadDecodedAudioBuffer(url: string): Promise<AudioBuffer | null> {
  const cached = decodedBufferCache.get(url);
  if (cached) return cached;

  const inflight = decodingPromises.get(url);
  if (inflight) return inflight;

  const ctx = getAudioContext();
  if (!ctx) return null;

  const task = (async (): Promise<AudioBuffer | null> => {
    try {
      const res = await fetch(url, { cache: 'force-cache' });
      if (!res.ok) return null;
      const arrayBuf = await res.arrayBuffer();
      const decoded = await ctx.decodeAudioData(arrayBuf.slice(0));
      decodedBufferCache.set(url, decoded);
      return decoded;
    } catch {
      return null;
    } finally {
      decodingPromises.delete(url);
    }
  })();

  decodingPromises.set(url, task);
  return task;
}

/**
 * 预热常用静态语音包（预拉取并解码进 AudioBuffer 缓存，避免入夜首句延迟）
 */
export function preloadVoiceUrls(urls: readonly string[]): void {
  if (typeof window === 'undefined') return;
  for (const url of urls) {
    if (preloadedUrls.has(url)) continue;
    preloadedUrls.add(url);
    if (audioCtx) {
      void loadDecodedAudioBuffer(url).then((buf) => {
        if (!buf) preloadedUrls.delete(url);
      });
    } else {
      void fetch(url, { cache: 'force-cache' }).catch(() => {
        preloadedUrls.delete(url);
      });
    }
  }
}

function scheduleTone(
  ctx: AudioContext,
  opts: {
    freq: number;
    endFreq?: number;
    startOffset?: number;
    duration: number;
    gain: number;
    type?: OscillatorType;
  }
): void {
  const start = ctx.currentTime + (opts.startOffset ?? 0);
  const end = start + opts.duration;
  const osc = ctx.createOscillator();
  const gainNode = ctx.createGain();

  osc.type = opts.type ?? 'sine';
  osc.frequency.setValueAtTime(opts.freq, start);
  if (opts.endFreq !== undefined) {
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, opts.endFreq), end);
  }

  const peak = Math.max(0.001, opts.gain * currentVolume);
  gainNode.gain.setValueAtTime(0.0001, start);
  gainNode.gain.linearRampToValueAtTime(peak, start + Math.min(0.015, opts.duration * 0.25));
  gainNode.gain.exponentialRampToValueAtTime(0.0001, end);

  osc.connect(gainNode);
  gainNode.connect(ctx.destination);
  osc.start(start);
  osc.stop(end + 0.02);
}

export function playSynthesizedSfx(name: SfxName): void {
  const ctx = getAudioContext();
  if (!ctx) return;

  switch (name) {
    case 'tick':
      scheduleTone(ctx, { freq: 920, duration: 0.045, gain: 0.16, type: 'triangle' });
      break;
    case 'tick-urgent':
      scheduleTone(ctx, { freq: 1180, duration: 0.055, gain: 0.24, type: 'triangle' });
      scheduleTone(ctx, {
        freq: 1480,
        startOffset: 0.075,
        duration: 0.055,
        gain: 0.2,
        type: 'triangle'
      });
      break;
    case 'action-confirm':
      scheduleTone(ctx, { freq: 660, endFreq: 880, duration: 0.08, gain: 0.2, type: 'sine' });
      break;
    case 'phase-start':
      scheduleTone(ctx, { freq: 523.25, duration: 0.16, gain: 0.22, type: 'triangle' });
      scheduleTone(ctx, {
        freq: 783.99,
        startOffset: 0.12,
        duration: 0.28,
        gain: 0.24,
        type: 'triangle'
      });
      break;
    case 'night-fall':
      // 低沉悬疑钟声：A2 + E3 泛音渐弱
      scheduleTone(ctx, { freq: 110, endFreq: 98, duration: 0.9, gain: 0.3, type: 'sine' });
      scheduleTone(ctx, {
        freq: 220,
        endFreq: 196,
        startOffset: 0.04,
        duration: 0.75,
        gain: 0.18,
        type: 'triangle'
      });
      scheduleTone(ctx, {
        freq: 164.81,
        startOffset: 0.12,
        duration: 0.65,
        gain: 0.12,
        type: 'sine'
      });
      break;
    case 'day-break':
      // 明亮晨钟四音琶音
      scheduleTone(ctx, { freq: 523.25, duration: 0.2, gain: 0.2, type: 'triangle' });
      scheduleTone(ctx, {
        freq: 659.25,
        startOffset: 0.1,
        duration: 0.22,
        gain: 0.2,
        type: 'triangle'
      });
      scheduleTone(ctx, {
        freq: 783.99,
        startOffset: 0.2,
        duration: 0.26,
        gain: 0.22,
        type: 'triangle'
      });
      scheduleTone(ctx, {
        freq: 1046.5,
        startOffset: 0.32,
        duration: 0.45,
        gain: 0.24,
        type: 'sine'
      });
      break;
    case 'step-chime':
      scheduleTone(ctx, { freq: 587.33, duration: 0.14, gain: 0.18, type: 'sine' });
      scheduleTone(ctx, {
        freq: 880,
        startOffset: 0.11,
        duration: 0.22,
        gain: 0.18,
        type: 'sine'
      });
      break;
    case 'vote-start':
      scheduleTone(ctx, { freq: 440, duration: 0.15, gain: 0.22, type: 'triangle' });
      scheduleTone(ctx, {
        freq: 587.33,
        startOffset: 0.16,
        duration: 0.28,
        gain: 0.24,
        type: 'triangle'
      });
      break;
    case 'reveal':
      scheduleTone(ctx, { freq: 392, duration: 0.2, gain: 0.2, type: 'triangle' });
      scheduleTone(ctx, {
        freq: 523.25,
        startOffset: 0.12,
        duration: 0.24,
        gain: 0.22,
        type: 'triangle'
      });
      scheduleTone(ctx, {
        freq: 659.25,
        startOffset: 0.24,
        duration: 0.42,
        gain: 0.24,
        type: 'sine'
      });
      break;
    case 'victory':
      scheduleTone(ctx, { freq: 523.25, duration: 0.14, gain: 0.22, type: 'triangle' });
      scheduleTone(ctx, {
        freq: 659.25,
        startOffset: 0.11,
        duration: 0.14,
        gain: 0.22,
        type: 'triangle'
      });
      scheduleTone(ctx, {
        freq: 783.99,
        startOffset: 0.22,
        duration: 0.16,
        gain: 0.24,
        type: 'triangle'
      });
      scheduleTone(ctx, {
        freq: 1046.5,
        startOffset: 0.34,
        duration: 0.48,
        gain: 0.26,
        type: 'sine'
      });
      break;
    case 'alarm':
      scheduleTone(ctx, { freq: 340, endFreq: 210, duration: 0.22, gain: 0.28, type: 'sawtooth' });
      scheduleTone(ctx, {
        freq: 280,
        endFreq: 160,
        startOffset: 0.2,
        duration: 0.3,
        gain: 0.26,
        type: 'sawtooth'
      });
      break;
    case 'dice-roll': {
      const freqs = [320, 440, 380, 520, 460];
      freqs.forEach((f, idx) => {
        scheduleTone(ctx, {
          freq: f,
          endFreq: f * 0.82,
          startOffset: idx * 0.055,
          duration: 0.045,
          gain: 0.18,
          type: 'triangle'
        });
      });
      break;
    }
    case 'crit-success':
      scheduleTone(ctx, { freq: 523.25, duration: 0.12, gain: 0.22, type: 'triangle' });
      scheduleTone(ctx, {
        freq: 659.25,
        startOffset: 0.09,
        duration: 0.12,
        gain: 0.24,
        type: 'triangle'
      });
      scheduleTone(ctx, {
        freq: 783.99,
        startOffset: 0.18,
        duration: 0.14,
        gain: 0.26,
        type: 'triangle'
      });
      scheduleTone(ctx, {
        freq: 1046.5,
        startOffset: 0.28,
        duration: 0.32,
        gain: 0.28,
        type: 'sine'
      });
      scheduleTone(ctx, {
        freq: 1318.5,
        startOffset: 0.36,
        duration: 0.42,
        gain: 0.22,
        type: 'sine'
      });
      break;
    case 'crit-fail':
      scheduleTone(ctx, { freq: 240, endFreq: 140, duration: 0.26, gain: 0.28, type: 'sawtooth' });
      scheduleTone(ctx, {
        freq: 175,
        endFreq: 98,
        startOffset: 0.22,
        duration: 0.38,
        gain: 0.3,
        type: 'sawtooth'
      });
      break;
    case 'clue-found':
      scheduleTone(ctx, { freq: 783.99, duration: 0.1, gain: 0.2, type: 'sine' });
      scheduleTone(ctx, {
        freq: 1174.66,
        startOffset: 0.09,
        duration: 0.24,
        gain: 0.22,
        type: 'sine'
      });
      break;
  }
}

export function stopVoicePlayback(): void {
  currentRunToken += 1;
  if (activeVoiceSource) {
    try {
      activeVoiceSource.onended = null;
      activeVoiceSource.stop();
      activeVoiceSource.disconnect();
    } catch {
      // ignore
    }
    activeVoiceSource = null;
  }
  if (activeVoiceGain) {
    try {
      activeVoiceGain.disconnect();
    } catch {
      // ignore
    }
    activeVoiceGain = null;
  }
  if (sharedVoiceEl) {
    try {
      sharedVoiceEl.pause();
      sharedVoiceEl.currentTime = 0;
    } catch {
      // ignore
    }
  }
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    try {
      window.speechSynthesis.cancel();
    } catch {
      // ignore
    }
  }
  notifySpeaking(false);
}

function waitMs(ms: number, runToken: number): Promise<boolean> {
  return new Promise((resolve) => {
    window.setTimeout(() => {
      resolve(runToken === currentRunToken);
    }, ms);
  });
}

async function playAudioViaWebAudio(url: string, runToken: number): Promise<boolean> {
  const ctx = getAudioContext();
  if (!ctx || runToken !== currentRunToken) return false;

  const buffer = await loadDecodedAudioBuffer(url);
  if (!buffer || runToken !== currentRunToken) return false;

  if (ctx.state === 'suspended') {
    try {
      await ctx.resume();
    } catch {
      return false;
    }
  }
  if (runToken !== currentRunToken) return false;

  return new Promise((resolve) => {
    try {
      const source = ctx.createBufferSource();
      const gainNode = ctx.createGain();
      source.buffer = buffer;
      gainNode.gain.setValueAtTime(currentVolume, ctx.currentTime);
      source.connect(gainNode);
      gainNode.connect(ctx.destination);

      activeVoiceSource = source;
      activeVoiceGain = gainNode;

      source.onended = () => {
        if (activeVoiceSource === source) {
          activeVoiceSource = null;
        }
        if (activeVoiceGain === gainNode) {
          activeVoiceGain = null;
        }
        try {
          source.disconnect();
          gainNode.disconnect();
        } catch {
          // ignore
        }
        resolve(runToken === currentRunToken);
      };

      source.start(0);
    } catch {
      resolve(false);
    }
  });
}

function playAudioViaHtmlElement(url: string, runToken: number): Promise<boolean> {
  return new Promise((resolve) => {
    const el = getSharedVoiceElement();
    if (!el || runToken !== currentRunToken) {
      resolve(false);
      return;
    }

    let settled = false;
    const cleanup = (ok: boolean) => {
      if (settled) return;
      settled = true;
      el.onended = null;
      el.onerror = null;
      el.onabort = null;
      resolve(ok);
    };

    el.onended = () => cleanup(true);
    el.onerror = () => cleanup(false);
    el.onabort = () => cleanup(false);

    try {
      el.pause();
      el.src = url;
      el.volume = currentVolume;
      el.currentTime = 0;
      const playPromise = el.play();
      if (playPromise && typeof playPromise.catch === 'function') {
        playPromise.catch(() => cleanup(false));
      }
    } catch {
      cleanup(false);
    }
  });
}

async function playAudioFile(url: string, runToken: number): Promise<boolean> {
  const okViaWebAudio = await playAudioViaWebAudio(url, runToken);
  if (okViaWebAudio || runToken !== currentRunToken) {
    return okViaWebAudio;
  }
  return playAudioViaHtmlElement(url, runToken);
}

function speakWithWebSpeech(text: string, runToken: number): Promise<boolean> {
  return new Promise((resolve) => {
    if (
      typeof window === 'undefined' ||
      !('speechSynthesis' in window) ||
      typeof SpeechSynthesisUtterance === 'undefined' ||
      runToken !== currentRunToken
    ) {
      resolve(false);
      return;
    }

    try {
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = 'zh-CN';
      utterance.rate = 0.96;
      utterance.pitch = 0.92;
      utterance.volume = currentVolume;

      const voices = window.speechSynthesis.getVoices();
      const zhVoice =
        voices.find((v) => v.lang.toLowerCase().startsWith('zh-cn')) ??
        voices.find((v) => v.lang.toLowerCase().startsWith('zh'));
      if (zhVoice) {
        utterance.voice = zhVoice;
      }

      let settled = false;
      let fallbackTimer: number | null = null;
      const finish = (ok: boolean) => {
        if (settled) return;
        settled = true;
        if (fallbackTimer !== null) {
          window.clearTimeout(fallbackTimer);
          fallbackTimer = null;
        }
        resolve(ok);
      };

      utterance.onend = () => finish(true);
      utterance.onerror = () => finish(false);
      window.speechSynthesis.speak(utterance);

      // 防止个别移动端浏览器 speechSynthesis onend 永不触发导致卡死
      fallbackTimer = window.setTimeout(() => finish(true), Math.max(4000, text.length * 420));
    } catch {
      resolve(false);
    }
  });
}

/**
 * 顺序播报语音队列；每次调用自动打断前一条未播完的语音，杜绝叠音
 */
export async function playVoiceSequence(
  items: readonly VoiceQueueItem[],
  gapMs = 220
): Promise<void> {
  if (items.length === 0) return;

  stopVoicePlayback();
  const runToken = currentRunToken;
  notifySpeaking(true);

  try {
    for (let i = 0; i < items.length; i += 1) {
      if (runToken !== currentRunToken) return;
      const item = items[i];
      if (!item) continue;

      let played = false;
      if (item.src) {
        played = await playAudioFile(item.src, runToken);
      }
      if (!played && runToken === currentRunToken && item.text.trim()) {
        await speakWithWebSpeech(item.text, runToken);
      }

      if (i < items.length - 1 && runToken === currentRunToken) {
        const alive = await waitMs(gapMs, runToken);
        if (!alive) return;
      }
    }
  } finally {
    if (runToken === currentRunToken) {
      notifySpeaking(false);
    }
  }
}

export type AmbientBedPreset = 'subway' | 'blizzard' | 'wasteland';

interface ActiveAmbientBed {
  preset: AmbientBedPreset;
  source: AudioBufferSourceNode;
  gain: GainNode;
  baseVolume: number;
}

let activeAmbientBed: ActiveAmbientBed | null = null;

/** 启动低音量程序化环境白噪音氛围轨道（仅公放设备使用，支持语音播报 Ducking） */
export function startAmbientBed(preset: AmbientBedPreset, baseVolume = 0.12): void {
  if (activeAmbientBed?.preset === preset) return;
  stopAmbientBed();

  const ctx = getAudioContext();
  if (!ctx) return;

  try {
    const sampleRate = ctx.sampleRate || 44100;
    const bufferLength = sampleRate * 2;
    const buffer = ctx.createBuffer(1, bufferLength, sampleRate);
    const data = buffer.getChannelData(0);
    let lastOut = 0;
    for (let i = 0; i < bufferLength; i += 1) {
      const white = Math.random() * 2 - 1;
      // 柔和布朗/粉红滤波，避免刺耳高频噪声
      lastOut = (lastOut + 0.04 * white) / 1.04;
      data[i] = lastOut * 2.4;
    }

    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.loop = true;

    const filter = ctx.createBiquadFilter();
    if (preset === 'subway') {
      filter.type = 'lowpass';
      filter.frequency.value = 140;
    } else if (preset === 'blizzard') {
      filter.type = 'bandpass';
      filter.frequency.value = 420;
      filter.Q.value = 1.4;
    } else {
      filter.type = 'lowpass';
      filter.frequency.value = 220;
    }

    const safeVolume = Math.max(0.02, Math.min(0.25, baseVolume));
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(safeVolume, ctx.currentTime + 0.6);

    source.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    source.start();

    activeAmbientBed = { preset, source, gain, baseVolume: safeVolume };
  } catch {
    // 浏览器音频受限时静默忽略
  }
}

/** 语音播报时自动压低环境氛围音量（Ducking），结束后恢复 */
export function setAmbientDucking(ducked: boolean): void {
  if (!activeAmbientBed) return;
  const ctx = getAudioContext();
  if (!ctx) return;
  try {
    const target = ducked
      ? Math.max(0.01, activeAmbientBed.baseVolume * 0.25)
      : activeAmbientBed.baseVolume;
    activeAmbientBed.gain.gain.setTargetAtTime(target, ctx.currentTime, 0.15);
  } catch {
    // ignore
  }
}

/** 停止并释放环境白噪音氛围轨道 */
export function stopAmbientBed(): void {
  if (!activeAmbientBed) return;
  const bed = activeAmbientBed;
  activeAmbientBed = null;
  try {
    bed.source.stop();
    bed.source.disconnect();
    bed.gain.disconnect();
  } catch {
    // ignore
  }
}
