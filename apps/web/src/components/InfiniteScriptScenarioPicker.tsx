import { useEffect, useState } from 'react';
import { Award, BookMarked, History, Loader2, Sparkles, Trash2 } from 'lucide-react';
import {
  api,
  type InfiniteScriptMasterProfile,
  type InfiniteScriptSaveSummary,
  type InfiniteScriptScenarioSummary
} from '../lib/api';

const GENRE_OPTIONS = ['规则怪谈', '悬疑推理', '赛博求生', '搞笑荒诞'] as const;

interface InfiniteScriptScenarioPickerProps {
  selectedScenarioId: string;
  onSelectScenarioId: (scenarioId: string) => void;
  selectedSaveId?: string;
  onSelectSaveId?: (saveId: string | undefined) => void;
  currentUserId?: string | null;
}

export function InfiniteScriptScenarioPicker({
  selectedScenarioId,
  onSelectScenarioId,
  selectedSaveId,
  onSelectSaveId,
  currentUserId
}: InfiniteScriptScenarioPickerProps) {
  const [scenarios, setScenarios] = useState<InfiniteScriptScenarioSummary[]>([]);
  const [saves, setSaves] = useState<InfiniteScriptSaveSummary[]>([]);
  const [profile, setProfile] = useState<InfiniteScriptMasterProfile | null>(null);
  const [loading, setLoading] = useState(false);
  const [promptSeed, setPromptSeed] = useState('');
  const [genre, setGenre] = useState<string>(GENRE_OPTIONS[0]);
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    void Promise.allSettled([
      api.listInfiniteScriptScenarios(),
      api.listInfiniteScriptSaves(),
      api.getInfiniteScriptProfile()
    ])
      .then(([scRes, saveRes, profRes]) => {
        if (!active) return;
        if (scRes.status === 'fulfilled') setScenarios(scRes.value.scenarios);
        if (saveRes.status === 'fulfilled') setSaves(saveRes.value.saves);
        if (profRes.status === 'fulfilled') setProfile(profRes.value.profile);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const selectedCustom = scenarios.find((s) => s.id === selectedScenarioId) ?? null;

  async function handleGenerate() {
    const trimmed = promptSeed.trim();
    if (trimmed.length < 10) {
      setError('请至少输入 10 个字的脑洞主题');
      return;
    }
    setError(null);
    setGenerating(true);
    try {
      const res = await api.generateInfiniteScriptScenario({
        promptSeed: trimmed,
        genre
      });
      setScenarios((prev) => [res.scenario, ...prev.filter((item) => item.id !== res.scenario.id)]);
      onSelectScenarioId(res.scenario.id);
      setPromptSeed('');
    } catch (err) {
      setError(err instanceof Error ? err.message : '生成失败，可直接使用内置预置副本');
    } finally {
      setGenerating(false);
    }
  }

  async function handleDelete(id: string) {
    try {
      await api.deleteInfiniteScriptScenario(id);
      setScenarios((prev) => prev.filter((item) => item.id !== id));
      if (selectedScenarioId === id) {
        onSelectScenarioId('subway-404');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : '删除失败');
    }
  }

  return (
    <div
      className="mt-3 rounded-2xl border p-3.5 space-y-3"
      style={{
        borderColor: 'var(--border-subtle)',
        background: 'var(--bg-elevated)'
      }}
    >
      <div className="flex items-center justify-between gap-2">
        <div
          className="flex items-center gap-1.5 text-xs"
          style={{ color: 'var(--accent-primary)' }}
        >
          <Sparkles className="h-3.5 w-3.5" />
          <span>AI 自定义副本工坊（选填）</span>
        </div>
        {selectedCustom && (
          <button
            type="button"
            onClick={() => onSelectScenarioId('subway-404')}
            className="text-xs underline underline-offset-2"
            style={{ color: 'var(--text-muted)' }}
          >
            切回内置副本
          </button>
        )}
      </div>

      {/* 一句话脑洞生成区 */}
      <div className="space-y-2">
        <div className="flex flex-wrap gap-1.5">
          {GENRE_OPTIONS.map((tag) => {
            const active = genre === tag;
            return (
              <button
                key={tag}
                type="button"
                onClick={() => setGenre(tag)}
                className="rounded-full border px-2.5 py-1 text-xs transition"
                style={{
                  borderColor: active ? 'var(--accent-primary)' : 'var(--border-subtle)',
                  background: active
                    ? 'color-mix(in srgb, var(--accent-primary) 16%, transparent)'
                    : 'var(--bg-surface)',
                  color: active ? 'var(--accent-primary)' : 'var(--text-secondary)'
                }}
              >
                {tag}
              </button>
            );
          })}
        </div>

        <div className="flex flex-col sm:flex-row gap-2">
          <input
            type="text"
            value={promptSeed}
            onChange={(e) => setPromptSeed(e.target.value)}
            maxLength={120}
            placeholder="输入 10-120 字脑洞主题，例如：1998 年停运的岭南录像厅，午夜播放客人的未来"
            className="cyber-input min-h-11 short-landscape:min-h-10 flex-1 rounded-xl px-3 py-2 text-sm"
          />
          <button
            type="button"
            disabled={generating}
            onClick={() => void handleGenerate()}
            className="inline-flex min-h-11 short-landscape:min-h-10 items-center justify-center gap-1.5 rounded-xl px-3.5 py-2 text-xs shrink-0 transition disabled:opacity-50"
            style={{
              background: 'var(--accent-primary)',
              color: 'var(--text-inverse)'
            }}
          >
            {generating ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Sparkles className="h-3.5 w-3.5" />
            )}
            <span>{generating ? '生成骨架中...' : 'AI 生成副本'}</span>
          </button>
        </div>

        {error && (
          <div className="text-xs" style={{ color: 'var(--accent-danger)' }}>
            {error}
          </div>
        )}
      </div>

      {/* 已沉淀自定义副本列表 */}
      {loading ? (
        <div className="text-xs" style={{ color: 'var(--text-muted)' }}>
          正在加载已沉淀副本...
        </div>
      ) : scenarios.length > 0 ? (
        <div className="space-y-2">
          <div className="flex items-center gap-1.5 text-xs" style={{ color: 'var(--text-muted)' }}>
            <BookMarked className="h-3.5 w-3.5" />
            <span>已沉淀自定义副本（点击复用，不剧透真相）</span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-44 overflow-y-auto pr-0.5">
            {scenarios.map((item) => {
              const active = selectedScenarioId === item.id;
              const canDelete = Boolean(currentUserId && item.creatorUserId === currentUserId);
              return (
                <div
                  key={item.id}
                  className="rounded-xl border p-2.5 flex items-start justify-between gap-2 transition cursor-pointer"
                  style={{
                    borderColor: active ? 'var(--accent-primary)' : 'var(--border-subtle)',
                    background: active
                      ? 'color-mix(in srgb, var(--accent-primary) 12%, var(--bg-surface))'
                      : 'var(--bg-surface)'
                  }}
                  onClick={() => onSelectScenarioId(item.id)}
                >
                  <div className="min-w-0 flex-1 space-y-0.5">
                    <div className="text-xs truncate" style={{ color: 'var(--text-primary)' }}>
                      《{item.title}》
                    </div>
                    <div className="text-xs truncate" style={{ color: 'var(--text-muted)' }}>
                      {item.genre} · 游玩 {item.playCount} 次
                    </div>
                  </div>
                  {canDelete && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        void handleDelete(item.id);
                      }}
                      className="p-1 rounded-lg transition hover:opacity-80"
                      style={{ color: 'var(--text-muted)' }}
                      aria-label="删除自定义副本"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      ) : null}

      {/* 当前选中自定义副本脱敏预览（不含 coreTruth） */}
      {selectedCustom && (
        <div
          className="rounded-xl border p-3 space-y-1.5 text-xs"
          style={{
            borderColor: 'color-mix(in srgb, var(--accent-gold) 45%, var(--border-subtle))',
            background: 'var(--bg-surface)'
          }}
        >
          <div style={{ color: 'var(--accent-gold)' }}>
            已选自定义副本：《{selectedCustom.title}》· {selectedCustom.openingTitle}
          </div>
          <p className="leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
            {selectedCustom.openingHook}
          </p>
          <div className="space-y-1 pt-1">
            {selectedCustom.ironRules.map((rule, idx) => (
              <div
                key={idx}
                className="flex items-start gap-2 leading-relaxed"
                style={{ color: 'var(--text-muted)' }}
              >
                <span
                  className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full"
                  style={{ background: 'var(--accent-gold)' }}
                />
                <span>
                  铁律 {idx + 1}：{rule}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 长局存档续关（最多保留 5 份） */}
      {onSelectSaveId && saves.length > 0 && (
        <div
          className="rounded-xl border p-3 space-y-2"
          style={{
            borderColor: 'var(--border-subtle)',
            background: 'var(--bg-surface)'
          }}
        >
          <div className="flex items-center justify-between gap-2 text-xs">
            <span
              className="flex items-center gap-1.5"
              style={{ color: 'var(--accent-secondary)' }}
            >
              <History className="h-3.5 w-3.5" />
              <span>从长局存档继续（选填）</span>
            </span>
            {selectedSaveId && (
              <button
                type="button"
                onClick={() => onSelectSaveId(undefined)}
                className="text-xs underline underline-offset-2"
                style={{ color: 'var(--text-muted)' }}
              >
                取消读档
              </button>
            )}
          </div>
          <div className="space-y-1.5">
            {saves.map((sv) => {
              const active = selectedSaveId === sv.saveId;
              return (
                <div
                  key={sv.saveId}
                  onClick={() => onSelectSaveId(active ? undefined : sv.saveId)}
                  className="rounded-xl border p-2.5 flex items-center justify-between gap-2 cursor-pointer transition text-xs"
                  style={{
                    borderColor: active ? 'var(--accent-secondary)' : 'var(--border-subtle)',
                    background: active
                      ? 'color-mix(in srgb, var(--accent-secondary) 12%, var(--bg-elevated))'
                      : 'var(--bg-elevated)'
                  }}
                >
                  <div className="min-w-0 flex-1 space-y-0.5">
                    <div className="truncate" style={{ color: 'var(--text-primary)' }}>
                      《{sv.scenarioTitle}》· 第 {sv.actIndex}/{sv.maxActs} 幕
                    </div>
                    <div className="truncate" style={{ color: 'var(--text-muted)' }}>
                      {sv.roomTitle} · {sv.playerNames.join('、') || '原小队'}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      void api.deleteInfiniteScriptSave(sv.saveId).then(() => {
                        setSaves((prev) => prev.filter((item) => item.saveId !== sv.saveId));
                        if (selectedSaveId === sv.saveId) onSelectSaveId(undefined);
                      });
                    }}
                    className="p-1 rounded-lg transition hover:opacity-80"
                    style={{ color: 'var(--text-muted)' }}
                    aria-label="删除存档"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* 跨局主神积分与展示称号（纯装饰） */}
      {profile && (
        <div
          className="rounded-xl border px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs"
          style={{
            borderColor: 'var(--border-subtle)',
            background: 'var(--bg-surface)'
          }}
        >
          <span className="flex items-center gap-1.5" style={{ color: 'var(--accent-gold)' }}>
            <Award className="h-3.5 w-3.5" />
            <span>
              主神积分 {profile.totalPoints} · 通关 {profile.clearedRuns}/{profile.totalRuns}
            </span>
          </span>
          <div className="flex flex-wrap gap-1.5">
            {profile.titles.slice(0, 3).map((t) => (
              <span
                key={t.id}
                title={t.desc}
                className="rounded-full px-2 py-0.5 text-xs"
                style={{
                  background: 'color-mix(in srgb, var(--accent-gold) 14%, transparent)',
                  color: 'var(--accent-gold)'
                }}
              >
                {t.label}
              </span>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
