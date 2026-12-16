import { useState, type FormEvent } from 'react';
import { Flame, MessageCircleQuestion, Plus, Trash2, WineOff } from 'lucide-react';
import type { RoomPublicSnapshot } from '@xigames/shared';
import {
  PENALTY_CATEGORY_LABELS,
  type ActivePenaltyDraw,
  type PenaltyCategory,
  type PenaltyIntensity,
  type ToolboxPenaltyHistoryItem
} from '@xigames/games';
import { PenaltyDrawCard } from '../../components/PenaltyDrawCard';
import { UserAvatar } from '../../components/UserAvatar';

interface PenaltyPoolPanelProps {
  activePenalty: ActivePenaltyDraw | null | undefined;
  customPenalties: string[];
  penaltyNonAlcohol: boolean;
  penaltyCategory: PenaltyCategory | 'all';
  penaltyMaxIntensity: PenaltyIntensity;
  penaltyHistory: ToolboxPenaltyHistoryItem[];
  usedPenaltyCount: number;
  players: RoomPublicSnapshot['players'];
  canMutate: boolean;
  onAction: (type: string, payload?: unknown) => Promise<boolean>;
}

const CATEGORIES: Array<{ value: PenaltyCategory | 'all'; label: string }> = [
  { value: 'all', label: '全部' },
  { value: 'drinking', label: PENALTY_CATEGORY_LABELS.drinking },
  { value: 'roast', label: PENALTY_CATEGORY_LABELS.roast },
  { value: 'romance', label: PENALTY_CATEGORY_LABELS.romance },
  { value: 'couple', label: PENALTY_CATEGORY_LABELS.couple },
  { value: 'late_night', label: PENALTY_CATEGORY_LABELS.late_night },
  { value: 'custom', label: PENALTY_CATEGORY_LABELS.custom }
];

const INTENSITY_OPTIONS: Array<{ value: PenaltyIntensity; label: string }> = [
  { value: 1, label: '1档微醺' },
  { value: 2, label: '2档熟人' },
  { value: 3, label: '3档辛辣' },
  { value: 4, label: '4档深夜' }
];

