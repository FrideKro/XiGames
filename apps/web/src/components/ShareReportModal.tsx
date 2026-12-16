import type {
  PartyShareOptions,
  ShareExpiryMode,
  ShareLinkItem,
  StatsPeriod
} from '@xigames/shared';
import { Check, Copy, Link2, Trash2 } from 'lucide-react';
import { type FormEvent, useCallback, useEffect, useRef, useState } from 'react';
import { api } from '../lib/api';
import { copyTextToClipboard } from '../lib/clipboard';
import { getPeriodLabel } from '../lib/shareReport';
import { CopyFallbackModal } from './CopyFallbackModal';
import { ModalSheet } from './ModalSheet';

interface ShareReportModalProps {
  open: boolean;
  onClose: () => void;
  defaultPeriod?: StatsPeriod;
  scope?: 'mine' | 'all';
  partySessionId?: string | null;
  partySessionTitle?: string | null;
}

const EXPIRY_OPTIONS: Array<{ value: ShareExpiryMode; label: string }> = [
  { value: 'today', label: '仅今天有效' },
  { value: '7d', label: '7 天有效' },
  { value: '30d', label: '30 天有效' },
  { value: 'forever', label: '永久有效' }
];

function formatExpiry(ts: number | null): string {
  if (ts === null) return '永久';
  try {
    return `${new Date(ts).toLocaleDateString('zh-CN', { month: '2-digit', day: '2-digit' })} 到期`;
  } catch {
    return '限时';
  }
}

