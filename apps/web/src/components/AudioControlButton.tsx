import { useState } from 'react';
import { Bell, Mic, Play, Volume2, VolumeX } from 'lucide-react';
import { useAudioStore } from '../stores/audioStore';
import { ModalSheet } from './ModalSheet';

interface AudioControlButtonProps {
  compactOnNarrow?: boolean;
}

export function AudioControlButton({ compactOnNarrow = false }: AudioControlButtonProps) {
  const [sheetOpen, setSheetOpen] = useState(false);

  const enabled = useAudioStore((s) => s.enabled);
  const sfxEnabled = useAudioStore((s) => s.sfxEnabled);
  const voiceEnabled = useAudioStore((s) => s.voiceEnabled);
  const volume = useAudioStore((s) => s.volume);
  const isSpeaking = useAudioStore((s) => s.isSpeaking);
  const enableAudio = useAudioStore((s) => s.enableAudio);
  const disableAudio = useAudioStore((s) => s.disableAudio);
  const setSfxEnabled = useAudioStore((s) => s.setSfxEnabled);
  const setVoiceEnabled = useAudioStore((s) => s.setVoiceEnabled);
  const setVolume = useAudioStore((s) => s.setVolume);
  const speak = useAudioStore((s) => s.speak);
  const playSfx = useAudioStore((s) => s.playSfx);

  const handlePrimaryClick = () => {
    if (!enabled) {
      enableAudio();
      return;
    }
    setSheetOpen(true);
  };

  const handleTestVoice = () => {
    if (!enabled) {
      enableAudio({ playConfirmSfx: false });
    }
    if (!voiceEnabled) {
      setVoiceEnabled(true);
    }
    playSfx('step-chime');
    speak([
      {
        src: '/audio/onuw/test-voice.mp3',
        text: '语音法官已就绪，天黑请闭眼'
      }
    ]);
  };

  return (
    <>
      <button
        type="button"
        onClick={handlePrimaryClick}
        title={enabled ? '点击调整语音与音效设置' : '点击开启本机语音播报与音效'}
        aria-label={enabled ? '本机公放已开启，点击调整声音设置' : '当前静音，点击开启声音'}
        className="inline-flex min-h-11 min-w-11 justify-center short-landscape:min-h-9 short-landscape:min-w-9 shrink-0 items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs transition hover:opacity-90 active:scale-95"
        style={{
          borderColor: enabled ? 'var(--accent-primary)' : 'var(--border-subtle)',
          background: enabled
            ? 'color-mix(in srgb, var(--accent-primary) 14%, var(--bg-elevated))'
            : 'var(--bg-elevated)',
          color: enabled ? 'var(--accent-primary)' : 'var(--text-primary)'
        }}
      >
        {enabled ? (
          <Volume2 className="h-3.5 w-3.5 shrink-0" />
        ) : (
          <VolumeX className="h-3.5 w-3.5 shrink-0" style={{ color: 'var(--text-muted)' }} />
        )}
        <span className={compactOnNarrow ? 'hidden xs:inline' : undefined}>
          {enabled ? (isSpeaking ? '播报中' : '公放中') : '静音'}
        </span>
        {enabled && isSpeaking && (
          <span
            className="h-2 w-2 rounded-full animate-pulse"
            style={{ background: 'var(--accent-gold)' }}
          />
        )}
      </button>

      <ModalSheet
        open={sheetOpen}
        onClose={() => setSheetOpen(false)}
        title="本机语音与音效设置"
        subtitle="线下聚会建议仅由一台手机（如房主端）开启公放，避免多端同时发声产生回声"
        maxWidthClass="sm:max-w-md"
        closeLabel="关闭声音设置"
      >
        <div className="space-y-4">
          <div className="space-y-2.5">
            <button
              type="button"
              onClick={() => setVoiceEnabled(!voiceEnabled)}
              className="flex w-full items-center justify-between rounded-2xl border px-4 py-3 text-left transition active:scale-99"
              style={{
                borderColor: voiceEnabled ? 'var(--accent-primary)' : 'var(--border-subtle)',
                background: 'var(--bg-elevated)'
              }}
            >
              <div className="flex items-center gap-2.5">
                <Mic
                  className="h-4 w-4 shrink-0"
                  style={{ color: voiceEnabled ? 'var(--accent-primary)' : 'var(--text-muted)' }}
                />
                <div>
                  <div className="text-sm">语音法官与阶段播报</div>
                  <div className="text-xs" style={{ color: 'var(--text-muted)' }}>
                    自动朗读《一夜终极狼人杀》夜间口令与阶段提示
                  </div>
                </div>
              </div>
              <span
                className="shrink-0 rounded-full px-2.5 py-0.5 text-xs"
                style={{
                  background: voiceEnabled
                    ? 'color-mix(in srgb, var(--accent-success) 16%, transparent)'
                    : 'var(--bg-input)',
                  color: voiceEnabled ? 'var(--accent-success)' : 'var(--text-muted)'
                }}
              >
                {voiceEnabled ? '已开启' : '已关闭'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setSfxEnabled(!sfxEnabled)}
              className="flex w-full items-center justify-between rounded-2xl border px-4 py-3 text-left transition active:scale-99"
              style={{
                borderColor: sfxEnabled ? 'var(--accent-primary)' : 'var(--border-subtle)',
                background: 'var(--bg-elevated)'
              }}
            >
              <div className="flex items-center gap-2.5">
                <Bell
                  className="h-4 w-4 shrink-0"
                  style={{ color: sfxEnabled ? 'var(--accent-gold)' : 'var(--text-muted)' }}
                />
                <div>
                  <div className="text-sm">倒计时与节点音效</div>
                  <div className="text-xs" style={{ color: 'var(--text-muted)' }}>
                    最后 5 秒倒计时滴答、开局、投票与结果揭晓音效
                  </div>
                </div>
              </div>
              <span
                className="shrink-0 rounded-full px-2.5 py-0.5 text-xs"
                style={{
                  background: sfxEnabled
                    ? 'color-mix(in srgb, var(--accent-success) 16%, transparent)'
                    : 'var(--bg-input)',
                  color: sfxEnabled ? 'var(--accent-success)' : 'var(--text-muted)'
                }}
              >
                {sfxEnabled ? '已开启' : '已关闭'}
              </span>
            </button>
          </div>

          <div
            className="rounded-2xl border px-4 py-3 space-y-2"
            style={{ borderColor: 'var(--border-subtle)', background: 'var(--bg-elevated)' }}
          >
            <div className="flex items-center justify-between text-xs">
              <span style={{ color: 'var(--text-muted)' }}>公放音量</span>
              <span className="font-mono">{Math.round(volume * 100)}%</span>
            </div>
            <input
              type="range"
              min={10}
              max={100}
              step={5}
              value={Math.round(volume * 100)}
              onChange={(e) => setVolume(Number(e.target.value) / 100)}
              aria-label="公放音量"
              className="cyber-range"
            />
          </div>

          <div className="flex flex-col gap-2 sm:flex-row">
            <button
              type="button"
              onClick={handleTestVoice}
              className="flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-2xl border px-4 py-2.5 text-sm transition active:scale-98"
              style={{
                borderColor: 'var(--border-glow)',
                background: 'var(--bg-elevated)',
                color: 'var(--accent-primary)'
              }}
            >
              <Play className="h-4 w-4" />
              <span>试听法官语音</span>
            </button>

            <button
              type="button"
              onClick={() => {
                disableAudio();
                setSheetOpen(false);
              }}
              className="flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-2xl border px-4 py-2.5 text-sm transition active:scale-98"
              style={{
                borderColor: 'var(--accent-danger)',
                background: 'color-mix(in srgb, var(--accent-danger) 12%, transparent)',
                color: 'var(--accent-danger)'
              }}
            >
              <VolumeX className="h-4 w-4" />
              <span>关闭声音（静音）</span>
            </button>
          </div>
        </div>
      </ModalSheet>
    </>
  );
}
