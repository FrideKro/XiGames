import { ONUW_ROLE_META, type OneNightWerewolfClientState } from '@xigames/games';
import { useEffect, useRef } from 'react';
import { Moon, Sparkles, Sun, Vote } from 'lucide-react';
import { Badge } from '../../components/ui';
import { preloadVoiceUrls } from '../../lib/audioEngine';
import { useAudioStore } from '../../stores/audioStore';
import { getOnuwPreloadUrls, ONUW_ROLE_WAKE_CLIPS, ONUW_VOICE_CLIPS } from '../onuw/onuwVoice';
import {
  ScreenBanner,
  ScreenPlayerChip,
  ScreenProgressPills,
  ScreenStageCard
} from './ScreenPrimitives';
import type { PublicScreenGameProps } from './types';

export function OneNightWerewolfScreenView({
  state,
  players
}: PublicScreenGameProps<OneNightWerewolfClientState>) {
  const lastStageRef = useRef<string | null>(null);
  const lastNightStepRef = useRef<number>(-1);

  // 预加载一夜狼语音包，确保公屏播报零卡顿
  useEffect(() => {
    preloadVoiceUrls(getOnuwPreloadUrls(state.nightProgress.steps));
  }, [state.nightProgress.steps]);

  // 公屏自动接管一夜狼语音法官播报
  useEffect(() => {
    const store = useAudioStore.getState();
    if (lastStageRef.current !== state.stage) {
      lastStageRef.current = state.stage;
      lastNightStepRef.current = -1;
      if (state.stage === 'night') {
        store.playSfx('night-fall');
        const firstRole = state.nightProgress.currentStepRole;
        store.speak(
          firstRole
            ? [ONUW_VOICE_CLIPS.nightStart, ONUW_ROLE_WAKE_CLIPS[firstRole]]
            : [ONUW_VOICE_CLIPS.nightStart],
          320
        );
        lastNightStepRef.current = state.nightProgress.currentStepIndex;
      } else if (state.stage === 'discussion') {
        store.playSfx('day-break');
        store.speak([ONUW_VOICE_CLIPS.dayBreak]);
      } else if (state.stage === 'voting') {
        store.playSfx('vote-start');
        store.speak([ONUW_VOICE_CLIPS.votingStart]);
      } else if (state.stage === 'finished') {
        store.playSfx('reveal');
        store.speak([ONUW_VOICE_CLIPS.revealResult]);
      }
      return;
    }

    if (
      state.stage === 'night' &&
      state.nightProgress.currentStepIndex !== lastNightStepRef.current
    ) {
      lastNightStepRef.current = state.nightProgress.currentStepIndex;
      const role = state.nightProgress.currentStepRole;
      if (role) {
        store.playSfx('step-chime');
        store.speak([ONUW_VOICE_CLIPS.nightClose, ONUW_ROLE_WAKE_CLIPS[role]], 240);
      }
    }
  }, [state.stage, state.nightProgress.currentStepIndex, state.nightProgress.currentStepRole]);

  useEffect(() => {
    return () => {
      useAudioStore.getState().stopVoice();
    };
  }, []);

  const currentRole = state.nightProgress.currentStepRole;
  const currentRoleMeta = currentRole ? ONUW_ROLE_META[currentRole] : null;

  return (
    <div className="space-y-5">
      <ScreenBanner
        badge="一夜终极狼人杀 · 语音法官公屏"
        title={
          state.stage === 'role-reveal'
            ? '身份已发牌 · 准备入夜'
            : state.stage === 'night'
              ? `天黑请闭眼 · ${currentRoleMeta?.name ?? '夜晚行动中'}`
              : state.stage === 'discussion'
                ? '天亮了 · 自由讨论与对跳'
                : state.stage === 'voting'
                  ? '全员秘密投票处决'
                  : '终局复盘与真相揭晓'
        }
        subtitle={
          state.stage === 'night'
            ? '公屏语音法官播报中，请闭眼按口令在手机上静默操作'
            : state.stage === 'finished' && state.revealedSummary
              ? state.revealedSummary.winReason
              : `本局牌池：${state.deckRoles.map((r) => ONUW_ROLE_META[r].name).join(' / ')}`
        }
        endsAt={
          state.stage === 'night'
            ? state.nightProgress.stepEndsAt
            : state.stage === 'discussion'
              ? state.discussionEndsAt
              : null
        }
        tone={state.stage === 'night' ? 'primary' : 'gold'}
      />

      {state.stage === 'role-reveal' && (
        <ScreenStageCard glow>
          <ScreenProgressPills
            players={players}
            doneIds={state.readyForNightIds}
            label="已查看底牌并准备入夜"
          />
        </ScreenStageCard>
      )}

      {state.stage === 'night' && (
        <ScreenStageCard glow className="py-12 text-center space-y-5">
          <Moon className="mx-auto h-16 w-16" style={{ color: 'var(--accent-gold)' }} />
          <div className="text-3xl sm:text-5xl" style={{ color: 'var(--text-primary)' }}>
            {currentRoleMeta ? `${currentRoleMeta.name} 请睁眼` : '月黑风高，请闭眼...'}
          </div>
          {currentRole && (
            <p
              className="mx-auto max-w-3xl text-lg sm:text-2xl"
              style={{ color: 'var(--text-secondary)' }}
            >
              {ONUW_ROLE_WAKE_CLIPS[currentRole].text}
            </p>
          )}
          <div className="flex flex-wrap justify-center gap-2 pt-2">
            {state.nightProgress.steps.map((stepRole, idx) => (
              <Badge
                key={`${stepRole}-${idx}`}
                tone={
                  idx === state.nightProgress.currentStepIndex
                    ? 'gold'
                    : idx < state.nightProgress.currentStepIndex
                      ? 'success'
                      : 'neutral'
                }
                className="px-3.5 py-1 text-sm"
              >
                {ONUW_ROLE_META[stepRole].name}
              </Badge>
            ))}
          </div>
        </ScreenStageCard>
      )}

      {state.stage === 'discussion' && (
        <ScreenStageCard glow className="space-y-4">
          <div className="flex items-center justify-between">
            <div
              className="flex items-center gap-2 text-xl"
              style={{ color: 'var(--text-primary)' }}
            >
              <Sun className="h-5 w-5" style={{ color: 'var(--accent-gold)' }} />
              <span>白天身份宣称墙</span>
            </div>
            <Badge tone="neutral">
              已准备投票 {state.voteReadyPlayerIds.length} / {players.length}
            </Badge>
          </div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
            {players.map((p) => {
              const claim = state.claimsByPlayer[p.id];
              const claimName = claim
                ? claim in ONUW_ROLE_META
                  ? `宣称：${ONUW_ROLE_META[claim as keyof typeof ONUW_ROLE_META].name}`
                  : `宣称：${claim}`
                : '尚未宣称身份';
              return (
                <ScreenPlayerChip
                  key={p.id}
                  player={p}
                  highlight={Boolean(claim)}
                  subtitle={claimName}
                />
              );
            })}
          </div>
        </ScreenStageCard>
      )}

      {state.stage === 'voting' && (
        <ScreenStageCard glow className="space-y-4">
          <div className="flex items-center gap-2 text-xl" style={{ color: 'var(--text-primary)' }}>
            <Vote className="h-5 w-5" style={{ color: 'var(--accent-primary)' }} />
            <span>全员秘密投票中</span>
          </div>
          <ScreenProgressPills
            players={players}
            doneIds={state.votedPlayerIds}
            label="投票提交进度"
          />
        </ScreenStageCard>
      )}

      {state.stage === 'finished' && state.revealedSummary && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
          <ScreenStageCard glow className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-2xl" style={{ color: 'var(--accent-gold)' }}>
                最终身份与处决结果
              </div>
              <Badge tone="gold" className="text-sm">
                中央底牌：
                {state.revealedSummary.currentCenterRoles
                  .map((r) => ONUW_ROLE_META[r].name)
                  .join(' · ')}
              </Badge>
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {players.map((p) => {
                const initRole = state.revealedSummary!.initialRoles[p.id];
                const finalRole = state.revealedSummary!.currentRoles[p.id];
                const eliminated = state.revealedSummary!.eliminatedPlayerIds.includes(p.id);
                const winner = state.revealedSummary!.winnerPlayerIds.includes(p.id);
                return (
                  <ScreenPlayerChip
                    key={p.id}
                    player={p}
                    highlight={winner}
                    dimmed={eliminated}
                    subtitle={
                      initRole && finalRole
                        ? initRole === finalRole
                          ? `身份：${ONUW_ROLE_META[finalRole].name}`
                          : `${ONUW_ROLE_META[initRole].name} → ${ONUW_ROLE_META[finalRole].name}`
                        : ''
                    }
                    badge={
                      eliminated ? (
                        <Badge tone="danger">被放逐</Badge>
                      ) : winner ? (
                        <Badge tone="gold">胜出</Badge>
                      ) : null
                    }
                  />
                );
              })}
            </div>
          </ScreenStageCard>

          <ScreenStageCard className="space-y-3">
            <div
              className="flex items-center gap-2 text-xl"
              style={{ color: 'var(--text-primary)' }}
            >
              <Sparkles className="h-5 w-5" style={{ color: 'var(--accent-gold)' }} />
              <span>夜晚复盘战报</span>
            </div>
            {state.revealedSummary.aiRecap.text ? (
              <p
                className="whitespace-pre-wrap text-base leading-relaxed"
                style={{ color: 'var(--text-secondary)' }}
              >
                {state.revealedSummary.aiRecap.text}
              </p>
            ) : (
              <p className="text-base" style={{ color: 'var(--text-muted)' }}>
                {state.revealedSummary.aiRecap.status === 'generating'
                  ? 'AI 法官正在撰写爆笑复盘战报...'
                  : '本局复盘已就绪'}
              </p>
            )}
          </ScreenStageCard>
        </div>
      )}
    </div>
  );
}