export function ShareReportModal({
  open,
  onClose,
  defaultPeriod = 'today',
  scope = 'mine',
  partySessionId = null,
  partySessionTitle = null
}: ShareReportModalProps) {
  const isPartyMode = Boolean(partySessionId);
  const [title, setTitle] = useState('聚会战报');
  const [period, setPeriod] = useState<StatsPeriod>(defaultPeriod);
  const [expiryMode, setExpiryMode] = useState<ShareExpiryMode>('7d');
  const [includeLeaderboard, setIncludeLeaderboard] = useState(true);
  const [includeAchievements, setIncludeAchievements] = useState(true);
  const [includeRecords, setIncludeRecords] = useState(true);
  // F04 聚会场次分享默认只公开统计与称号，其余项需房主主动勾选
  const [partyOpts, setPartyOpts] = useState<PartyShareOptions>({
    includeStats: true,
    includeAwards: true,
    includeRecords: false,
    includeSummary: false,
    includeArtworks: false
  });

  const [shares, setShares] = useState<ShareLinkItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [fallbackText, setFallbackText] = useState<string | null>(null);

  const loadShares = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.listShares();
      setShares(res.shares);
    } catch {
      // 忽略拉取列表失败
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!open) return;
    setPeriod(defaultPeriod);
    if (partySessionId) {
      setTitle(partySessionTitle ? `${partySessionTitle} · 聚会战报` : '今晚聚会战报');
      setPartyOpts({
        includeStats: true,
        includeAwards: true,
        includeRecords: false,
        includeSummary: false,
        includeArtworks: false
      });
    } else {
      setTitle('聚会战报');
    }
    setError('');
    void loadShares();
  }, [defaultPeriod, loadShares, open, partySessionId, partySessionTitle]);

  const buildShareUrl = (code: string) =>
    typeof window !== 'undefined' ? `${window.location.origin}/s/${code}` : `/s/${code}`;

  const copyTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  const handleCopyUrl = async (id: string, url: string) => {
    const ok = await copyTextToClipboard(url);
    if (ok) {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
      setCopiedId(id);
      copyTimerRef.current = window.setTimeout(() => {
        copyTimerRef.current = null;
        setCopiedId((prev) => (prev === id ? null : prev));
      }, 1800);
    } else {
      setFallbackText(url);
    }
  };

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    if (creating) return;
    setError('');
    if (isPartyMode) {
      if (
        !partyOpts.includeStats &&
        !partyOpts.includeAwards &&
        !partyOpts.includeRecords &&
        !partyOpts.includeSummary &&
        !partyOpts.includeArtworks
      ) {
        setError('请至少勾选一项要公开的聚会战报内容');
        return;
      }
    } else if (!includeLeaderboard && !includeAchievements && !includeRecords) {
      setError('请至少勾选一项要展示的战报内容');
      return;
    }

    setCreating(true);
    try {
      const res = await api.createShare(
        isPartyMode
          ? {
              title: title.trim() || '今晚聚会战报',
              period: 'all',
              scope,
              partySessionId,
              shareOptions: partyOpts,
              expiryMode
            }
          : {
              title: title.trim() || '聚会战报',
              period,
              scope,
              includeLeaderboard,
              includeAchievements,
              includeRecords,
              expiryMode
            }
      );
      setShares((prev) => [res.share, ...prev]);
      await handleCopyUrl(res.share.id, buildShareUrl(res.share.code));
    } catch (err) {
      setError(err instanceof Error ? err.message : '生成分享链接失败');
    } finally {
      setCreating(false);
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await api.deleteShare(id);
      setShares((prev) => prev.filter((item) => item.id !== id));
    } catch (err) {
      setError(err instanceof Error ? err.message : '删除分享链接失败');
    }
  };

  return (
    <ModalSheet
      open={open}
      onClose={onClose}
      title="生成免登录战报短链"
      subtitle="好友点开链接即可只读查看，无需注册或登录"
      closeLabel="关闭战报分享弹窗"
    >
      <div className="space-y-5">
        <form onSubmit={(e) => void handleCreate(e)} className="space-y-3.5">
          <div>
            <label className="mb-1 block text-xs" style={{ color: 'var(--text-muted)' }}>
              战报标题
            </label>
            <input
              type="text"
              maxLength={48}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="例如：周五桌游夜战报"
              className="cyber-input min-h-11 w-full rounded-xl px-3 py-2 text-base"
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {!isPartyMode && (
              <div>
                <label className="mb-1 block text-xs" style={{ color: 'var(--text-muted)' }}>
                  统计时段
                </label>
                <select
                  value={period}
                  onChange={(e) => setPeriod(e.target.value as StatsPeriod)}
                  className="cyber-input min-h-11 w-full rounded-xl px-3 py-2 text-base"
                >
                  <option value="today">今日战绩</option>
                  <option value="month">本月战绩</option>
                  <option value="all">全部历史</option>
                </select>
              </div>
            )}
            <div className={isPartyMode ? 'sm:col-span-2' : ''}>
              <label className="mb-1 block text-xs" style={{ color: 'var(--text-muted)' }}>
                链接有效期
              </label>
              <select
                value={expiryMode}
                onChange={(e) => setExpiryMode(e.target.value as ShareExpiryMode)}
                className="cyber-input min-h-11 w-full rounded-xl px-3 py-2 text-base"
              >
                {EXPIRY_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {isPartyMode ? (
            <div className="space-y-2.5">
              <div className="flex flex-wrap gap-2">
                {(
                  [
                    { key: 'includeStats', label: '同场成员统计' },
                    { key: 'includeAwards', label: '本场趣味称号' },
                    { key: 'includeRecords', label: '脱敏对局摘要' },
                    { key: 'includeSummary', label: '战报总结' },
                    { key: 'includeArtworks', label: '画作回放摘要' }
                  ] as const
                ).map((item) => {
                  const checked = partyOpts[item.key];
                  return (
                    <label
                      key={item.key}
                      className="inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs"
                      style={{
                        borderColor: checked ? 'var(--accent-primary)' : 'var(--border-subtle)',
                        background: checked
                          ? 'color-mix(in srgb, var(--accent-primary) 12%, var(--bg-elevated))'
                          : 'var(--bg-elevated)'
                      }}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={(e) =>
                          setPartyOpts((prev) => ({ ...prev, [item.key]: e.target.checked }))
                        }
                      />
                      <span>{item.label}</span>
                    </label>
                  );
                })}
              </div>
              <div
                className="rounded-xl border px-3 py-2 text-xs leading-relaxed"
                style={{
                  borderColor: 'var(--border-subtle)',
                  background: 'var(--bg-surface)',
                  color: 'var(--text-muted)'
                }}
              >
                公开范围预览：访客仅可见已勾选模块；个人真实回答、自由文本、匿名票向映射与私密任务永远不会进入公开响应
              </div>
            </div>
          ) : (
            <div className="flex flex-wrap gap-2">
              {[
                {
                  label: '玩家排行榜',
                  checked: includeLeaderboard,
                  onChange: setIncludeLeaderboard
                },
                {
                  label: '趣味成就榜',
                  checked: includeAchievements,
                  onChange: setIncludeAchievements
                },
                {
                  label: '对局流水',
                  checked: includeRecords,
                  onChange: setIncludeRecords
                }
              ].map((item) => (
                <label
                  key={item.label}
                  className="inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs"
                  style={{
                    borderColor: item.checked ? 'var(--accent-primary)' : 'var(--border-subtle)',
                    background: item.checked
                      ? 'color-mix(in srgb, var(--accent-primary) 12%, var(--bg-elevated))'
                      : 'var(--bg-elevated)'
                  }}
                >
                  <input
                    type="checkbox"
                    checked={item.checked}
                    onChange={(e) => item.onChange(e.target.checked)}
                  />
                  <span>{item.label}</span>
                </label>
              ))}
            </div>
          )}

          {error && (
            <div
              className="rounded-xl border px-3 py-2 text-xs"
              style={{
                borderColor: 'var(--accent-danger)',
                color: 'var(--accent-danger)'
              }}
            >
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={creating}
            className="flex min-h-11 w-full items-center justify-center gap-2 rounded-xl py-2.5 text-base transition active:scale-98 disabled:opacity-60"
            style={{ background: 'var(--accent-primary)', color: 'var(--text-inverse)' }}
          >
            <Link2 className="h-4 w-4" />
            <span>{creating ? '生成中...' : '生成并复制分享链接'}</span>
          </button>
        </form>

        <div className="space-y-2 border-t pt-4" style={{ borderColor: 'var(--border-subtle)' }}>
          <div className="text-xs" style={{ color: 'var(--text-muted)' }}>
            当前有效分享 ({shares.length})
          </div>
          {loading ? (
            <div className="py-3 text-center text-xs" style={{ color: 'var(--text-muted)' }}>
              加载分享列表中...
            </div>
          ) : shares.length === 0 ? (
            <div className="py-3 text-center text-xs" style={{ color: 'var(--text-muted)' }}>
              暂无有效分享链接
            </div>
          ) : (
            <div className="space-y-2">
              {shares.map((s) => {
                const url = buildShareUrl(s.code);
                const isCopied = copiedId === s.id;
                return (
                  <div
                    key={s.id}
                    className="flex items-center justify-between gap-2 rounded-xl border px-3 py-2.5"
                    style={{
                      borderColor: 'var(--border-subtle)',
                      background: 'var(--bg-elevated)'
                    }}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-sm">{s.title}</div>
                      <div className="text-xs" style={{ color: 'var(--text-muted)' }}>
                        {s.recordId ? '单局复盘' : `${getPeriodLabel(s.period)}汇总`} ·{' '}
                        {formatExpiry(s.expiresAt)}
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => void handleCopyUrl(s.id, url)}
                        aria-label={`复制 ${s.title}`}
                        className="inline-flex min-h-9 items-center gap-1 rounded-lg border px-2.5 py-1 text-xs"
                        style={{ borderColor: 'var(--border-subtle)' }}
                      >
                        {isCopied ? (
                          <Check
                            className="h-3.5 w-3.5"
                            style={{ color: 'var(--accent-primary)' }}
                          />
                        ) : (
                          <Copy className="h-3.5 w-3.5" />
                        )}
                        <span>{isCopied ? '已复制' : '复制'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDelete(s.id)}
                        aria-label={`删除 ${s.title}`}
                        className="flex h-9 w-9 items-center justify-center rounded-lg border"
                        style={{
                          borderColor: 'var(--border-subtle)',
                          color: 'var(--accent-danger)'
                        }}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      <CopyFallbackModal
        text={fallbackText}
        title="复制战报分享链接"
        onClose={() => setFallbackText(null)}
      />
    </ModalSheet>
  );
}
