import { Award, CheckCircle2, Dices, RotateCcw, ShieldAlert, Sparkles } from 'lucide-react';
import type { InfiniteScriptClientState, RollTier } from '@xigames/games';
import type { PlayerPublic } from '@xigames/shared';

const STAT_LABEL_MAP: Record<string, string> = {
  body: '体魄',
  observe: '观察',
  social: '交涉',
  nerve: '胆识',
  none: '免检'
};

const TIER_META: Record<RollTier, { label: string; colorVar: string }> = {
  auto: { label: '自动通过', colorVar: 'var(--accent-secondary)' },
  'crit-success': { label: '大成功', colorVar: 'var(--accent-gold)' },
  success: { label: '成功', colorVar: 'var(--accent-success)' },
  partial: { label: '代价成功', colorVar: 'var(--accent-primary)' },
  fail: { label: '失败', colorVar: 'var(--accent-pink)' },
  'crit-fail': { label: '大失败', colorVar: 'var(--accent-danger)' }
};

export function CharacterSelectPanel({
  state,
  players,
  isAdmin,
  busy,
  onSelectRole,
  onForceStart
}: {
  state: InfiniteScriptClientState;
  players: PlayerPublic[];
  isAdmin: boolean;
  busy: boolean;
  onSelectRole: (roleId: string) => void;
  onForceStart: () => void;
}) {
  const selectedSet = new Set(state.selectedPlayerIds);

  return (
    <div className="space-y-4">
      <div className="cyber-card rounded-3xl p-4 sm:p-5 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <span className="text-base" style={{ color: 'var(--text-primary)' }}>
            《{state.scenarioTitle}》· 极速建卡
          </span>
          <span
            className="rounded-full px-2.5 py-0.5 text-xs"
            style={{
              background: 'color-mix(in srgb, var(--accent-primary) 16%, transparent)',
              color: 'var(--accent-primary)'
            }}
          >
            {state.scenarioGenre}
          </span>
        </div>

        <p className="text-sm leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
          {state.currentScene.narrative}
        </p>

        <div
          className="rounded-2xl border p-3 space-y-1.5 text-xs"
          style={{
            borderColor: 'color-mix(in srgb, var(--accent-danger) 30%, var(--border-subtle))',
            background: 'var(--bg-elevated)',
            color: 'var(--text-secondary)'
          }}
        >
          <div className="flex items-center gap-1.5" style={{ color: 'var(--accent-danger)' }}>
            <ShieldAlert className="h-3.5 w-3.5" />
            <span>本副本生存铁律</span>
          </div>
          {state.ironRules.map((rule, idx) => (
            <div key={idx}>
              {idx + 1}. {rule}
            </div>
          ))}
        </div>
      </div>

      {state.myCharacter ? (
        <div className="cyber-card-glow rounded-3xl p-4 sm:p-5 space-y-2.5 text-center">
          <div
            className="inline-flex items-center gap-1.5 text-sm"
            style={{ color: 'var(--accent-success)' }}
          >
            <CheckCircle2 className="h-4 w-4" />
            <span>已锁定身份：{state.myCharacter.roleName}</span>
          </div>
          <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
            等待其余队友选定职业卡（已就绪 {state.selectedPlayerIds.length}/{players.length}）
          </p>
          <div className="flex flex-wrap justify-center gap-1.5 pt-1">
            {players.map((p) => (
              <span
                key={p.id}
                className="rounded-full px-2.5 py-1 text-xs"
                style={{
                  background: selectedSet.has(p.id)
                    ? 'color-mix(in srgb, var(--accent-success) 16%, transparent)'
                    : 'var(--bg-elevated)',
                  color: selectedSet.has(p.id) ? 'var(--accent-success)' : 'var(--text-muted)'
                }}
              >
                {p.name} {selectedSet.has(p.id) ? '已选' : '选择中'}
              </span>
            ))}
          </div>
          {isAdmin && state.selectedPlayerIds.length < players.length && (
            <div className="pt-2">
              <button
                type="button"
                disabled={busy}
                onClick={onForceStart}
                className="rounded-xl border px-4 py-2 text-xs transition active:scale-[0.98]"
                style={{
                  borderColor: 'var(--border-subtle)',
                  background: 'var(--bg-elevated)',
                  color: 'var(--text-secondary)'
                }}
              >
                房主一键替未选者分配并开局
              </button>
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-3">
          <div className="text-xs px-1" style={{ color: 'var(--text-muted)' }}>
            从以下专属候选职业中选择 1 位轮回者（属性总和均为 10 点，建议与队友口头商量分工）
          </div>
          <div className="grid gap-3 sm:grid-cols-3">
            {state.myRoleOptions.map((role) => (
              <button
                key={role.id}
                type="button"
                disabled={busy}
                onClick={() => onSelectRole(role.id)}
                className="cyber-card rounded-2xl p-4 text-left space-y-2.5 transition active:scale-[0.98]"
                style={{ borderColor: 'var(--border-subtle)' }}
              >
                <div>
                  <div className="text-base" style={{ color: 'var(--text-primary)' }}>
                    {role.name}
                  </div>
                  <div className="text-xs mt-0.5" style={{ color: 'var(--text-muted)' }}>
                    {role.tagline}
                  </div>
                </div>
                <div className="grid grid-cols-4 gap-1 text-center text-xs">
                  <div className="rounded-lg py-1" style={{ background: 'var(--bg-elevated)' }}>
                    体 {role.stats.body}
                  </div>
                  <div className="rounded-lg py-1" style={{ background: 'var(--bg-elevated)' }}>
                    观 {role.stats.observe}
                  </div>
                  <div className="rounded-lg py-1" style={{ background: 'var(--bg-elevated)' }}>
                    交 {role.stats.social}
                  </div>
                  <div className="rounded-lg py-1" style={{ background: 'var(--bg-elevated)' }}>
                    胆 {role.stats.nerve}
                  </div>
                </div>
                <div
                  className="rounded-xl p-2 text-xs"
                  style={{ background: 'var(--bg-elevated)', color: 'var(--text-secondary)' }}
                >
                  <span style={{ color: 'var(--accent-gold)' }}>天赋 · {role.talentName}：</span>
                  {role.talentDesc}
                </div>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

export function RollsRevealPanel({
  state,
  players,
  isAdmin,
  busy,
  onBeginResolve
}: {
  state: InfiniteScriptClientState;
  players: PlayerPublic[];
  isAdmin: boolean;
  busy: boolean;
  onBeginResolve: () => void;
}) {
  const playerMap = new Map(players.map((p) => [p.id, p]));
  const subMap = new Map(state.submissions.map((s) => [s.playerId, s]));

  return (
    <div className="cyber-card-glow rounded-3xl p-4 sm:p-5 space-y-3.5">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-base" style={{ color: 'var(--text-primary)' }}>
          <Dices className="h-4 w-4" style={{ color: 'var(--accent-gold)' }} />
          <span>第 {state.actIndex} 幕 · 命运掷骰揭晓</span>
        </div>
        <span className="text-xs" style={{ color: 'var(--text-muted)' }}>
          2d6 + 属性 + 修正
        </span>
      </div>

      <div className="space-y-2.5">
        {state.currentRolls.map((roll) => {
          const p = playerMap.get(roll.playerId);
          const sub = subMap.get(roll.playerId);
          const tierInfo = TIER_META[roll.tier];
          return (
            <div
              key={roll.playerId}
              className="rounded-2xl border p-3.5 space-y-2"
              style={{
                borderColor: `color-mix(in srgb, ${tierInfo.colorVar} 45%, var(--border-subtle))`,
                background: 'var(--bg-elevated)'
              }}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="text-sm truncate" style={{ color: 'var(--text-primary)' }}>
                  {p?.name ?? '轮回者'} · {STAT_LABEL_MAP[roll.stat] ?? roll.stat}
                </div>
                <span
                  className="rounded-full px-2.5 py-0.5 text-xs shrink-0"
                  style={{
                    background: `color-mix(in srgb, ${tierInfo.colorVar} 18%, transparent)`,
                    color: tierInfo.colorVar
                  }}
                >
                  {tierInfo.label}
                </span>
              </div>

              {sub?.actionText && (
                <div className="text-xs" style={{ color: 'var(--text-secondary)' }}>
                  行动：{sub.actionText}
                </div>
              )}

              <div
                className="flex flex-wrap items-center justify-between gap-2 text-xs"
                style={{ color: 'var(--text-muted)' }}
              >
                {roll.tier === 'auto' ? (
                  <span>无需检定 · {roll.reason}</span>
                ) : (
                  <span>
                    骰点 [{roll.dice[0]} + {roll.dice[1]}] + 属性 {roll.statBonus}
                    {roll.itemBonus > 0 ? ` + 道具 ${roll.itemBonus}` : ''}
                    {roll.assistBonus > 0 ? ` + 协助 ${roll.assistBonus}` : ''}
                    {roll.collapsePenalty < 0 ? ` - 崩溃 1` : ''} ={' '}
                    <span style={{ color: 'var(--text-primary)' }}>{roll.total}</span>（目标 ≥{' '}
                    {roll.difficulty}）
                  </span>
                )}
              </div>
              <div className="text-xs" style={{ color: 'var(--text-muted)' }}>
                判定说明：{roll.reason}
              </div>
            </div>
          );
        })}
      </div>

      {state.lastAiError && (
        <div
          className="rounded-2xl border p-3 text-xs"
          style={{
            borderColor: 'var(--accent-danger)',
            background: 'color-mix(in srgb, var(--accent-danger) 12%, transparent)',
            color: 'var(--accent-danger)'
          }}
        >
          {state.lastAiError}
        </div>
      )}

      {isAdmin ? (
        <button
          type="button"
          disabled={busy}
          onClick={onBeginResolve}
          className="w-full rounded-2xl py-3 text-sm transition active:scale-[0.98]"
          style={{
            background: 'var(--accent-primary)',
            color: 'var(--bg-canvas)'
          }}
        >
          {state.lastAiError ? '重试主神剧情演绎' : '进入主神剧情演绎'}
        </button>
      ) : (
        <div className="text-center text-xs" style={{ color: 'var(--text-muted)' }}>
          等待房主点击推进至主神剧情演绎
        </div>
      )}
    </div>
  );
}

export function EndingReportPanel({
  state,
  players,
  isAdmin,
  onRestart
}: {
  state: InfiniteScriptClientState;
  players: PlayerPublic[];
  isAdmin: boolean;
  onRestart: () => void;
}) {
  const ending = state.ending;
  if (!ending) return null;

  const playerMap = new Map(players.map((p) => [p.id, p]));
  const outcomeTitle =
    ending.outcome === 'victory'
      ? '副本破局 · 完美脱险'
      : ending.outcome === 'pyrrhic'
        ? '绝境生还 · 惨胜脱险'
        : '危机失守 · 副本团灭';
  const outcomeColor =
    ending.outcome === 'victory'
      ? 'var(--accent-success)'
      : ending.outcome === 'pyrrhic'
        ? 'var(--accent-gold)'
        : 'var(--accent-danger)';

  return (
    <div className="space-y-4">
      <div className="cyber-card-glow rounded-3xl p-5 space-y-4 text-center">
        <div
          className="inline-flex items-center gap-2 rounded-full px-3.5 py-1 text-xs"
          style={{
            background: `color-mix(in srgb, ${outcomeColor} 16%, transparent)`,
            color: outcomeColor
          }}
        >
          <Award className="h-4 w-4" />
          <span>{outcomeTitle}</span>
        </div>

        <div className="text-3xl tracking-widest" style={{ color: 'var(--accent-gold)' }}>
          {ending.grade} 级主神评价
        </div>

        <p className="text-sm leading-relaxed text-left" style={{ color: 'var(--text-primary)' }}>
          {ending.epilogue}
        </p>

        {ending.highlights.length > 0 && (
          <div
            className="rounded-2xl border p-3.5 text-left space-y-1.5"
            style={{ borderColor: 'var(--border-subtle)', background: 'var(--bg-elevated)' }}
          >
            <div
              className="flex items-center gap-1.5 text-xs"
              style={{ color: 'var(--accent-gold)' }}
            >
              <Sparkles className="h-3.5 w-3.5" />
              <span>本局名场面</span>
            </div>
            {ending.highlights.map((h, i) => (
              <div key={i} className="text-xs" style={{ color: 'var(--text-secondary)' }}>
                • {h}
              </div>
            ))}
          </div>
        )}
      </div>

      {state.revealedTruth && (
        <div className="cyber-card rounded-3xl p-4 sm:p-5 space-y-2">
          <div className="text-sm" style={{ color: 'var(--accent-primary)' }}>
            副本完整真相揭晓
          </div>
          <p className="text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
            {state.revealedTruth}
          </p>
        </div>
      )}

      {state.revealedObjectives && state.revealedObjectives.length > 0 && (
        <div className="cyber-card rounded-3xl p-4 sm:p-5 space-y-2.5">
          <div className="text-sm" style={{ color: 'var(--accent-gold)' }}>
            全员隐藏暗线揭晓
          </div>
          <div className="space-y-2">
            {state.revealedObjectives.map((entry) => {
              const p = playerMap.get(entry.playerId);
              const { objective } = entry;
              return (
                <div
                  key={entry.playerId}
                  className="rounded-2xl border p-3 space-y-1 text-xs"
                  style={{
                    borderColor: objective.isTraitor
                      ? 'color-mix(in srgb, var(--accent-danger) 50%, var(--border-subtle))'
                      : 'var(--border-subtle)',
                    background: 'var(--bg-elevated)'
                  }}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0 truncate">
                      <span style={{ color: 'var(--text-primary)' }}>{p?.name ?? '轮回者'}</span>
                      <span className="ml-1.5" style={{ color: 'var(--text-muted)' }}>
                        {entry.roleName}
                      </span>
                      {objective.isTraitor && (
                        <span
                          className="ml-1.5 rounded-full px-2 py-0.5 text-xs"
                          style={{
                            background: 'color-mix(in srgb, var(--accent-danger) 18%, transparent)',
                            color: 'var(--accent-danger)'
                          }}
                        >
                          暗线执行者
                        </span>
                      )}
                    </div>
                    <span
                      className="rounded-full px-2 py-0.5 text-xs shrink-0"
                      style={{
                        background: objective.completed
                          ? 'color-mix(in srgb, var(--accent-success) 16%, transparent)'
                          : 'var(--bg-surface)',
                        color: objective.completed ? 'var(--accent-success)' : 'var(--text-muted)'
                      }}
                    >
                      {objective.completed ? '已达成' : '未达成'}
                    </span>
                  </div>
                  <div style={{ color: 'var(--text-primary)' }}>{objective.title}</div>
                  <div style={{ color: 'var(--text-secondary)' }}>{objective.desc}</div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      <div className="cyber-card rounded-3xl p-4 sm:p-5 space-y-2.5">
        <div className="text-sm" style={{ color: 'var(--text-primary)' }}>
          小队终局结算
        </div>
        <div className="space-y-2">
          {state.characters.map((ch) => {
            const p = playerMap.get(ch.playerId);
            return (
              <div
                key={ch.playerId}
                className="flex items-center justify-between gap-2 rounded-2xl px-3.5 py-2.5 text-xs"
                style={{ background: 'var(--bg-elevated)' }}
              >
                <div className="min-w-0 truncate">
                  <span style={{ color: 'var(--text-primary)' }}>{p?.name ?? '轮回者'}</span>
                  <span className="ml-1.5" style={{ color: 'var(--text-muted)' }}>
                    {ch.roleName}
                  </span>
                </div>
                <div
                  className="flex items-center gap-2 shrink-0"
                  style={{ color: 'var(--text-secondary)' }}
                >
                  <span>HP {ch.hp}</span>
                  <span>SAN {ch.san}</span>
                  <span>大成 {ch.critSuccessCount}</span>
                  <span>大败 {ch.critFailCount}</span>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {isAdmin && (
        <button
          type="button"
          onClick={onRestart}
          className="w-full inline-flex items-center justify-center gap-2 rounded-2xl py-3 text-sm transition active:scale-[0.98]"
          style={{
            background: 'var(--accent-primary)',
            color: 'var(--bg-canvas)'
          }}
        >
          <RotateCcw className="h-4 w-4" />
          <span>再来一局</span>
        </button>
      )}
    </div>
  );
}