export function PenaltyPoolPanel({
  activePenalty,
  customPenalties,
  penaltyNonAlcohol,
  penaltyCategory,
  penaltyMaxIntensity,
  penaltyHistory,
  usedPenaltyCount,
  players,
  canMutate,
  onAction
}: PenaltyPoolPanelProps) {
  const [busy, setBusy] = useState(false);
  const [targetPlayerId, setTargetPlayerId] = useState('');
  const [customDraft, setCustomDraft] = useState('');

  const run = async (type: string, payload?: unknown) => {
    if (busy || !canMutate) return false;
    setBusy(true);
    try {
      return await onAction(type, payload);
    } finally {
      setBusy(false);
    }
  };

  const handleAddCustom = async (e: FormEvent) => {
    e.preventDefault();
    const text = customDraft.trim();
    if (!text) return;
    const ok = await run('add-custom-penalty', { text });
    if (ok) setCustomDraft('');
  };

  return (
    <section className="cyber-card-glow rounded-3xl p-4 xs:p-5 short-landscape:rounded-2xl short-landscape:p-4 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-base" style={{ color: 'var(--text-primary)' }}>
          <Flame className="h-4 w-4 shrink-0" style={{ color: 'var(--accent-gold)' }} />
          <span>统一惩罚池</span>
        </div>
        <span className="text-xs" style={{ color: 'var(--text-muted)' }}>
          本场已抽 {usedPenaltyCount} 条 · 换游戏自动防重
        </span>
      </div>

      {/* 筛选条件与非饮酒开关 */}
      <div className="space-y-2.5">
        <div className="flex flex-wrap gap-1.5">
          {CATEGORIES.map((cat) => {
            const active = penaltyCategory === cat.value;
            return (
              <button
                key={cat.value}
                type="button"
                disabled={!canMutate || busy}
                onClick={() => void run('set-penalty-filter', { category: cat.value })}
                className="rounded-lg border px-2.5 py-1 text-xs transition disabled:opacity-50"
                style={{
                  borderColor: active ? 'var(--accent-primary)' : 'var(--border-subtle)',
                  background: active ? 'var(--accent-primary)' : 'transparent',
                  color: active ? 'var(--text-inverse)' : 'var(--text-muted)'
                }}
              >
                {cat.label}
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap gap-1.5">
            {INTENSITY_OPTIONS.map((opt) => {
              const active = penaltyMaxIntensity === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  disabled={!canMutate || busy}
                  onClick={() => void run('set-penalty-filter', { maxIntensity: opt.value })}
                  className="rounded-lg border px-2.5 py-1 text-xs transition disabled:opacity-50"
                  style={{
                    borderColor: active ? 'var(--accent-gold)' : 'var(--border-subtle)',
                    background: active ? 'var(--bg-elevated)' : 'transparent',
                    color: active ? 'var(--accent-gold)' : 'var(--text-muted)'
                  }}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            disabled={!canMutate || busy}
            onClick={() =>
              void run('toggle-penalty-nonalcohol', { nonAlcohol: !penaltyNonAlcohol })
            }
            className="inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs transition disabled:opacity-50"
            style={{
              borderColor: penaltyNonAlcohol ? 'var(--accent-success)' : 'var(--border-subtle)',
              color: penaltyNonAlcohol ? 'var(--accent-success)' : 'var(--text-muted)'
            }}
          >
            <WineOff className="h-3.5 w-3.5" />
            <span>{penaltyNonAlcohol ? '非饮酒模式：开' : '非饮酒模式'}</span>
          </button>
        </div>
      </div>

      {/* 当前抽中的惩罚卡 */}
      {activePenalty ? (
        <PenaltyDrawCard
          penalty={activePenalty}
          nonAlcohol={penaltyNonAlcohol}
          canAct={canMutate}
          busy={busy}
          onReroll={() => void run('reroll-penalty', { triggerKey: activePenalty.triggerKey })}
          onDrawTruth={() =>
            void run('draw-penalty-truth', { triggerKey: activePenalty.triggerKey })
          }
          onToggleNonAlcohol={() =>
            void run('toggle-penalty-nonalcohol', { nonAlcohol: !penaltyNonAlcohol })
          }
          onConfirm={() =>
            void run('resolve-penalty', { triggerKey: activePenalty.triggerKey, skipped: false })
          }
          onSkip={() =>
            void run('resolve-penalty', { triggerKey: activePenalty.triggerKey, skipped: true })
          }
        />
      ) : (
        <div className="space-y-2.5">
          {players.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5 text-xs">
              <span style={{ color: 'var(--text-muted)' }}>指定对象（可选）：</span>
              <button
                type="button"
                onClick={() => setTargetPlayerId('')}
                className="rounded-lg border px-2 py-1 transition"
                style={{
                  borderColor: !targetPlayerId ? 'var(--accent-primary)' : 'var(--border-subtle)',
                  color: !targetPlayerId ? 'var(--text-primary)' : 'var(--text-muted)'
                }}
              >
                不限
              </button>
              {players.map((pl) => (
                <button
                  key={pl.id}
                  type="button"
                  onClick={() => setTargetPlayerId(pl.id)}
                  className="inline-flex items-center gap-1 rounded-lg border px-2 py-1 transition"
                  style={{
                    borderColor:
                      targetPlayerId === pl.id ? 'var(--accent-primary)' : 'var(--border-subtle)',
                    color: targetPlayerId === pl.id ? 'var(--text-primary)' : 'var(--text-muted)'
                  }}
                >
                  <UserAvatar
                    avatar={pl.avatar}
                    userId={pl.userId}
                    alt={pl.name}
                    inline
                    className="h-4 w-4 rounded-full text-xs"
                  />
                  <span>{pl.name}</span>
                </button>
              ))}
            </div>
          )}

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={!canMutate || busy}
              onClick={() =>
                void run('draw-penalty', {
                  targetPlayerId: targetPlayerId || undefined
                })
              }
              className="flex min-h-11 flex-1 min-w-[140px] items-center justify-center gap-1.5 rounded-2xl px-4 py-2.5 text-sm transition active:scale-98 disabled:opacity-50"
              style={{ background: 'var(--accent-primary)', color: 'var(--text-inverse)' }}
            >
              <Flame className="h-4 w-4" />
              <span>抽一条惩罚</span>
            </button>
            <button
              type="button"
              disabled={!canMutate || busy}
              onClick={() => void run('draw-penalty-truth')}
              className="flex min-h-11 items-center justify-center gap-1.5 rounded-2xl border px-4 py-2.5 text-sm transition active:scale-98 disabled:opacity-50"
              style={{ borderColor: 'var(--border-subtle)', color: 'var(--accent-secondary)' }}
            >
              <MessageCircleQuestion className="h-4 w-4" />
              <span>抽真心话</span>
            </button>
          </div>
        </div>
      )}

      {/* 房主自定义惩罚池 */}
      <div className="border-t pt-3 space-y-2.5" style={{ borderColor: 'var(--border-subtle)' }}>
        <div className="flex items-center justify-between gap-2 text-xs">
          <span style={{ color: 'var(--text-secondary)' }}>
            本场自定义惩罚（{customPenalties.length}/30）
          </span>
          <span style={{ color: 'var(--text-muted)' }}>仅本房有效，不进入公开题库与战报</span>
        </div>

        {canMutate && (
          <form onSubmit={(e) => void handleAddCustom(e)} className="flex gap-2">
            <input
              type="text"
              maxLength={80}
              disabled={busy}
              value={customDraft}
              onChange={(e) => setCustomDraft(e.target.value)}
              placeholder="输入一条熟人专属惩罚..."
              className="cyber-input flex-1 rounded-xl px-3 py-2 text-sm"
            />
            <button
              type="submit"
              disabled={busy || !customDraft.trim()}
              className="inline-flex min-h-10 items-center gap-1 rounded-xl px-3.5 text-xs transition disabled:opacity-50"
              style={{ background: 'var(--accent-primary)', color: 'var(--text-inverse)' }}
            >
              <Plus className="h-3.5 w-3.5" />
              <span>添加</span>
            </button>
          </form>
        )}

        {customPenalties.length > 0 && (
          <div className="space-y-1.5">
            {customPenalties.map((item) => (
              <div
                key={item}
                className="flex items-center justify-between gap-2 rounded-xl px-3 py-2 text-xs"
                style={{ background: 'var(--bg-elevated)' }}
              >
                <span
                  className="min-w-0 flex-1 break-words"
                  style={{ color: 'var(--text-primary)' }}
                >
                  {item}
                </span>
                {canMutate && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void run('remove-custom-penalty', { text: item })}
                    aria-label="删除自定义惩罚"
                    className="shrink-0 p-1 transition disabled:opacity-50"
                    style={{ color: 'var(--text-muted)' }}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* 最近惩罚记录 */}
      {penaltyHistory.length > 0 && (
        <div className="border-t pt-3 space-y-1.5" style={{ borderColor: 'var(--border-subtle)' }}>
          <div className="text-xs" style={{ color: 'var(--text-muted)' }}>
            本场已完成惩罚
          </div>
          {[...penaltyHistory]
            .reverse()
            .slice(0, 5)
            .map((h) => (
              <div
                key={h.id}
                className="flex items-center justify-between gap-2 rounded-xl px-3 py-1.5 text-xs"
                style={{ background: 'var(--bg-elevated)' }}
              >
                <span className="min-w-0 flex-1 truncate" style={{ color: 'var(--text-primary)' }}>
                  {h.targetPlayerName ? `【${h.targetPlayerName}】` : ''}
                  {h.text}
                </span>
              </div>
            ))}
        </div>
      )}
    </section>
  );
}
