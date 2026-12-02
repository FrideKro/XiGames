import { useMemo, useState, type FormEvent } from 'react';
import {
  ArrowRightLeft,
  ChevronDown,
  ChevronUp,
  Coins,
  Crown,
  Dices,
  Fingerprint,
  Plus,
  RotateCcw,
  Trash2,
  Undo2,
  UserPlus,
  Users,
  X
} from 'lucide-react';
import type { RoomPublicSnapshot } from '@xigames/shared';
import type { PartyToolboxClientState, PartyToolboxTab } from '@xigames/games';
import { FingerChooserPanel } from '../components/FingerChooserPanel';
import { LuckyWheel, type LuckyWheelItem } from '../components/LuckyWheel';

interface PartyToolboxViewProps {
  state: PartyToolboxClientState;
  players: RoomPublicSnapshot['players'];
  isAdmin: boolean;
  onAction: (type: string, payload?: unknown) => Promise<boolean>;
}

const WHEEL_TEMPLATES: Array<{ label: string; items: string[] }> = [
  {
    label: '决定先手',
    items: ['房主先手', '顺时针下家', '逆时针上家', '猜拳胜者先', '今天穿深色衣服', '最晚到场先手']
  },
  {
    label: '聚会吃啥',
    items: ['火锅串串', '夜宵烧烤', '炸鸡披萨', '川湘菜', '日料居酒屋', '奶茶甜品']
  },
  {
    label: '轻松任务',
    items: ['喝一口饮料', '夸右边的人两句', '摆个搞笑造型', '免罚金牌', '发个小红包', '唱两句歌']
  }
];

