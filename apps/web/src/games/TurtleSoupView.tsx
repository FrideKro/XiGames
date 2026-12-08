import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import {
  Award,
  CheckCircle2,
  Eye,
  HelpCircle,
  Lightbulb,
  MessageSquare,
  RotateCw,
  Send,
  Sparkles
} from 'lucide-react';
import { motion } from 'motion/react';
import type { RoomPublicSnapshot } from '@xigames/shared';
import type { TurtleSoupClientState, TurtleSoupVerdict } from '@xigames/games';

export interface ActiveStreamState {
  streamId: string;
  label?: string;
  text: string;
  status: 'start' | 'delta' | 'done';
}

export type StreamListener = (next: ActiveStreamState | null) => void;
export type StreamSubscriber = (listener: StreamListener) => () => void;

interface TurtleSoupViewProps {
  state: TurtleSoupClientState;
  players: RoomPublicSnapshot['players'];
  isAdmin: boolean;
  subscribeStream?: StreamSubscriber;
  streamState?: ActiveStreamState | null;
  onAction: (type: string, payload?: unknown) => Promise<boolean>;
  onRestart: () => void;
}

const GENRE_LABELS: Record<TurtleSoupClientState['genre'], string> = {
  classic: '本格推理',
  urban: '都市日常',
  thriller: '微恐脑洞',
  comedy: '搞笑反转'
};

function verdictBadge(verdict: TurtleSoupVerdict) {
  switch (verdict) {
    case 'yes':
      return { text: '是', color: 'var(--accent-success)' };
    case 'no':
      return { text: '否', color: 'var(--accent-danger)' };
    case 'partial':
      return { text: '部分正确', color: 'var(--accent-gold)' };
    case 'irrelevant':
      return { text: '无关', color: 'var(--text-muted)' };
  }
}

function TurtleSoupStreamBanner({
  subscribeStream,
  fallbackStreamState,
  showEmptyPlaceholder = false,
  onStreamUpdate
}: {
  subscribeStream?: StreamSubscriber;
  fallbackStreamState?: ActiveStreamState | null;
  showEmptyPlaceholder?: boolean;
  onStreamUpdate?: () => void;
}) {
  const [liveStream, setLiveStream] = useState<ActiveStreamState | null>(
    fallbackStreamState ?? null
  );

  useEffect(() => {
    if (subscribeStream) {
      return subscribeStream(setLiveStream);
    }
    setLiveStream(fallbackStreamState ?? null);
    return undefined;
  }, [subscribeStream, fallbackStreamState]);

  const activeStream = subscribeStream ? liveStream : (fallbackStreamState ?? null);

  useEffect(() => {
    if (activeStream) {
      onStreamUpdate?.();
    }
  }, [activeStream, onStreamUpdate]);

  if (activeStream && activeStream.status !== 'done') {
    return (
      <div
        className="rounded-2xl border p-3 text-sm space-y-1.5"
        style={{ borderColor: 'var(--accent-primary)', background: 'var(--bg-elevated)' }}
      >
        <div>{activeStream.label}</div>
        <div style={{ color: 'var(--accent-primary)' }}>
          AI 裁判：{activeStream.text || '思考判定中...'}
        </div>
      </div>
    );
  }

  if (showEmptyPlaceholder) {
    return (
      <div
        className="rounded-2xl border border-dashed py-6 text-center text-sm"
        style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-muted)' }}
      >
        还没有人提问，在下方输入只能回答「是/否/无关」的问题开始推理吧！
      </div>
    );
  }

  return null;
}

