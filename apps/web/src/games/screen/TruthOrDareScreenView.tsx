import type { TruthOrDareClientState } from '@xigames/games';
import { Flame, Sparkles } from 'lucide-react';
import { LuckyWheel, type LuckyWheelItem } from '../../components/LuckyWheel';
import { UserAvatar } from '../../components/UserAvatar';
import { Badge } from '../../components/ui';
import { buildPlayerMap, ScreenBanner, ScreenStageCard } from './ScreenPrimitives';
import type { PublicScreenGameProps } from './types';

const INTENSITY_LABEL: Record<TruthOrDareClientState['effectiveIntensity'], string> = {
  mild: '暖场微醺',
  flirt: '微辣起哄',
  spicy: '熟人猛料',
  intimate: '深夜极限'
};

export function TruthOrDareScreenView({
  state,
  players
}: PublicScreenGameProps<TruthOrDareClientState>) {
  const pMap = buildPlayerMap(players);
  const selected = state.selectedPlayerId ? pMap.get(state.selectedPlayerId) : undefined;
  const wheelItems: LuckyWheelItem[] = state.wheelPlayerIds.map((pid) => {
    const p = pMap.get(pid);
    return {
      id: pid,
      label: p?.name ?? '玩家',
      avatar: p?.avatar ?? '🦊',
      userId: p?.userId
    };
  });

  return (
    <div className="space-y-5">
      <ScreenBanner
        badge={`真心话大冒险 · 第 ${state.roundNumber} 轮 · ${INTENSITY_LABEL[state.effectiveIntensity]}`}
        title={
          state.stage === 'idle'
            ? '准备转动命运转盘'
            : state.stage === 'choosing'
              ? `抽中 ${selected?.name ?? '玩家'}！选择真心话还是大冒险？`
              : `${selected?.name ?? '玩家'} 的${state.currentChoice === 'dare' ? '大冒险' : '真心话'}挑战`
        }
        subtitle={`本圈进度：${state.coveredCount} / ${Math.max(1, state.wheelPlayerIds.length)} 人`}
      />

      {state.stage === 'idle' || state.stage === 'choosing' ? (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,0.85fr)] lg:items-center">
          <ScreenStageCard glow className="flex flex-col items-center justify-center py-6">
            <div className="w-full max-w-md">
              <LuckyWheel
                items={wheelItems}
                spinSeq={state.spinSeq}
                targetIndex={state.selectedPlayerIndex}
                canSpin={false}
                centerLabel={state.stage === 'choosing' ? '中奖' : '待转'}
              />
            </div>
          </ScreenStageCard>

          <ScreenStageCard className="flex flex-col items-center justify-center py-10 text-center space-y-4">
            {selected ? (
              <>
                <UserAvatar
                  userId={selected.userId}
                  avatar={selected.avatar}
                  alt={selected.name}
                  className="h-24 w-24 rounded-full text-5xl"
                />
                <div className="text-3xl sm:text-4xl" style={{ color: 'var(--accent-gold)' }}>
                  {selected.name}
                </div>
                <p className="text-lg" style={{ color: 'var(--text-secondary)' }}>
                  全桌起哄！等待 {selected.name} 在手机上选择真心话或大冒险
                </p>
              </>
            ) : (
              <>
                <Sparkles className="h-12 w-12" style={{ color: 'var(--accent-gold)' }} />
                <div className="text-2xl" style={{ color: 'var(--text-primary)' }}>
                  等待房主转动转盘点名
                </div>
              </>
            )}
          </ScreenStageCard>
        </div>
      ) : (
        <ScreenStageCard glow className="py-10 text-center space-y-6">
          {selected && (
            <div className="flex items-center justify-center gap-3">
              <UserAvatar
                userId={selected.userId}
                avatar={selected.avatar}
                alt={selected.name}
                className="h-14 w-14 rounded-full text-3xl"
              />
              <div className="text-left">
                <div className="text-2xl" style={{ color: 'var(--text-primary)' }}>
                  {selected.name}
                </div>
                <Badge
                  tone={state.currentChoice === 'dare' ? 'danger' : 'gold'}
                  className="text-sm"
                >
                  <Flame className="h-3.5 w-3.5" />
                  <span>{state.currentChoice === 'dare' ? '大冒险' : '真心话'}</span>
                </Badge>
              </div>
            </div>
          )}

          <div
            className="mx-auto max-w-4xl text-3xl sm:text-4xl xl:text-5xl leading-snug"
            style={{ color: 'var(--text-primary)' }}
          >
            {state.currentPrompt?.text ?? '题目生成中，马上揭晓...'}
          </div>

          {state.activeSkipPenalty && (
            <div
              className="mx-auto max-w-2xl rounded-2xl border px-6 py-4 text-left space-y-1"
              style={{
                borderColor: 'var(--accent-danger)',
                background: 'color-mix(in srgb, var(--accent-danger) 12%, var(--bg-elevated))'
              }}
            >
              <Badge tone="danger">放弃挑战 · 触发酒局惩罚</Badge>
              <div className="text-xl" style={{ color: 'var(--text-primary)' }}>
                {state.activeSkipPenalty.text}
              </div>
            </div>
          )}
        </ScreenStageCard>
      )}
    </div>
  );
}