export function PartyToolboxView({
  state,
  players,
  isAdmin,
  onAction
}: PartyToolboxViewProps) {
  const [activeTab, setActiveTab] = useState<PartyToolboxTab>(state.defaultTab);
  const [busy, setBusy] = useState(false);

  // 自定义转盘输入
  const [newWheelItem, setNewWheelItem] = useState('');

  // 积分板表单状态
  const [newMemberName, setNewMemberName] = useState('');
  const [customAdjustEntryId, setCustomAdjustEntryId] = useState<string | null>(null);
  const [customAdjustVal, setCustomAdjustVal] = useState('10');
  const [transferOpen, setTransferOpen] = useState(false);
  const [fromEntryId, setFromEntryId] = useState(() => state.scoreEntries[0]?.entryId ?? '');
  const [toEntryId, setToEntryId] = useState(
    () => state.scoreEntries[1]?.entryId ?? state.scoreEntries[0]?.entryId ?? ''
  );
  const [transferAmount, setTransferAmount] = useState('10');
  const [transferNote, setTransferNote] = useState('');
  const [confirmReset, setConfirmReset] = useState(false);
  const [showTxLogs, setShowTxLogs] = useState(false);

  const canMutate = isAdmin || state.canEdit;

  const runAction = async (type: string, payload?: unknown) => {
    if (busy || !canMutate) return;
    setBusy(true);
    try {
      await onAction(type, payload);
    } finally {
      setBusy(false);
    }
  };

  // 转盘项构建
  const wheelItems: LuckyWheelItem[] = useMemo(() => {
    if (state.wheelMode === 'players') {
      return players.map((p) => ({ id: p.id, label: p.name, avatar: p.avatar }));
    }
    return state.customWheelItems.map((label, idx) => ({
      id: `custom-${idx}`,
      label
    }));
  }, [state.wheelMode, state.customWheelItems, players]);

  const sortedEntries = useMemo(
    () => [...state.scoreEntries].sort((a, b) => b.score - a.score),
    [state.scoreEntries]
  );

  const handleAddWheelItem = async (e: FormEvent) => {
    e.preventDefault();
    const trimmed = newWheelItem.trim();
    if (!trimmed) return;
    setNewWheelItem('');
    await runAction('set-custom-wheel-items', {
      items: [...state.customWheelItems, trimmed]
    });
  };

  const handleRemoveWheelItem = async (index: number) => {
    if (state.customWheelItems.length <= 2) return;
    const next = state.customWheelItems.filter((_, idx) => idx !== index);
    await runAction('set-custom-wheel-items', { items: next });
  };

  const handleAddMember = async (e: FormEvent) => {
    e.preventDefault();
    const trimmed = newMemberName.trim();
    if (!trimmed) return;
    setNewMemberName('');
    await runAction('add-score-entry', { name: trimmed });
  };

  const handleTransferSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const amt = Number(transferAmount);
    if (!fromEntryId || !toEntryId || !Number.isInteger(amt) || amt <= 0) return;
    await runAction('transfer-score', {
      fromEntryId,
      toEntryId,
      amount: amt,
      note: transferNote.trim() || undefined
    });
    setTransferNote('');
  };

  return (
    <div className="space-y-4">
      {/* 顶部 3 段式页签 */}
      <div className="cyber-card grid grid-cols-3 gap-1.5 rounded-2xl p-1.5 text-xs">
        {(
          [
            { key: 'wheel', label: '随机转盘', icon: Dices },
            { key: 'touch', label: '手指抽选', icon: Fingerprint },
            { key: 'scoreboard', label: '通用积分板', icon: Coins }
          ] as const
        ).map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.key;
          return (
            <button
              key={tab.key}
              type="button"
              onClick={() => setActiveTab(tab.key)}
              className="flex min-h-10 items-center justify-center gap-1.5 rounded-xl px-2 font-bold transition"
              style={{
                background: active ? 'var(--accent-primary)' : 'transparent',
                color: active ? 'var(--text-inverse)' : 'var(--text-muted)'
              }}
            >
              <Icon className="h-4 w-4 shrink-0" />
              <span className="truncate">{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* 1. 随机转盘 */}
      {activeTab === 'wheel' && (
        <section className="cyber-card-glow rounded-3xl p-4 xs:p-5 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex rounded-xl border p-1 text-xs" style={{ borderColor: 'var(--border-subtle)', background: 'var(--bg-elevated)' }}>
              <button
                type="button"
                disabled={!canMutate}
                onClick={() => void runAction('set-wheel-mode', { mode: 'players' })}
                className="rounded-lg px-3 py-1.5 font-semibold transition disabled:opacity-60"
                style={{
                  background:
                    state.wheelMode === 'players' ? 'var(--accent-primary)' : 'transparent',
                  color:
                    state.wheelMode === 'players' ? 'var(--text-inverse)' : 'var(--text-muted)'
                }}
              >
                房内玩家 ({players.length})
              </button>
              <button
                type="button"
                disabled={!canMutate}
                onClick={() => void runAction('set-wheel-mode', { mode: 'custom' })}
                className="rounded-lg px-3 py-1.5 font-semibold transition disabled:opacity-60"
                style={{
                  background:
                    state.wheelMode === 'custom' ? 'var(--accent-primary)' : 'transparent',
                  color:
                    state.wheelMode === 'custom' ? 'var(--text-inverse)' : 'var(--text-muted)'
                }}
              >
                自定义选项 ({state.customWheelItems.length})
              </button>
            </div>

            {state.wheelLastResult && (
              <div className="text-xs font-semibold" style={{ color: 'var(--accent-gold)' }}>
                最新结果：{state.wheelLastResult.label}
              </div>
            )}
          </div>

          <LuckyWheel
            items={wheelItems}
            spinSeq={state.wheelSpinSeq}
            targetIndex={state.wheelLastResult?.targetIndex ?? null}
            canSpin={canMutate && !busy && wheelItems.length >= 2}
            centerLabel="开转"
            onSpin={() => void runAction('spin-wheel')}
          />

          {state.wheelMode === 'custom' && (
            <div className="space-y-3 rounded-2xl border p-3.5" style={{ borderColor: 'var(--border-subtle)', background: 'var(--bg-elevated)' }}>
              <div className="flex flex-wrap items-center gap-1.5 text-xs">
                <span style={{ color: 'var(--text-muted)' }}>快捷模板：</span>
                {WHEEL_TEMPLATES.map((tpl) => (
                  <button
                    key={tpl.label}
                    type="button"
                    disabled={!canMutate || busy}
                    onClick={() => void runAction('set-custom-wheel-items', { items: tpl.items })}
                    className="rounded-lg border px-2.5 py-1 font-medium disabled:opacity-50"
                    style={{ borderColor: 'var(--border-subtle)', background: 'var(--bg-surface)' }}
                  >
                    {tpl.label}
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap gap-1.5">
                {state.customWheelItems.map((item, idx) => (
                  <span
                    key={`${item}-${idx}`}
                    className="inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs font-medium"
                    style={{ borderColor: 'var(--border-subtle)', background: 'var(--bg-surface)' }}
                  >
                    <span>{item}</span>
                    {canMutate && state.customWheelItems.length > 2 && (
                      <button
                        type="button"
                        aria-label={`删除 ${item}`}
                        onClick={() => void handleRemoveWheelItem(idx)}
                        className="opacity-70 hover:opacity-100"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    )}
                  </span>
                ))}
              </div>

              {canMutate && (
                <form onSubmit={handleAddWheelItem} className="flex gap-2">
                  <input
                    type="text"
                    maxLength={20}
                    value={newWheelItem}
                    onChange={(e) => setNewWheelItem(e.target.value)}
                    placeholder="添加转盘选项（最多 20 字）"
                    className="cyber-input flex-1 rounded-xl px-3 py-2 text-xs"
                  />
                  <button
                    type="submit"
                    disabled={!newWheelItem.trim() || busy || state.customWheelItems.length >= 16}
                    className="inline-flex items-center gap-1 rounded-xl px-3.5 py-2 text-xs font-bold disabled:opacity-45"
                    style={{ background: 'var(--accent-primary)', color: 'var(--text-inverse)' }}
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>添加</span>
                  </button>
                </form>
              )}
            </div>
          )}

          {state.wheelHistory.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5 text-[11px]" style={{ color: 'var(--text-muted)' }}>
              <span>近期记录：</span>
              {[...state.wheelHistory].reverse().slice(0, 6).map((h) => (
                <span
                  key={h.id}
                  className="rounded-md border px-2 py-0.5"
                  style={{ borderColor: 'var(--border-subtle)', background: 'var(--bg-elevated)' }}
                >
                  {h.label}
                </span>
              ))}
            </div>
          )}
        </section>
      )}

      {/* 2. 多指触屏抽选 */}
      {activeTab === 'touch' && (
        <section className="cyber-card-glow rounded-3xl p-4 xs:p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-extrabold">桌面多指触屏抽选先手</h2>
              <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                把一部手机放在桌面中央，大家同时把手指按上去即可公平开奖
              </p>
            </div>
          </div>
          <FingerChooserPanel />
        </section>
      )}

      {/* 3. 通用积分板 */}
      {activeTab === 'scoreboard' && (
        <section className="cyber-card-glow rounded-3xl p-4 xs:p-5 space-y-4">
          {/* 顶部工具栏 */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-sm font-extrabold">
              通用积分板 ({state.scoreEntries.length})
            </div>

            {canMutate && (
              <div className="flex flex-wrap items-center gap-1.5 text-xs">
                <button
                  type="button"
                  disabled={busy || state.scoreTransactions.length === 0}
                  onClick={() => void runAction('undo-score')}
                  className="inline-flex items-center gap-1 rounded-xl border px-2.5 py-1.5 font-semibold disabled:opacity-40"
                  style={{ borderColor: 'var(--border-subtle)', background: 'var(--bg-elevated)' }}
                >
                  <Undo2 className="h-3.5 w-3.5" />
                  <span>撤销 ({state.scoreTransactions.length})</span>
                </button>

                <button
                  type="button"
                  disabled={busy}
                  onClick={() => setTransferOpen((v) => !v)}
                  className="inline-flex items-center gap-1 rounded-xl border px-2.5 py-1.5 font-semibold"
                  style={{
                    borderColor: transferOpen ? 'var(--accent-primary)' : 'var(--border-subtle)',
                    background: 'var(--bg-elevated)'
                  }}
                >
                  <ArrowRightLeft className="h-3.5 w-3.5" style={{ color: 'var(--accent-primary)' }} />
                  <span>转分</span>
                </button>

                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void runAction('sync-room-players')}
                  className="inline-flex items-center gap-1 rounded-xl border px-2.5 py-1.5 font-semibold"
                  style={{ borderColor: 'var(--border-subtle)', background: 'var(--bg-elevated)' }}
                >
                  <Users className="h-3.5 w-3.5" />
                  <span>同步成员</span>
                </button>

                <button
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    if (!confirmReset) {
                      setConfirmReset(true);
                      setTimeout(() => setConfirmReset(false), 2500);
                    } else {
                      setConfirmReset(false);
                      void runAction('reset-scores');
                    }
                  }}
                  className="inline-flex items-center gap-1 rounded-xl border px-2.5 py-1.5 font-semibold"
                  style={{
                    borderColor: confirmReset ? 'var(--accent-danger)' : 'var(--border-subtle)',
                    color: confirmReset ? 'var(--accent-danger)' : 'var(--text-muted)',
                    background: 'var(--bg-elevated)'
                  }}
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>{confirmReset ? '再点确认清零' : '清零'}</span>
                </button>
              </div>
            )}
          </div>

          {/* 成员间快速转分表单 */}
          {canMutate && transferOpen && state.scoreEntries.length >= 2 && (
            <form
              onSubmit={handleTransferSubmit}
              className="rounded-2xl border p-3.5 space-y-2.5 text-xs"
              style={{ borderColor: 'var(--border-glow)', background: 'var(--bg-elevated)' }}
            >
              <div className="font-bold" style={{ color: 'var(--accent-primary)' }}>
                成员间原子转分（适合扑克 / 麻将即时结账）
              </div>
              <div className="grid grid-cols-1 xs:grid-cols-3 gap-2">
                <select
                  value={fromEntryId}
                  onChange={(e) => setFromEntryId(e.target.value)}
                  className="cyber-input rounded-xl px-2.5 py-2 text-xs"
                >
                  {state.scoreEntries.map((entry) => (
                    <option key={entry.entryId} value={entry.entryId}>
                      付：{entry.name} ({entry.score})
                    </option>
                  ))}
                </select>
                <select
                  value={toEntryId}
                  onChange={(e) => setToEntryId(e.target.value)}
                  className="cyber-input rounded-xl px-2.5 py-2 text-xs"
                >
                  {state.scoreEntries.map((entry) => (
                    <option key={entry.entryId} value={entry.entryId}>
                      收：{entry.name} ({entry.score})
                    </option>
                  ))}
                </select>
                <input
                  type="number"
                  min={1}
                  max={10000}
                  step={1}
                  value={transferAmount}
                  onChange={(e) => setTransferAmount(e.target.value)}
                  placeholder="分值"
                  className="cyber-input rounded-xl px-2.5 py-2 text-xs font-mono"
                />
              </div>
              <div className="flex gap-2">
                <input
                  type="text"
                  maxLength={24}
                  value={transferNote}
                  onChange={(e) => setTransferNote(e.target.value)}
                  placeholder="可选备注，例如：自摸 / 炸弹"
                  className="cyber-input flex-1 rounded-xl px-3 py-2 text-xs"
                />
                <button
                  type="submit"
                  disabled={busy || fromEntryId === toEntryId}
                  className="rounded-xl px-4 py-2 font-bold disabled:opacity-45"
                  style={{ background: 'var(--accent-primary)', color: 'var(--text-inverse)' }}
                >
                  确认转分
                </button>
              </div>
            </form>
          )}

          {/* 积分榜卡片列表 */}
          <div className="space-y-2.5">
            {sortedEntries.map((entry, idx) => {
              const isLeader = idx === 0 && entry.score > state.initialScore;
              const isCustomOpen = customAdjustEntryId === entry.entryId;

              return (
                <div
                  key={entry.entryId}
                  className="rounded-2xl border p-3.5 space-y-2.5"
                  style={{
                    borderColor: isLeader ? 'var(--accent-gold)' : 'var(--border-subtle)',
                    background: 'var(--bg-elevated)'
                  }}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-2.5">
                      <span
                        className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg font-mono text-xs font-black"
                        style={{
                          background: isLeader
                            ? 'color-mix(in srgb, var(--accent-gold) 22%, transparent)'
                            : 'var(--bg-input)',
                          color: isLeader ? 'var(--accent-gold)' : 'var(--text-muted)'
                        }}
                      >
                        {isLeader ? <Crown className="h-3.5 w-3.5" /> : idx + 1}
                      </span>
                      <span className="text-xl shrink-0">{entry.avatar}</span>
                      <span className="truncate text-sm font-bold">{entry.name}</span>
                    </div>

                    <div className="flex shrink-0 items-center gap-2">
                      <span
                        className="font-mono text-2xl font-black"
                        style={{
                          color:
                            entry.score > state.initialScore
                              ? 'var(--accent-primary)'
                              : entry.score < state.initialScore
                                ? 'var(--accent-danger)'
                                : 'var(--text-primary)'
                        }}
                      >
                        {entry.score}
                      </span>

                      {canMutate && state.scoreEntries.length > 1 && (
                        <button
                          type="button"
                          aria-label={`移除 ${entry.name}`}
                          onClick={() =>
                            void runAction('remove-score-entry', { entryId: entry.entryId })
                          }
                          className="flex h-7 w-7 items-center justify-center rounded-lg opacity-60 hover:opacity-100"
                          style={{ color: 'var(--accent-danger)' }}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </div>

                  {canMutate && (
                    <div className="space-y-2">
                      <div className="grid grid-cols-5 gap-1.5 text-xs font-mono font-bold">
                        {[-5, -1, 1, 5].map((delta) => (
                          <button
                            key={delta}
                            type="button"
                            disabled={busy}
                            onClick={() =>
                              void runAction('adjust-score', { entryId: entry.entryId, delta })
                            }
                            className="rounded-xl border py-1.5 transition active:scale-95"
                            style={{
                              borderColor: 'var(--border-subtle)',
                              background: 'var(--bg-surface)',
                              color: delta > 0 ? 'var(--accent-success)' : 'var(--accent-danger)'
                            }}
                          >
                            {delta > 0 ? `+${delta}` : delta}
                          </button>
                        ))}
                        <button
                          type="button"
                          onClick={() =>
                            setCustomAdjustEntryId(isCustomOpen ? null : entry.entryId)
                          }
                          className="rounded-xl border py-1.5 font-sans text-[11px]"
                          style={{
                            borderColor: isCustomOpen
                              ? 'var(--accent-primary)'
                              : 'var(--border-subtle)',
                            background: 'var(--bg-surface)',
                            color: 'var(--text-muted)'
                          }}
                        >
                          自定
                        </button>
                      </div>

                      {isCustomOpen && (
                        <div className="flex items-center gap-2 text-xs">
                          <input
                            type="number"
                            min={1}
                            max={10000}
                            step={1}
                            value={customAdjustVal}
                            onChange={(e) => setCustomAdjustVal(e.target.value)}
                            className="cyber-input w-24 rounded-xl px-2.5 py-1.5 text-center font-mono"
                          />
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => {
                              const n = Math.abs(Number(customAdjustVal));
                              if (Number.isInteger(n) && n > 0) {
                                void runAction('adjust-score', {
                                  entryId: entry.entryId,
                                  delta: n
                                });
                              }
                            }}
                            className="flex-1 rounded-xl py-1.5 font-bold"
                            style={{
                              background: 'var(--accent-success)',
                              color: 'var(--text-inverse)'
                            }}
                          >
                            加分 +{Math.abs(Number(customAdjustVal)) || 0}
                          </button>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => {
                              const n = Math.abs(Number(customAdjustVal));
                              if (Number.isInteger(n) && n > 0) {
                                void runAction('adjust-score', {
                                  entryId: entry.entryId,
                                  delta: -n
                                });
                              }
                            }}
                            className="flex-1 rounded-xl py-1.5 font-bold"
                            style={{
                              background: 'var(--accent-danger)',
                              color: 'var(--text-inverse)'
                            }}
                          >
                            扣分 -{Math.abs(Number(customAdjustVal)) || 0}
                          </button>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* 添加线下成员 / 队伍 */}
          {canMutate && (
            <form onSubmit={handleAddMember} className="flex gap-2">
              <input
                type="text"
                maxLength={16}
                value={newMemberName}
                onChange={(e) => setNewMemberName(e.target.value)}
                placeholder="添加线下朋友或红/蓝队名称…"
                className="cyber-input flex-1 rounded-xl px-3.5 py-2 text-xs"
              />
              <button
                type="submit"
                disabled={!newMemberName.trim() || busy || state.scoreEntries.length >= 16}
                className="inline-flex items-center gap-1 rounded-xl px-3.5 py-2 text-xs font-bold disabled:opacity-45"
                style={{ background: 'var(--accent-primary)', color: 'var(--text-inverse)' }}
              >
                <UserPlus className="h-3.5 w-3.5" />
                <span>添加</span>
              </button>
            </form>
          )}

          {/* 积分流水日志 */}
          {state.scoreTransactions.length > 0 && (
            <div className="border-t pt-3" style={{ borderColor: 'var(--border-subtle)' }}>
              <button
                type="button"
                onClick={() => setShowTxLogs((v) => !v)}
                className="flex w-full items-center justify-between text-xs font-bold"
                style={{ color: 'var(--text-muted)' }}
              >
                <span>积分变更流水 ({state.scoreTransactions.length})</span>
                {showTxLogs ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
              </button>

              {showTxLogs && (
                <div className="mt-2.5 space-y-1.5 max-h-48 overflow-y-auto thin-scrollbar pr-1">
                  {[...state.scoreTransactions].reverse().map((tx) => (
                    <div
                      key={tx.id}
                      className="rounded-xl border px-3 py-2 text-xs"
                      style={{ borderColor: 'var(--border-subtle)', background: 'var(--bg-elevated)' }}
                    >
                      {tx.summary}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