export function TurtleSoupView({
  state,
  players,
  isAdmin,
  subscribeStream,
  streamState,
  onAction,
  onRestart
}: TurtleSoupViewProps) {
  const [tab, setTab] = useState<'ask' | 'guess'>('ask');
  const [inputText, setInputText] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const qaListRef = useRef<HTMLDivElement | null>(null);

  const playerMap = new Map(players.map((p) => [p.id, p]));
  const isInvestigating = state.stage === 'investigating';
  const solver = state.solvedByPlayerId ? playerMap.get(state.solvedByPlayerId) : undefined;

  const scrollQaToBottom = useCallback(() => {
    const el = qaListRef.current;
    if (el) {
      el.scrollTop = el.scrollHeight;
    }
  }, []);

  useEffect(() => {
    scrollQaToBottom();
  }, [scrollQaToBottom, state.qaLog.length]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const trimmed = inputText.trim();
    if (!trimmed || submitting) return;
    setSubmitting(true);
    try {
      const ok =
        tab === 'ask'
          ? await onAction('ask-question', { question: trimmed })
          : await onAction('submit-guess', { guess: trimmed });
      if (ok) {
        setInputText('');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="grid grid-cols-1 gap-4 short-landscape:grid-cols-[minmax(0,0.92fr)_minmax(0,1.18fr)] short-landscape:gap-3 short-landscape:items-start lg:grid-cols-[minmax(0,0.95fr)_minmax(0,1.15fr)] lg:items-start">
      <div className="space-y-4 short-landscape:space-y-3 lg:sticky lg:top-4">
        {/* 汤面主卡 */}
        <div className="cyber-card-glow rounded-3xl p-4 xs:p-5 short-landscape:rounded-2xl short-landscape:p-3.5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span
                className="rounded-lg px-2 py-0.5 text-xs"
                style={{
                  background: 'color-mix(in srgb, var(--accent-primary) 16%, transparent)',
                  color: 'var(--accent-primary)'
                }}
              >
                {GENRE_LABELS[state.genre]}
              </span>
              <h2 className="text-base">{state.title}</h2>
            </div>

            <span
              className="inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs"
              style={{ borderColor: 'var(--border-subtle)', color: 'var(--accent-gold)' }}
            >
              <Lightbulb className="h-3 w-3" />
              <span>剩余提示：{state.remainingHints}</span>
            </span>
          </div>

          <p
            className="rounded-2xl border p-4 text-sm leading-relaxed"
            style={{ borderColor: 'var(--border-subtle)', background: 'var(--bg-elevated)' }}
          >
            {state.surface}
          </p>

          {isAdmin && isInvestigating && (
            <div className="flex flex-wrap gap-2 pt-1">
              <button
                type="button"
                disabled={state.remainingHints <= 0}
                onClick={() => void onAction('use-hint')}
                className="inline-flex min-h-10 short-landscape:min-h-9 items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs transition active:scale-95 disabled:opacity-45"
                style={{ borderColor: 'var(--border-subtle)', background: 'var(--bg-elevated)' }}
              >
                <Lightbulb className="h-3.5 w-3.5" style={{ color: 'var(--accent-gold)' }} />
                <span>释放 AI 提示 ({state.remainingHints})</span>
              </button>

              <button
                type="button"
                onClick={() => void onAction('reveal-truth')}
                className="inline-flex min-h-10 short-landscape:min-h-9 items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs transition active:scale-95"
                style={{ borderColor: 'var(--border-subtle)', background: 'var(--bg-elevated)' }}
              >
                <Eye className="h-3.5 w-3.5" style={{ color: 'var(--accent-secondary)' }} />
                <span>放弃并揭晓汤底</span>
              </button>
            </div>
          )}
        </div>

        {/* 关键线索板 */}
        {(state.confirmedClues.length > 0 || state.revealedHints.length > 0) && (
          <div className="cyber-card rounded-3xl p-4 space-y-2.5">
            <div
              className="flex items-center gap-1.5 text-xs uppercase tracking-wider"
              style={{ color: 'var(--accent-gold)' }}
            >
              <Sparkles className="h-3.5 w-3.5" />
              <span>关键线索板</span>
            </div>
            <div className="space-y-1.5">
              {state.confirmedClues.map((clue, idx) => (
                <div
                  key={`clue-${idx}`}
                  className="flex items-start gap-2 rounded-xl border px-3 py-2 text-sm"
                  style={{ borderColor: 'var(--border-subtle)', background: 'var(--bg-elevated)' }}
                >
                  <CheckCircle2
                    className="mt-0.5 h-3.5 w-3.5 shrink-0"
                    style={{ color: 'var(--accent-success)' }}
                  />
                  <span>{clue}</span>
                </div>
              ))}
              {state.revealedHints.map((hint, idx) => (
                <div
                  key={`hint-${idx}`}
                  className="flex items-start gap-2 rounded-xl border px-3 py-2 text-sm"
                  style={{ borderColor: 'var(--accent-gold)', background: 'var(--bg-elevated)' }}
                >
                  <Lightbulb
                    className="mt-0.5 h-3.5 w-3.5 shrink-0"
                    style={{ color: 'var(--accent-gold)' }}
                  />
                  <span>[提示] {hint}</span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* 汤底揭晓区 */}
        {state.revealedTruth && (
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            className="cyber-card-glow rounded-3xl p-5 space-y-4"
          >
            <div className="flex items-center gap-2">
              <Award className="h-5 w-5" style={{ color: 'var(--accent-gold)' }} />
              <div>
                <div
                  className="text-xs uppercase tracking-wider"
                  style={{ color: 'var(--accent-primary)' }}
                >
                  {state.stage === 'solved' ? '成功还原汤底！' : '真相已揭晓'}
                </div>
                {solver && (
                  <div className="text-xs" style={{ color: 'var(--text-muted)' }}>
                    由 {solver.avatar} {solver.name} 破解核心真相
                  </div>
                )}
              </div>
            </div>

            <div
              className="rounded-2xl border p-4 text-sm leading-relaxed"
              style={{ borderColor: 'var(--accent-gold)', background: 'var(--bg-elevated)' }}
            >
              {state.revealedTruth.truth}
            </div>

            {state.revealedTruth.keyClues.length > 0 && (
              <div className="space-y-1.5">
                <div className="text-xs" style={{ color: 'var(--text-muted)' }}>
                  完整关键推理链
                </div>
                {state.revealedTruth.keyClues.map((c, idx) => (
                  <div key={idx} className="text-sm" style={{ color: 'var(--text-primary)' }}>
                    {idx + 1}. {c}
                  </div>
                ))}
              </div>
            )}

            {isAdmin && (
              <button
                type="button"
                onClick={onRestart}
                className="flex min-h-12 short-landscape:min-h-10 w-full items-center justify-center gap-2 rounded-2xl py-3 text-sm transition active:scale-98"
                style={{ background: 'var(--accent-primary)', color: 'var(--text-inverse)' }}
              >
                <RotateCw className="h-4 w-4" />
                <span>换一碗新汤（再来一局）</span>
              </button>
            )}
          </motion.div>
        )}
      </div>

      <div className="space-y-4 short-landscape:space-y-3">
        {/* 问答记录与实时流式输出 */}
        <div className="cyber-card rounded-3xl p-4 short-landscape:rounded-2xl short-landscape:p-3.5 space-y-3">
          <div className="flex items-center justify-between">
            <div
              className="flex items-center gap-1.5 text-xs uppercase tracking-wider"
              style={{ color: 'var(--text-muted)' }}
            >
              <MessageSquare className="h-3.5 w-3.5" />
              <span>推理问答记录 ({state.qaLog.length})</span>
            </div>
          </div>

          {state.qaLog.length === 0 ? (
            <TurtleSoupStreamBanner
              subscribeStream={subscribeStream}
              fallbackStreamState={streamState}
              showEmptyPlaceholder
            />
          ) : (
            <div
              ref={qaListRef}
              className="max-h-[42dvh] fold:max-h-[48dvh] short-landscape:max-h-[38dvh] lg:max-h-[56dvh] space-y-2.5 overflow-y-auto pr-1 thin-scrollbar"
            >
              {state.qaLog.map((item) => {
                const asker = playerMap.get(item.playerId);
                const badge = verdictBadge(item.verdict);
                return (
                  <div
                    key={item.id}
                    className="rounded-2xl border p-3 text-sm space-y-1.5"
                    style={{
                      borderColor: 'var(--border-subtle)',
                      background: 'var(--bg-elevated)'
                    }}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span>
                        {asker?.avatar ?? '🕵️'} {asker?.name ?? '玩家'}：{item.question}
                      </span>
                      <span
                        className="shrink-0 rounded-full px-2 py-0.5 text-xs"
                        style={{
                          background: `color-mix(in srgb, ${badge.color} 18%, transparent)`,
                          color: badge.color
                        }}
                      >
                        {badge.text}
                      </span>
                    </div>
                    <div style={{ color: 'var(--text-muted)' }}>AI 裁判：{item.reply}</div>
                  </div>
                );
              })}

              <TurtleSoupStreamBanner
                subscribeStream={subscribeStream}
                fallbackStreamState={streamState}
                onStreamUpdate={scrollQaToBottom}
              />
            </div>
          )}

          {state.guessLog.length > 0 && (
            <div
              className="border-t pt-3 space-y-2"
              style={{ borderColor: 'var(--border-subtle)' }}
            >
              <div className="text-xs" style={{ color: 'var(--text-muted)' }}>
                汤底尝试记录
              </div>
              {state.guessLog.map((g) => {
                const p = playerMap.get(g.playerId);
                return (
                  <div
                    key={g.id}
                    className="rounded-xl border p-2.5 text-xs"
                    style={{ borderColor: 'var(--border-subtle)', background: 'var(--bg-input)' }}
                  >
                    <div className="flex items-center justify-between">
                      <span>
                        {p?.avatar} {p?.name} 尝试还原
                      </span>
                      <span
                        style={{ color: g.solved ? 'var(--accent-success)' : 'var(--accent-gold)' }}
                      >
                        匹配度 {g.score}%
                      </span>
                    </div>
                    <div className="mt-1" style={{ color: 'var(--text-muted)' }}>
                      {g.feedback}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* 提问 / 还原汤底输入框 */}
        {isInvestigating && (
          <form
            onSubmit={handleSubmit}
            className="sticky bottom-2 z-20 short-landscape:static lg:static cyber-card rounded-3xl p-4 short-landscape:rounded-2xl short-landscape:p-3.5 space-y-3"
          >
            <div
              className="grid grid-cols-2 gap-2 rounded-xl p-1"
              style={{ background: 'var(--bg-input)' }}
            >
              <button
                type="button"
                onClick={() => setTab('ask')}
                className="flex min-h-10 short-landscape:min-h-9 items-center justify-center gap-1.5 rounded-lg py-2 text-sm transition"
                style={{
                  background: tab === 'ask' ? 'var(--bg-elevated)' : 'transparent',
                  color: tab === 'ask' ? 'var(--accent-primary)' : 'var(--text-muted)'
                }}
              >
                <HelpCircle className="h-3.5 w-3.5" />
                <span>问是非题</span>
              </button>
              <button
                type="button"
                onClick={() => setTab('guess')}
                className="flex min-h-10 short-landscape:min-h-9 items-center justify-center gap-1.5 rounded-lg py-2 text-sm transition"
                style={{
                  background: tab === 'guess' ? 'var(--bg-elevated)' : 'transparent',
                  color: tab === 'guess' ? 'var(--accent-gold)' : 'var(--text-muted)'
                }}
              >
                <Sparkles className="h-3.5 w-3.5" />
                <span>尝试还原汤底</span>
              </button>
            </div>

            <div className="flex gap-2">
              <input
                type="text"
                required
                maxLength={tab === 'ask' ? 120 : 300}
                value={inputText}
                onChange={(e) => setInputText(e.target.value)}
                disabled={submitting}
                placeholder={
                  tab === 'ask'
                    ? '输入只能用是/否/无关回答的问题...'
                    : '用几句话完整描述事件前因后果...'
                }
                className="cyber-input min-h-11 short-landscape:min-h-10 min-w-0 flex-1 rounded-xl px-3.5 py-2.5 text-sm"
              />
              <button
                type="submit"
                disabled={submitting || !inputText.trim()}
                className="inline-flex min-h-11 short-landscape:min-h-10 shrink-0 items-center gap-1.5 rounded-xl px-3.5 xs:px-4 py-2.5 text-sm transition active:scale-95 disabled:opacity-50"
                style={{
                  background: tab === 'ask' ? 'var(--accent-primary)' : 'var(--accent-gold)',
                  color: tab === 'ask' ? 'var(--text-inverse)' : 'var(--text-on-gold)'
                }}
              >
                <Send className="h-3.5 w-3.5" />
                <span>{submitting ? '判定中' : '发送'}</span>
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
