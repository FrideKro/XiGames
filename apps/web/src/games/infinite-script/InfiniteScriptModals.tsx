import { Backpack, BookOpen, Lock, ShieldAlert, Users } from 'lucide-react';
import type { InfiniteScriptClientState } from '@xigames/games';
import type { PlayerPublic } from '@xigames/shared';
import { ModalSheet } from '../../components/ModalSheet';
import { SecretCard } from '../../components/SecretCard';
import { UserAvatar } from '../../components/UserAvatar';

export type InfiniteScriptDrawerTab = 'clues' | 'party' | 'bag' | null;

interface InfiniteScriptModalsProps {
  openTab: InfiniteScriptDrawerTab;
  onClose: () => void;
  state: InfiniteScriptClientState;
  players: PlayerPublic[];
  selfPlayerId: string;
}

const STAT_LABELS: ReadonlyArray<{ key: 'body' | 'observe' | 'social' | 'nerve'; label: string }> =
  [
    { key: 'body', label: '体魄' },
    { key: 'observe', label: '观察' },
    { key: 'social', label: '交涉' },
    { key: 'nerve', label: '胆识' }
  ];

export function InfiniteScriptModals({
  openTab,
  onClose,
  state,
  players,
  selfPlayerId
}: InfiniteScriptModalsProps) {
  const playerMap = new Map(players.map((p) => [p.id, p]));

  return (
    <>
      <ModalSheet
        open={openTab === 'clues'}
        onClose={onClose}
        title="副本线索本"
        maxWidthClass="max-w-lg"
      >
        <div className="space-y-4">
          {state.myCharacter?.secretObjective && (
            <div className="space-y-2.5">
              <div
                className="flex items-center justify-between gap-2 text-xs"
                style={{
                  color: state.myCharacter.secretObjective.isTraitor
                    ? 'var(--accent-danger)'
                    : 'var(--accent-gold)'
                }}
              >
                <span className="flex items-center gap-1.5">
                  <Lock className="h-3.5 w-3.5" />
                  <span>
                    {state.myCharacter.secretObjective.isTraitor
                      ? '绝密身份 · 暗线执行者（仅你可见，绝不朗读）'
                      : '我的个人暗线（仅你可见，公放绝不朗读）'}
                  </span>
                </span>
                <span
                  className="rounded-full px-2 py-0.5 text-xs"
                  style={{
                    background: state.myCharacter.secretObjective.completed
                      ? 'color-mix(in srgb, var(--accent-success) 16%, transparent)'
                      : 'var(--bg-elevated)',
                    color: state.myCharacter.secretObjective.completed
                      ? 'var(--accent-success)'
                      : 'var(--text-muted)'
                  }}
                >
                  {state.myCharacter.secretObjective.completed ? '已达成' : '进行中'}
                </span>
              </div>
              <SecretCard
                title={state.myCharacter.secretObjective.title}
                secretText={state.myCharacter.secretObjective.desc}
                subtitle="按住查看暗线目标，松手立即遮罩防窥"
              />
            </div>
          )}

          {state.myPrivateClues.length > 0 && (
            <div className="space-y-2.5">
              <div
                className="flex items-center gap-1.5 text-xs"
                style={{ color: 'var(--accent-gold)' }}
              >
                <Lock className="h-3.5 w-3.5" />
                <span>我的私密线索（仅你可见，公放绝不朗读）</span>
              </div>
              {state.myPrivateClues.map((clue) => (
                <SecretCard
                  key={clue.id}
                  title={`私密线索 · ${clue.title}（第 ${clue.discoveredAct} 幕）`}
                  secretText={clue.content}
                  subtitle="按住查看私密情报，松手立即遮罩防窥"
                />
              ))}
            </div>
          )}

          <div className="space-y-2.5">
            <div
              className="flex items-center gap-1.5 text-xs"
              style={{ color: 'var(--accent-primary)' }}
            >
              <BookOpen className="h-3.5 w-3.5" />
              <span>公共线索（{state.publicClues.length} 条）</span>
            </div>
            {state.publicClues.length === 0 ? (
              <div
                className="rounded-2xl border border-dashed p-4 text-center text-xs"
                style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-muted)' }}
              >
                暂未发现公共线索，请通过搜证与盘问推进调查
              </div>
            ) : (
              state.publicClues.map((clue) => (
                <div
                  key={clue.id}
                  className="rounded-2xl border p-3.5 space-y-1"
                  style={{
                    borderColor: 'var(--border-subtle)',
                    background: 'var(--bg-elevated)'
                  }}
                >
                  <div className="flex items-center justify-between gap-2 text-sm">
                    <span style={{ color: 'var(--text-primary)' }}>{clue.title}</span>
                    <span className="text-xs" style={{ color: 'var(--text-muted)' }}>
                      第 {clue.discoveredAct} 幕
                    </span>
                  </div>
                  <p className="text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                    {clue.content}
                  </p>
                </div>
              ))
            )}
          </div>
        </div>
      </ModalSheet>

      <ModalSheet
        open={openTab === 'party'}
        onClose={onClose}
        title="轮回小队状态"
        maxWidthClass="max-w-lg"
      >
        <div className="space-y-3">
          {state.characters.length === 0 ? (
            <div className="text-center text-xs py-6" style={{ color: 'var(--text-muted)' }}>
              小队成员正在选择职业卡
            </div>
          ) : (
            state.characters.map((ch) => {
              const p = playerMap.get(ch.playerId);
              const isSelf = ch.playerId === selfPlayerId;
              const isDying = ch.hp <= 0;
              const isCollapsed = ch.san <= 0;
              return (
                <div
                  key={ch.playerId}
                  className="rounded-2xl border p-3.5 space-y-2.5"
                  style={{
                    borderColor: isSelf ? 'var(--accent-primary)' : 'var(--border-subtle)',
                    background: 'var(--bg-elevated)'
                  }}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <UserAvatar
                        avatar={p?.avatar ?? '🦊'}
                        alt={p?.name ?? '轮回者'}
                        className="h-9 w-9 rounded-xl text-lg shrink-0"
                      />
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 text-sm truncate">
                          <span style={{ color: 'var(--text-primary)' }}>
                            {p?.name ?? '轮回者'}
                          </span>
                          {isSelf && (
                            <span
                              className="rounded-full px-1.5 py-0.5 text-xs"
                              style={{
                                background:
                                  'color-mix(in srgb, var(--accent-primary) 16%, transparent)',
                                color: 'var(--accent-primary)'
                              }}
                            >
                              我
                            </span>
                          )}
                        </div>
                        <div className="text-xs truncate" style={{ color: 'var(--text-muted)' }}>
                          {ch.roleName} · {ch.talentName}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0 text-xs">
                      <span
                        className="rounded-lg px-2 py-0.5"
                        style={{
                          background: isDying
                            ? 'color-mix(in srgb, var(--accent-danger) 18%, transparent)'
                            : 'var(--bg-surface)',
                          color: isDying ? 'var(--accent-danger)' : 'var(--accent-success)'
                        }}
                      >
                        HP {ch.hp}/{ch.maxHp}
                      </span>
                      <span
                        className="rounded-lg px-2 py-0.5"
                        style={{
                          background: isCollapsed
                            ? 'color-mix(in srgb, var(--accent-gold) 18%, transparent)'
                            : 'var(--bg-surface)',
                          color: isCollapsed ? 'var(--accent-gold)' : 'var(--accent-secondary)'
                        }}
                      >
                        SAN {ch.san}/{ch.maxSan}
                      </span>
                      {(ch.statusEffects ?? []).map((eff) => (
                        <span
                          key={eff}
                          className="rounded-lg px-1.5 py-0.5 text-xs"
                          style={{
                            background: 'color-mix(in srgb, var(--accent-danger) 16%, transparent)',
                            color: 'var(--accent-danger)'
                          }}
                        >
                          {eff === 'bleeding' ? '流血' : '恐慌'}
                        </span>
                      ))}
                    </div>
                  </div>

                  <div className="grid grid-cols-4 gap-1.5 text-center text-xs">
                    {STAT_LABELS.map((st) => (
                      <div
                        key={st.key}
                        className="rounded-lg py-1"
                        style={{ background: 'var(--bg-surface)', color: 'var(--text-secondary)' }}
                      >
                        {st.label} {ch.stats[st.key]}
                      </div>
                    ))}
                  </div>

                  <div
                    className="flex flex-wrap items-center justify-between gap-2 text-xs"
                    style={{ color: 'var(--text-muted)' }}
                  >
                    <span>持有道具：{ch.items.map((it) => it.name).join('、') || '空'}</span>
                    {ch.privateClueCount > 0 && (
                      <span
                        className="inline-flex items-center gap-1 rounded-full px-2 py-0.5"
                        style={{
                          background: 'color-mix(in srgb, var(--accent-gold) 15%, transparent)',
                          color: 'var(--accent-gold)'
                        }}
                      >
                        <Users className="h-3 w-3" />
                        私密线索 {ch.privateClueCount} 条
                      </span>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      </ModalSheet>

      <ModalSheet
        open={openTab === 'bag'}
        onClose={onClose}
        title="背包道具与生存铁律"
        maxWidthClass="max-w-lg"
      >
        <div className="space-y-4">
          <div className="space-y-2">
            <div
              className="flex items-center gap-1.5 text-xs"
              style={{ color: 'var(--accent-primary)' }}
            >
              <Backpack className="h-3.5 w-3.5" />
              <span>我的背包（{state.myCharacter?.items.length ?? 0}/6）</span>
            </div>
            {!state.myCharacter || state.myCharacter.items.length === 0 ? (
              <div
                className="rounded-2xl border border-dashed p-4 text-center text-xs"
                style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-muted)' }}
              >
                当前背包为空
              </div>
            ) : (
              <div className="space-y-2">
                {state.myCharacter.items.map((item) => (
                  <div
                    key={item.id}
                    className="rounded-2xl border p-3 space-y-1"
                    style={{
                      borderColor: 'var(--border-subtle)',
                      background: 'var(--bg-elevated)'
                    }}
                  >
                    <div className="flex items-center justify-between text-sm">
                      <span style={{ color: 'var(--text-primary)' }}>{item.name}</span>
                      <span className="text-xs" style={{ color: 'var(--text-muted)' }}>
                        {item.consumable ? '消耗品' : '常驻道具'}
                      </span>
                    </div>
                    <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>
                      {item.desc}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="space-y-2">
            <div
              className="flex items-center gap-1.5 text-xs"
              style={{ color: 'var(--accent-danger)' }}
            >
              <ShieldAlert className="h-3.5 w-3.5" />
              <span>副本生存铁律</span>
            </div>
            <div
              className="rounded-2xl border p-3.5 space-y-2 text-xs leading-relaxed"
              style={{
                borderColor: 'color-mix(in srgb, var(--accent-danger) 35%, var(--border-subtle))',
                background: 'var(--bg-elevated)',
                color: 'var(--text-secondary)'
              }}
            >
              {state.ironRules.map((rule, idx) => (
                <div key={idx}>
                  {idx + 1}. {rule}
                </div>
              ))}
            </div>
          </div>
        </div>
      </ModalSheet>
    </>
  );
}
