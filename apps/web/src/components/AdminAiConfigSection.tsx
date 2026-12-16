import {
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Loader2,
  Pencil,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  Server,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  XCircle
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  type AiAdminConfigView,
  type AiChannelView,
  type AiEndpointHealth,
  type AiEndpointStatus,
  type AiEndpointTestResult,
  type AiServiceStatus,
  type AiSortMode,
  api
} from '../lib/api';
import { ModalSheet } from './ModalSheet';
import { SegmentedTabs } from './ui';

interface AdminAiConfigSectionProps {
  onStatusChange?: (status: AiServiceStatus) => void;
}

const EXTRA_PARAMS_PRESETS: Array<{ label: string; value: string }> = [
  {
    label: 'Agnes 关闭思考',
    value: JSON.stringify({ chat_template_kwargs: { enable_thinking: false } }, null, 2)
  },
  {
    label: 'DeepSeek 关闭思考',
    value: JSON.stringify({ thinking: { type: 'disabled' } }, null, 2)
  },
  {
    label: '低推理强度',
    value: JSON.stringify({ reasoning_effort: 'low' }, null, 2)
  }
];

function formatDurationSec(ms: number): string {
  const sec = ms / 1000;
  return Number.isInteger(sec) ? `${sec}s` : `${sec.toFixed(1)}s`;
}

function getHealthBadge(
  health: AiEndpointHealth,
  cooldownRemainingMs: number,
  channelEnabled: boolean,
  modelEnabled: boolean
): { label: string; color: string } {
  switch (health) {
    case 'healthy':
      return { label: '正常', color: 'var(--accent-primary)' };
    case 'degraded':
      return { label: '波动', color: 'var(--accent-gold)' };
    case 'cooldown': {
      const remainSec = Math.max(1, Math.ceil(cooldownRemainingMs / 1000));
      return { label: `冷却 ${remainSec}s`, color: 'var(--accent-danger)' };
    }
    case 'disabled':
      return {
        label: !channelEnabled && modelEnabled ? '渠道已禁用' : '已禁用',
        color: 'var(--text-muted)'
      };
    case 'unconfigured':
    default:
      return { label: '未配置', color: 'var(--text-muted)' };
  }
}

function getServiceBadge(status: AiServiceStatus): { label: string; color: string } {
  if (!status.configured) {
    return { label: '未配置', color: 'var(--text-muted)' };
  }
  if (status.failoverActive) {
    return { label: '容灾接管中', color: 'var(--accent-danger)' };
  }
  if (status.enabledCount > 1) {
    return {
      label: `${status.healthyCount}/${status.enabledCount} 模型就绪`,
      color: 'var(--accent-gold)'
    };
  }
  return { label: '已连接', color: 'var(--accent-gold)' };
}

function validateExtraParamsClient(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  try {
    const parsed = JSON.parse(trimmed) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return '推理参数必须是 JSON 对象';
    }
    const obj = parsed as Record<string, unknown>;
    for (const key of ['model', 'messages', 'stream']) {
      if (key in obj) {
        return `不允许覆盖保留字段 "${key}"`;
      }
    }
    return null;
  } catch {
    return 'JSON 格式无效';
  }
}

export function AdminAiConfigSection({ onStatusChange }: AdminAiConfigSectionProps) {
  const [config, setConfig] = useState<AiAdminConfigView | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busyKey, setBusyKey] = useState('');

  // 策略编辑抽屉状态
  const [policyModalOpen, setPolicyModalOpen] = useState(false);
  const [policyTimeoutSec, setPolicyTimeoutSec] = useState('10');
  const [policyThreshold, setPolicyThreshold] = useState('2');
  const [policyCooldownSec, setPolicyCooldownSec] = useState('60');
  const [policyError, setPolicyError] = useState('');

  // 渠道折叠与弹窗状态
  const [channelsExpanded, setChannelsExpanded] = useState(false);
  const [channelModalOpen, setChannelModalOpen] = useState(false);
  const [editingChannel, setEditingChannel] = useState<AiChannelView | null>(null);
  const [channelName, setChannelName] = useState('');
  const [channelBaseUrl, setChannelBaseUrl] = useState('');
  const [channelApiKey, setChannelApiKey] = useState('');
  const [channelEnabled, setChannelEnabled] = useState(true);
  const [channelError, setChannelError] = useState('');

  // 模型弹窗状态
  const [modelModalOpen, setModelModalOpen] = useState(false);
  const [editingModel, setEditingModel] = useState<AiEndpointStatus | null>(null);
  const [modelChannelId, setModelChannelId] = useState('');
  const [modelName, setModelName] = useState('');
  const [modelLabel, setModelLabel] = useState('');
  const [modelTimeoutSec, setModelTimeoutSec] = useState('');
  const [modelExtraParams, setModelExtraParams] = useState('');
  const [modelEnabled, setModelEnabled] = useState(true);
  const [modelError, setModelError] = useState('');
  const [discoveredModels, setDiscoveredModels] = useState<string[]>([]);
  const [discovering, setDiscovering] = useState(false);

  // 测试结果映射
  const [testResults, setTestResults] = useState<Record<string, AiEndpointTestResult>>({});

  const applyConfig = useCallback(
    (next: AiAdminConfigView) => {
      setConfig(next);
      onStatusChange?.(next.status);
    },
    [onStatusChange]
  );

  const loadConfig = useCallback(
    async (silent = false) => {
      if (silent) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }
      setError('');
      try {
        const res = await api.getAdminAiConfig();
        applyConfig(res.config);
      } catch (err) {
        setError(err instanceof Error ? err.message : '读取 AI 配置失败');
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [applyConfig]
  );

  useEffect(() => {
    void loadConfig(false);
  }, [loadConfig]);

  const customChannels = useMemo(
    () => (config ? config.channels.filter((ch) => ch.source === 'custom') : []),
    [config]
  );

  const displayedEndpoints = useMemo(() => {
    if (!config) return [];
    const list = [...config.status.endpoints];
    if (config.policy.sortMode === 'auto') {
      list.sort((a, b) => {
        const aRank = a.activeRank ?? 9999;
        const bRank = b.activeRank ?? 9999;
        if (aRank !== bRank) return aRank - bRank;
        return a.priority - b.priority;
      });
    } else {
      list.sort((a, b) => a.priority - b.priority);
    }
    return list;
  }, [config]);

  const handleSortModeChange = async (sortMode: AiSortMode) => {
    if (!config || config.policy.sortMode === sortMode || busyKey) return;
    setBusyKey(`sort:${sortMode}`);
    setError('');
    setNotice('');
    try {
      const res = await api.updateAdminAiPolicy({ sortMode });
      applyConfig(res.config);
      setNotice(
        sortMode === 'auto'
          ? '已切换为自动择优（稳健优先）并实时生效'
          : '已切换为手动排序并实时生效'
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : '切换排序模式失败');
    } finally {
      setBusyKey('');
    }
  };

  const openPolicyModal = () => {
    if (!config) return;
    setPolicyTimeoutSec(String(Math.round(config.policy.timeoutMs / 1000)));
    setPolicyThreshold(String(config.policy.failoverThreshold));
    setPolicyCooldownSec(String(Math.round(config.policy.failoverCooldownMs / 1000)));
    setPolicyError('');
    setPolicyModalOpen(true);
  };

  const handleSavePolicy = async () => {
    if (busyKey) return;
    const timeoutMs = Math.round(Number(policyTimeoutSec) * 1000);
    const failoverThreshold = Math.round(Number(policyThreshold));
    const failoverCooldownMs = Math.round(Number(policyCooldownSec) * 1000);
    if (!Number.isFinite(timeoutMs) || timeoutMs < 1000 || timeoutMs > 120_000) {
      setPolicyError('请求超时需在 1 ~ 120 秒之间');
      return;
    }
    if (!Number.isFinite(failoverThreshold) || failoverThreshold < 1 || failoverThreshold > 20) {
      setPolicyError('熔断阈值需在 1 ~ 20 次之间');
      return;
    }
    if (
      !Number.isFinite(failoverCooldownMs) ||
      failoverCooldownMs < 1000 ||
      failoverCooldownMs > 3_600_000
    ) {
      setPolicyError('冷却时长需在 1 ~ 3600 秒之间');
      return;
    }

    setBusyKey('policy');
    setPolicyError('');
    try {
      const res = await api.updateAdminAiPolicy({
        timeoutMs,
        failoverThreshold,
        failoverCooldownMs
      });
      applyConfig(res.config);
      setPolicyModalOpen(false);
      setNotice('全局 AI 策略已保存并实时生效');
    } catch (err) {
      setPolicyError(err instanceof Error ? err.message : '保存策略失败');
    } finally {
      setBusyKey('');
    }
  };

  const openCreateChannelModal = () => {
    setChannelsExpanded(true);
    setEditingChannel(null);
    setChannelName('');
    setChannelBaseUrl('');
    setChannelApiKey('');
    setChannelEnabled(true);
    setChannelError('');
    setChannelModalOpen(true);
  };

  const openEditChannelModal = (channel: AiChannelView) => {
    if (channel.readonly) return;
    setEditingChannel(channel);
    setChannelName(channel.name);
    setChannelBaseUrl(channel.baseUrl);
    setChannelApiKey('');
    setChannelEnabled(channel.enabled);
    setChannelError('');
    setChannelModalOpen(true);
  };

  const handleSaveChannel = async () => {
    if (busyKey) return;
    const name = channelName.trim();
    const baseUrl = channelBaseUrl.trim();
    const apiKey = channelApiKey.trim();

    if (!name) {
      setChannelError('请输入渠道名称');
      return;
    }
    let isValidHttpUrl: boolean;
    try {
      const parsedUrl = new URL(baseUrl);
      isValidHttpUrl = parsedUrl.protocol === 'http:' || parsedUrl.protocol === 'https:';
    } catch {
      isValidHttpUrl = false;
    }
    if (!isValidHttpUrl) {
      setChannelError('请输入合法的 http:// 或 https:// 接口地址');
      return;
    }
    if (!editingChannel && !apiKey) {
      setChannelError('请输入 API Key');
      return;
    }

    setBusyKey('channel:save');
    setChannelError('');
    try {
      if (editingChannel) {
        const res = await api.updateAdminAiChannel(editingChannel.id, {
          name,
          baseUrl,
          ...(apiKey ? { apiKey } : {}),
          enabled: channelEnabled
        });
        applyConfig(res.config);
        setNotice(`渠道「${name}」已更新并实时生效`);
      } else {
        const res = await api.createAdminAiChannel({
          name,
          baseUrl,
          apiKey,
          enabled: channelEnabled
        });
        applyConfig(res.config);
        setNotice(`渠道「${name}」已创建`);
      }
      setChannelModalOpen(false);
    } catch (err) {
      setChannelError(err instanceof Error ? err.message : '保存渠道失败');
    } finally {
      setBusyKey('');
    }
  };

  const handleToggleChannel = async (channel: AiChannelView) => {
    if (channel.readonly || busyKey) return;
    setBusyKey(`channel:toggle:${channel.id}`);
    setError('');
    setNotice('');
    try {
      const res = await api.updateAdminAiChannel(channel.id, { enabled: !channel.enabled });
      applyConfig(res.config);
      setNotice(`渠道「${channel.name}」已${channel.enabled ? '禁用' : '启用'}并实时生效`);
    } catch (err) {
      setError(err instanceof Error ? err.message : '切换渠道状态失败');
    } finally {
      setBusyKey('');
    }
  };

  const handleDeleteChannel = async (channel: AiChannelView) => {
    if (channel.readonly || busyKey) return;
    if (!window.confirm(`确定删除渠道「${channel.name}」吗？其下挂载的模型也将一并移除`)) {
      return;
    }
    setBusyKey(`channel:delete:${channel.id}`);
    setError('');
    setNotice('');
    try {
      const res = await api.deleteAdminAiChannel(channel.id);
      applyConfig(res.config);
      setNotice(`已删除渠道「${channel.name}」`);
    } catch (err) {
      setError(err instanceof Error ? err.message : '删除渠道失败');
    } finally {
      setBusyKey('');
    }
  };

  const openCreateModelModal = () => {
    if (customChannels.length === 0) {
      setError('请先新增至少一个自定义 AI 渠道，再添加自定义模型');
      return;
    }
    setEditingModel(null);
    setModelChannelId(customChannels[0]?.id ?? '');
    setModelName('');
    setModelLabel('');
    setModelTimeoutSec('');
    setModelExtraParams('');
    setModelEnabled(true);
    setModelError('');
    setDiscoveredModels([]);
    setModelModalOpen(true);
  };

  const openEditModelModal = (ep: AiEndpointStatus) => {
    if (ep.readonly) return;
    setEditingModel(ep);
    setModelChannelId(ep.channelId);
    setModelName(ep.model);
    setModelLabel(ep.label);
    setModelTimeoutSec(ep.timeoutMs ? String(Math.round(ep.timeoutMs / 1000)) : '');
    let formattedExtra = ep.extraParamsRaw ?? '';
    if (formattedExtra) {
      try {
        formattedExtra = JSON.stringify(JSON.parse(formattedExtra), null, 2);
      } catch {
        // keep raw
      }
    }
    setModelExtraParams(formattedExtra);
    setModelEnabled(ep.modelEnabled);
    setModelError('');
    setDiscoveredModels([]);
    setModelModalOpen(true);
  };

  const handleDiscoverModels = async () => {
    if (!modelChannelId || discovering) return;
    setDiscovering(true);
    setModelError('');
    try {
      const res = await api.discoverAdminAiChannelModels(modelChannelId);
      setDiscoveredModels(res.models);
      if (res.models.length === 0) {
        setModelError('该渠道 /models 接口未返回可用模型，请手动输入');
      }
    } catch (err) {
      setModelError(err instanceof Error ? err.message : '拉取模型列表失败');
    } finally {
      setDiscovering(false);
    }
  };

  const handleSaveModel = async () => {
    if (busyKey) return;
    if (!modelChannelId) {
      setModelError('请选择所属渠道');
      return;
    }
    const model = modelName.trim();
    if (!model) {
      setModelError('请输入模型名称');
      return;
    }
    let timeoutMs: number | null = null;
    if (modelTimeoutSec.trim() !== '') {
      const parsedMs = Math.round(Number(modelTimeoutSec.trim()) * 1000);
      if (!Number.isFinite(parsedMs) || parsedMs < 1000 || parsedMs > 120_000) {
        setModelError('单模型超时需在 1 ~ 120 秒之间，或留空继承全局');
        return;
      }
      timeoutMs = parsedMs;
    }
    const extraErr = validateExtraParamsClient(modelExtraParams);
    if (extraErr) {
      setModelError(`推理参数错误：${extraErr}`);
      return;
    }

    setBusyKey('model:save');
    setModelError('');
    try {
      const payload = {
        channelId: modelChannelId,
        model,
        label: modelLabel.trim(),
        enabled: modelEnabled,
        timeoutMs,
        extraParams: modelExtraParams.trim() || null
      };
      if (editingModel) {
        const res = await api.updateAdminAiModel(editingModel.id, payload);
        applyConfig(res.config);
        setNotice(`模型「${model}」已更新并实时生效`);
      } else {
        const res = await api.createAdminAiModel(payload);
        applyConfig(res.config);
        setNotice(`模型「${model}」已添加并实时生效`);
      }
      setModelModalOpen(false);
    } catch (err) {
      setModelError(err instanceof Error ? err.message : '保存模型失败');
    } finally {
      setBusyKey('');
    }
  };

  const handleToggleModel = async (ep: AiEndpointStatus) => {
    if (busyKey) return;
    setBusyKey(`model:toggle:${ep.id}`);
    setError('');
    setNotice('');
    try {
      const res = await api.updateAdminAiModel(ep.id, { enabled: !ep.modelEnabled });
      applyConfig(res.config);
      setNotice(`模型「${ep.label || ep.model}」已${ep.modelEnabled ? '禁用' : '启用'}并实时生效`);
    } catch (err) {
      setError(err instanceof Error ? err.message : '切换模型状态失败');
    } finally {
      setBusyKey('');
    }
  };

  const handleDeleteModel = async (ep: AiEndpointStatus) => {
    if (ep.readonly || busyKey) return;
    if (!window.confirm(`确定删除模型「${ep.label || ep.model}」吗？`)) {
      return;
    }
    setBusyKey(`model:delete:${ep.id}`);
    setError('');
    setNotice('');
    try {
      const res = await api.deleteAdminAiModel(ep.id);
      applyConfig(res.config);
      setNotice(`已删除模型「${ep.label || ep.model}」`);
    } catch (err) {
      setError(err instanceof Error ? err.message : '删除模型失败');
    } finally {
      setBusyKey('');
    }
  };

  const handleMoveModel = async (index: number, direction: -1 | 1) => {
    if (!config || busyKey) return;
    const manualList = [...config.status.endpoints].sort((a, b) => a.priority - b.priority);
    const targetIndex = index + direction;
    if (targetIndex < 0 || targetIndex >= manualList.length) return;
    const swapped = [...manualList];
    const [moved] = swapped.splice(index, 1);
    if (!moved) return;
    swapped.splice(targetIndex, 0, moved);

    setBusyKey(`model:move:${moved.id}`);
    setError('');
    setNotice('');
    try {
      const res = await api.reorderAdminAiModels(swapped.map((item) => item.id));
      applyConfig(res.config);
      setNotice('模型顺序已更新并实时生效');
    } catch (err) {
      setError(err instanceof Error ? err.message : '调整排序失败');
    } finally {
      setBusyKey('');
    }
  };

  const handleTestModel = async (ep: AiEndpointStatus) => {
    if (busyKey) return;
    setBusyKey(`model:test:${ep.id}`);
    setError('');
    setNotice('');
    try {
      const res = await api.testAdminAiModel(ep.id);
      applyConfig(res.config);
      setTestResults((prev) => ({ ...prev, [ep.id]: res.result }));
    } catch (err) {
      setError(err instanceof Error ? err.message : '测试连通失败');
    } finally {
      setBusyKey('');
    }
  };

  const handleResetHealth = async (ep: AiEndpointStatus) => {
    if (busyKey) return;
    setBusyKey(`model:reset:${ep.id}`);
    setError('');
    setNotice('');
    try {
      const res = await api.resetAdminAiModelHealth(ep.id);
      applyConfig(res.config);
      setNotice(`已重置模型「${ep.label || ep.model}」的健康状态`);
    } catch (err) {
      setError(err instanceof Error ? err.message : '重置健康状态失败');
    } finally {
      setBusyKey('');
    }
  };

  const serviceBadge = config ? getServiceBadge(config.status) : null;

  return (
    <section className="cyber-card rounded-3xl p-4 xs:p-5 sm:p-6 short-landscape:rounded-2xl short-landscape:p-4">
      <div className="mb-4 short-landscape:mb-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <Sparkles
            className="h-4 w-4 shrink-0"
            style={{
              color: config?.status.configured ? serviceBadge?.color : 'var(--text-muted)'
            }}
          />
          <h2 className="text-base">AI 服务与多模型池</h2>
          <span
            className="rounded-full border px-2.5 py-0.5 text-xs"
            style={{
              borderColor: loading
                ? 'var(--border-subtle)'
                : (serviceBadge?.color ?? 'var(--border-subtle)'),
              color: loading ? 'var(--text-muted)' : (serviceBadge?.color ?? 'var(--text-muted)'),
              background:
                !loading && config?.status.configured && serviceBadge
                  ? `color-mix(in srgb, ${serviceBadge.color} 12%, transparent)`
                  : 'transparent'
            }}
          >
            {loading ? '读取中...' : (serviceBadge?.label ?? '未配置')}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={!config || Boolean(busyKey)}
            onClick={openPolicyModal}
            className="inline-flex min-h-9 items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs transition active:scale-95 disabled:opacity-60"
            style={{ borderColor: 'var(--border-subtle)', background: 'var(--bg-elevated)' }}
          >
            <SlidersHorizontal className="h-3.5 w-3.5" style={{ color: 'var(--accent-gold)' }} />
            <span>容灾策略</span>
          </button>
          <button
            type="button"
            disabled={loading || refreshing}
            onClick={() => void loadConfig(true)}
            className="inline-flex min-h-9 items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs transition active:scale-95 disabled:opacity-60"
            style={{ borderColor: 'var(--border-subtle)', background: 'var(--bg-elevated)' }}
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${loading || refreshing ? 'animate-spin' : ''}`}
              style={{ color: 'var(--accent-primary)' }}
            />
            <span>刷新</span>
          </button>
        </div>
      </div>

      {error && (
        <div
          className="mb-3 rounded-xl border px-3.5 py-2.5 text-xs"
          style={{
            borderColor: 'var(--accent-danger)',
            color: 'var(--accent-danger)',
            background: 'color-mix(in srgb, var(--accent-danger) 10%, transparent)'
          }}
        >
          {error}
        </div>
      )}

      {notice && (
        <div
          className="mb-3 rounded-xl border px-3.5 py-2.5 text-xs"
          style={{
            borderColor: 'var(--accent-primary)',
            color: 'var(--accent-primary)',
            background: 'color-mix(in srgb, var(--accent-primary) 10%, transparent)'
          }}
        >
          {notice}
        </div>
      )}

      {loading && !config ? (
        <div className="py-4 text-sm" style={{ color: 'var(--text-muted)' }}>
          正在读取 AI 配置与运行状态...
        </div>
      ) : config ? (
        <div className="space-y-4">
          {/* 顶部调度摘要与排序模式切换 */}
          <div
            className="space-y-3 rounded-2xl border p-4 short-landscape:p-3.5"
            style={{ borderColor: 'var(--border-subtle)', background: 'var(--bg-elevated)' }}
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="space-y-1">
                <div className="text-sm" style={{ color: 'var(--text-primary)' }}>
                  调度排序模式
                </div>
                <p className="text-xs leading-relaxed" style={{ color: 'var(--text-muted)' }}>
                  {config.policy.sortMode === 'auto'
                    ? '自动择优（稳健优先）：按近期成功率 75% + 响应速度 25% 综合打分，自动规避波动与冷却节点'
                    : '手动排序：严格按下方列表顺序调用，当前节点连续失败触发冷却后自动顺延下一个模型'}
                </p>
              </div>

              <SegmentedTabs
                ariaLabel="AI 调度排序模式"
                value={config.policy.sortMode}
                disabled={Boolean(busyKey)}
                onChange={(mode) => void handleSortModeChange(mode)}
                options={[
                  { value: 'manual' as AiSortMode, label: '手动排序' },
                  { value: 'auto' as AiSortMode, label: '自动择优' }
                ]}
              />
            </div>

            <div
              className="flex flex-wrap items-center gap-x-4 gap-y-1 border-t pt-2.5 text-xs"
              style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-muted)' }}
            >
              <span>
                默认超时{' '}
                <span style={{ color: 'var(--text-primary)' }}>
                  {formatDurationSec(config.policy.timeoutMs)}
                </span>
              </span>
              <span>
                熔断冷却{' '}
                <span style={{ color: 'var(--text-primary)' }}>
                  连续失败 {config.policy.failoverThreshold} 次冷却{' '}
                  {formatDurationSec(config.policy.failoverCooldownMs)}
                </span>
              </span>
              <span>
                环境变量思考模式{' '}
                <span style={{ color: 'var(--text-primary)' }}>
                  {config.status.disableThinking ? '已关闭' : '默认'}
                </span>
              </span>
            </div>
          </div>

          {/* 渠道管理区（默认折叠为摘要条以减少长页滚动） */}
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => setChannelsExpanded((v) => !v)}
                className="inline-flex min-h-9 items-center gap-2 rounded-xl px-1 text-left transition hover:opacity-85"
              >
                <Server className="h-4 w-4" style={{ color: 'var(--accent-primary)' }} />
                <h3 className="text-sm" style={{ color: 'var(--text-primary)' }}>
                  AI 渠道（{config.channels.length}）
                </h3>
                {config.channels.length > 0 &&
                  (channelsExpanded ? (
                    <ChevronUp className="h-4 w-4" style={{ color: 'var(--text-muted)' }} />
                  ) : (
                    <ChevronDown className="h-4 w-4" style={{ color: 'var(--text-muted)' }} />
                  ))}
              </button>
              <button
                type="button"
                disabled={Boolean(busyKey)}
                onClick={openCreateChannelModal}
                className="btn-tavern btn-tavern-secondary min-h-9 rounded-xl px-3 py-1.5 text-xs"
                style={{
                  borderColor: 'var(--border-glow)',
                  color: 'var(--accent-primary)'
                }}
              >
                <Plus className="h-3.5 w-3.5" />
                <span>新增渠道</span>
              </button>
            </div>

            {!channelsExpanded && config.channels.length > 0 ? (
              <button
                type="button"
                onClick={() => setChannelsExpanded(true)}
                className="flex min-h-11 w-full items-center justify-between gap-2 rounded-2xl border px-4 py-2.5 text-left text-xs transition hover:opacity-90"
                style={{
                  borderColor: 'var(--border-subtle)',
                  background: 'var(--bg-elevated)',
                  color: 'var(--text-secondary)'
                }}
              >
                <span className="truncate">
                  已接入 {config.channels.length} 个渠道（
                  {config.channels.map((ch) => ch.name).join('、')}）· 点击展开管理渠道与密钥
                </span>
                <ChevronDown className="h-4 w-4 shrink-0" style={{ color: 'var(--text-muted)' }} />
              </button>
            ) : (
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                {config.channels.map((ch) => (
                  <div
                    key={ch.id}
                    className="flex flex-col justify-between gap-2.5 rounded-2xl border p-3.5"
                    style={{
                      borderColor: 'var(--border-subtle)',
                      background: 'var(--bg-elevated)'
                    }}
                  >
                    <div className="space-y-1.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-sm" style={{ color: 'var(--text-primary)' }}>
                            {ch.name}
                          </span>
                          <span
                            className="rounded-full border px-2 py-0.5 text-xs"
                            style={{
                              borderColor: ch.readonly
                                ? 'var(--accent-gold)'
                                : 'var(--border-subtle)',
                              color: ch.readonly ? 'var(--accent-gold)' : 'var(--text-muted)'
                            }}
                          >
                            {ch.readonly ? 'ENV · 只读' : '自定义'}
                          </span>
                        </div>

                        {!ch.readonly && (
                          <span
                            className="rounded-full border px-2 py-0.5 text-xs"
                            style={{
                              borderColor: ch.enabled
                                ? 'var(--accent-primary)'
                                : 'var(--border-subtle)',
                              color: ch.enabled ? 'var(--accent-primary)' : 'var(--text-muted)'
                            }}
                          >
                            {ch.enabled ? '已启用' : '已禁用'}
                          </span>
                        )}
                      </div>

                      <div className="space-y-1 text-xs" style={{ color: 'var(--text-muted)' }}>
                        <div className="truncate font-mono" title={ch.baseUrl}>
                          {ch.baseUrl || '未设置地址'}
                        </div>
                        <div>
                          API Key：
                          <span className="font-mono" style={{ color: 'var(--text-primary)' }}>
                            {ch.hasApiKey ? ch.apiKeyMasked : '未配置'}
                          </span>
                        </div>
                      </div>
                    </div>

                    {!ch.readonly && (
                      <div
                        className="flex flex-wrap items-center justify-end gap-1.5 border-t pt-2.5"
                        style={{ borderColor: 'var(--border-subtle)' }}
                      >
                        <button
                          type="button"
                          disabled={Boolean(busyKey)}
                          onClick={() => void handleToggleChannel(ch)}
                          className="btn-tavern btn-tavern-secondary min-h-9 rounded-lg px-2.5 py-1 text-xs"
                        >
                          {ch.enabled ? '禁用' : '启用'}
                        </button>
                        <button
                          type="button"
                          disabled={Boolean(busyKey)}
                          onClick={() => openEditChannelModal(ch)}
                          className="btn-tavern btn-tavern-secondary min-h-9 rounded-lg px-2.5 py-1 text-xs"
                        >
                          <Pencil className="h-3 w-3" />
                          <span>编辑</span>
                        </button>
                        <button
                          type="button"
                          disabled={Boolean(busyKey)}
                          onClick={() => void handleDeleteChannel(ch)}
                          className="btn-tavern btn-tavern-secondary min-h-9 rounded-lg px-2.5 py-1 text-xs"
                          style={{
                            borderColor: 'var(--accent-danger)',
                            color: 'var(--accent-danger)'
                          }}
                        >
                          <Trash2 className="h-3 w-3" />
                          <span>删除</span>
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* 模型路由池 */}
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Sparkles className="h-4 w-4" style={{ color: 'var(--accent-gold)' }} />
                <h3 className="text-sm" style={{ color: 'var(--text-primary)' }}>
                  模型路由池（{displayedEndpoints.length}）
                </h3>
              </div>
              <button
                type="button"
                disabled={Boolean(busyKey)}
                onClick={openCreateModelModal}
                className="inline-flex min-h-9 items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs transition active:scale-95"
                style={{
                  borderColor: 'var(--accent-gold)',
                  color: 'var(--accent-gold)',
                  background: 'color-mix(in srgb, var(--accent-gold) 10%, transparent)'
                }}
              >
                <Plus className="h-3.5 w-3.5" />
                <span>新增模型</span>
              </button>
            </div>

            <div className="space-y-2.5">
              {displayedEndpoints.map((ep, idx) => {
                const badge = getHealthBadge(
                  ep.health,
                  ep.cooldownRemainingMs,
                  ep.channelEnabled,
                  ep.modelEnabled
                );
                const isActiveLeader =
                  config.status.activeModelId === ep.id && ep.enabled && ep.configured;
                const testResult = testResults[ep.id];
                const isTesting = busyKey === `model:test:${ep.id}`;

                return (
                  <div
                    key={ep.id}
                    className="space-y-2.5 rounded-2xl border p-3.5"
                    style={{
                      borderColor: isActiveLeader ? 'var(--border-glow)' : 'var(--border-subtle)',
                      background: 'var(--bg-elevated)',
                      opacity: ep.enabled ? 1 : 0.72
                    }}
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span
                            className="inline-flex h-5 min-w-5 items-center justify-center rounded-md border px-1.5 font-mono text-xs"
                            style={{
                              borderColor: 'var(--border-subtle)',
                              color: 'var(--text-muted)'
                            }}
                          >
                            {ep.activeRank ?? '-'}
                          </span>
                          <span
                            className="text-sm break-all"
                            style={{ color: 'var(--text-primary)' }}
                          >
                            {ep.label || ep.model}
                          </span>
                          <span
                            className="rounded-full border px-2 py-0.5 text-xs"
                            style={{
                              borderColor: ep.readonly
                                ? 'var(--accent-gold)'
                                : 'var(--border-subtle)',
                              color: ep.readonly ? 'var(--accent-gold)' : 'var(--text-muted)'
                            }}
                          >
                            {ep.readonly ? 'ENV · 只读' : ep.channelName}
                          </span>
                          {isActiveLeader && (
                            <span
                              className="rounded-full border px-2 py-0.5 text-xs"
                              style={{
                                borderColor: 'var(--accent-primary)',
                                color: 'var(--accent-primary)',
                                background:
                                  'color-mix(in srgb, var(--accent-primary) 10%, transparent)'
                              }}
                            >
                              当前优先
                            </span>
                          )}
                          {ep.extraParamsRaw && (
                            <span
                              className="rounded-full border px-2 py-0.5 text-xs"
                              style={{
                                borderColor: 'var(--border-subtle)',
                                color: 'var(--text-muted)'
                              }}
                            >
                              含推理参数
                            </span>
                          )}
                        </div>

                        <div
                          className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs"
                          style={{ color: 'var(--text-muted)' }}
                        >
                          <span className="font-mono break-all">{ep.model}</span>
                          <span>超时 {formatDurationSec(ep.effectiveTimeoutMs)}</span>
                          <span>成功率 {Math.round(ep.ewmaSuccessRate * 100)}%</span>
                          <span>均耗时 {ep.ewmaLatencyMs}ms</span>
                          {config.policy.sortMode === 'auto' && (
                            <span style={{ color: 'var(--accent-primary)' }}>
                              评分 {ep.autoScore.toFixed(1)}
                            </span>
                          )}
                        </div>
                      </div>

                      <span
                        className="shrink-0 rounded-full border px-2.5 py-0.5 text-xs"
                        style={{
                          borderColor:
                            ep.health === 'unconfigured' || ep.health === 'disabled'
                              ? 'var(--border-subtle)'
                              : badge.color,
                          color: badge.color,
                          background:
                            ep.health === 'unconfigured' || ep.health === 'disabled'
                              ? 'transparent'
                              : `color-mix(in srgb, ${badge.color} 10%, transparent)`
                        }}
                      >
                        {badge.label}
                      </span>
                    </div>

                    {ep.lastError && (ep.health === 'degraded' || ep.health === 'cooldown') && (
                      <div
                        className="rounded-xl border px-3 py-2 text-xs break-all"
                        style={{
                          borderColor: 'var(--accent-danger)',
                          color: 'var(--accent-danger)',
                          background: 'color-mix(in srgb, var(--accent-danger) 8%, transparent)'
                        }}
                      >
                        最近异常：{ep.lastError}
                      </div>
                    )}

                    {testResult && (
                      <div
                        className="flex flex-wrap items-center gap-2 rounded-xl border px-3 py-2 text-xs"
                        style={{
                          borderColor: testResult.ok
                            ? 'var(--accent-primary)'
                            : 'var(--accent-danger)',
                          color: testResult.ok ? 'var(--accent-primary)' : 'var(--accent-danger)',
                          background: testResult.ok
                            ? 'color-mix(in srgb, var(--accent-primary) 8%, transparent)'
                            : 'color-mix(in srgb, var(--accent-danger) 8%, transparent)'
                        }}
                      >
                        {testResult.ok ? (
                          <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                        ) : (
                          <XCircle className="h-3.5 w-3.5 shrink-0" />
                        )}
                        <span>
                          {testResult.ok
                            ? `连通正常（${testResult.latencyMs}ms）`
                            : `连通失败（${testResult.latencyMs}ms）：${testResult.error ?? '未知错误'}`}
                        </span>
                      </div>
                    )}

                    <div
                      className="flex flex-wrap items-center justify-between gap-2 border-t pt-2.5"
                      style={{ borderColor: 'var(--border-subtle)' }}
                    >
                      <div className="flex flex-wrap items-center gap-1.5">
                        {config.policy.sortMode === 'manual' && displayedEndpoints.length > 1 && (
                          <>
                            <button
                              type="button"
                              disabled={idx === 0 || Boolean(busyKey)}
                              onClick={() => void handleMoveModel(idx, -1)}
                              aria-label="上移优先级"
                              className="inline-flex min-h-8 items-center gap-1 rounded-lg border px-2 py-1 text-xs transition active:scale-95 disabled:opacity-40"
                              style={{
                                borderColor: 'var(--border-subtle)',
                                color: 'var(--text-primary)'
                              }}
                            >
                              <ArrowUp className="h-3.5 w-3.5" />
                              <span>上移</span>
                            </button>
                            <button
                              type="button"
                              disabled={idx === displayedEndpoints.length - 1 || Boolean(busyKey)}
                              onClick={() => void handleMoveModel(idx, 1)}
                              aria-label="下移优先级"
                              className="inline-flex min-h-8 items-center gap-1 rounded-lg border px-2 py-1 text-xs transition active:scale-95 disabled:opacity-40"
                              style={{
                                borderColor: 'var(--border-subtle)',
                                color: 'var(--text-primary)'
                              }}
                            >
                              <ArrowDown className="h-3.5 w-3.5" />
                              <span>下移</span>
                            </button>
                          </>
                        )}

                        <button
                          type="button"
                          disabled={Boolean(busyKey)}
                          onClick={() => void handleTestModel(ep)}
                          className="inline-flex min-h-8 items-center gap-1 rounded-lg border px-2.5 py-1 text-xs transition active:scale-95 disabled:opacity-50"
                          style={{
                            borderColor: 'var(--border-subtle)',
                            color: 'var(--text-primary)'
                          }}
                        >
                          {isTesting ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <Play className="h-3 w-3" />
                          )}
                          <span>测试连通</span>
                        </button>

                        {(ep.health === 'cooldown' || ep.health === 'degraded') && (
                          <button
                            type="button"
                            disabled={Boolean(busyKey)}
                            onClick={() => void handleResetHealth(ep)}
                            className="inline-flex min-h-8 items-center gap-1 rounded-lg border px-2.5 py-1 text-xs transition active:scale-95 disabled:opacity-50"
                            style={{
                              borderColor: 'var(--accent-gold)',
                              color: 'var(--accent-gold)'
                            }}
                          >
                            <RotateCcw className="h-3 w-3" />
                            <span>重置冷却</span>
                          </button>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          disabled={Boolean(busyKey)}
                          onClick={() => void handleToggleModel(ep)}
                          className="min-h-8 rounded-lg border px-2.5 py-1 text-xs transition active:scale-95 disabled:opacity-50"
                          style={{
                            borderColor: 'var(--border-subtle)',
                            color: 'var(--text-primary)'
                          }}
                        >
                          {ep.modelEnabled ? '禁用' : '启用'}
                        </button>
                        {!ep.readonly && (
                          <>
                            <button
                              type="button"
                              disabled={Boolean(busyKey)}
                              onClick={() => openEditModelModal(ep)}
                              className="inline-flex min-h-8 items-center gap-1 rounded-lg border px-2.5 py-1 text-xs transition active:scale-95 disabled:opacity-50"
                              style={{
                                borderColor: 'var(--border-subtle)',
                                color: 'var(--text-primary)'
                              }}
                            >
                              <Pencil className="h-3 w-3" />
                              <span>编辑</span>
                            </button>
                            <button
                              type="button"
                              disabled={Boolean(busyKey)}
                              onClick={() => void handleDeleteModel(ep)}
                              className="inline-flex min-h-8 items-center gap-1 rounded-lg border px-2.5 py-1 text-xs transition active:scale-95 disabled:opacity-50"
                              style={{
                                borderColor: 'var(--accent-danger)',
                                color: 'var(--accent-danger)'
                              }}
                            >
                              <Trash2 className="h-3 w-3" />
                              <span>删除</span>
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      ) : null}

      {/* 容灾与超时策略弹窗 */}
      <ModalSheet
        open={policyModalOpen}
        onClose={() => !busyKey && setPolicyModalOpen(false)}
        title="AI 全局容灾与超时策略"
      >
        <div className="space-y-4">
          {policyError && (
            <div
              className="rounded-xl border px-3 py-2 text-xs"
              style={{ borderColor: 'var(--accent-danger)', color: 'var(--accent-danger)' }}
            >
              {policyError}
            </div>
          )}

          <div className="space-y-1.5">
            <label className="block text-xs" style={{ color: 'var(--text-muted)' }}>
              默认请求超时（秒，1 ~ 120）
            </label>
            <input
              type="number"
              min={1}
              max={120}
              value={policyTimeoutSec}
              onChange={(e) => setPolicyTimeoutSec(e.target.value)}
              className="cyber-input w-full rounded-xl px-3.5 py-2.5 text-sm"
            />
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs" style={{ color: 'var(--text-muted)' }}>
              触发冷却的连续失败次数（1 ~ 20）
            </label>
            <input
              type="number"
              min={1}
              max={20}
              value={policyThreshold}
              onChange={(e) => setPolicyThreshold(e.target.value)}
              className="cyber-input w-full rounded-xl px-3.5 py-2.5 text-sm"
            />
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs" style={{ color: 'var(--text-muted)' }}>
              熔断冷却时长（秒，1 ~ 3600）
            </label>
            <input
              type="number"
              min={1}
              max={3600}
              value={policyCooldownSec}
              onChange={(e) => setPolicyCooldownSec(e.target.value)}
              className="cyber-input w-full rounded-xl px-3.5 py-2.5 text-sm"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              disabled={Boolean(busyKey)}
              onClick={() => setPolicyModalOpen(false)}
              className="min-h-10 rounded-xl border px-4 py-2 text-sm"
              style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-muted)' }}
            >
              取消
            </button>
            <button
              type="button"
              disabled={Boolean(busyKey)}
              onClick={() => void handleSavePolicy()}
              className="min-h-10 rounded-xl px-4 py-2 text-sm"
              style={{ background: 'var(--accent-primary)', color: 'var(--bg-base)' }}
            >
              {busyKey === 'policy' ? '保存中...' : '保存并生效'}
            </button>
          </div>
        </div>
      </ModalSheet>

      {/* 新增 / 编辑渠道弹窗 */}
      <ModalSheet
        open={channelModalOpen}
        onClose={() => !busyKey && setChannelModalOpen(false)}
        title={editingChannel ? '编辑 AI 渠道' : '新增 AI 渠道'}
      >
        <div className="space-y-4">
          {channelError && (
            <div
              className="rounded-xl border px-3 py-2 text-xs"
              style={{ borderColor: 'var(--accent-danger)', color: 'var(--accent-danger)' }}
            >
              {channelError}
            </div>
          )}

          <div className="space-y-1.5">
            <label className="block text-xs" style={{ color: 'var(--text-muted)' }}>
              渠道名称
            </label>
            <input
              type="text"
              placeholder="例如：DeepSeek 官方 / OpenRouter / 硅基流动"
              value={channelName}
              onChange={(e) => setChannelName(e.target.value)}
              className="cyber-input w-full rounded-xl px-3.5 py-2.5 text-sm"
            />
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs" style={{ color: 'var(--text-muted)' }}>
              OpenAI 兼容接口地址（Base URL）
            </label>
            <input
              type="url"
              placeholder="https://api.deepseek.com/v1"
              value={channelBaseUrl}
              onChange={(e) => setChannelBaseUrl(e.target.value)}
              className="cyber-input w-full rounded-xl px-3.5 py-2.5 font-mono text-sm"
            />
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs" style={{ color: 'var(--text-muted)' }}>
              API Key{editingChannel ? '（留空表示保持原有密钥不变）' : ''}
            </label>
            <input
              type="password"
              autoComplete="off"
              placeholder={
                editingChannel ? editingChannel.apiKeyMasked || '留空保持不变' : 'sk-...'
              }
              value={channelApiKey}
              onChange={(e) => setChannelApiKey(e.target.value)}
              className="cyber-input w-full rounded-xl px-3.5 py-2.5 font-mono text-sm"
            />
          </div>

          <label
            className="flex items-center gap-2 text-sm"
            style={{ color: 'var(--text-primary)' }}
          >
            <input
              type="checkbox"
              checked={channelEnabled}
              onChange={(e) => setChannelEnabled(e.target.checked)}
            />
            <span>启用此渠道</span>
          </label>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              disabled={Boolean(busyKey)}
              onClick={() => setChannelModalOpen(false)}
              className="min-h-10 rounded-xl border px-4 py-2 text-sm"
              style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-muted)' }}
            >
              取消
            </button>
            <button
              type="button"
              disabled={Boolean(busyKey)}
              onClick={() => void handleSaveChannel()}
              className="min-h-10 rounded-xl px-4 py-2 text-sm"
              style={{ background: 'var(--accent-primary)', color: 'var(--bg-base)' }}
            >
              {busyKey === 'channel:save' ? '保存中...' : '保存'}
            </button>
          </div>
        </div>
      </ModalSheet>

      {/* 新增 / 编辑模型弹窗 */}
      <ModalSheet
        open={modelModalOpen}
        onClose={() => !busyKey && setModelModalOpen(false)}
        title={editingModel ? '编辑 AI 模型' : '新增 AI 模型'}
      >
        <div className="space-y-4">
          {modelError && (
            <div
              className="rounded-xl border px-3 py-2 text-xs"
              style={{ borderColor: 'var(--accent-danger)', color: 'var(--accent-danger)' }}
            >
              {modelError}
            </div>
          )}

          <div className="space-y-1.5">
            <label className="block text-xs" style={{ color: 'var(--text-muted)' }}>
              所属渠道
            </label>
            <select
              value={modelChannelId}
              onChange={(e) => {
                setModelChannelId(e.target.value);
                setDiscoveredModels([]);
              }}
              className="cyber-input w-full rounded-xl px-3.5 py-2.5 text-sm"
            >
              {customChannels.map((ch) => (
                <option key={ch.id} value={ch.id}>
                  {ch.name}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <label className="text-xs" style={{ color: 'var(--text-muted)' }}>
                模型名称（请求 model 字段）
              </label>
              <button
                type="button"
                disabled={!modelChannelId || discovering}
                onClick={() => void handleDiscoverModels()}
                className="text-xs underline disabled:opacity-50"
                style={{ color: 'var(--accent-primary)' }}
              >
                {discovering ? '拉取中...' : '从渠道拉取列表'}
              </button>
            </div>
            <input
              type="text"
              placeholder="例如：deepseek-chat / gpt-4o-mini"
              value={modelName}
              onChange={(e) => setModelName(e.target.value)}
              className="cyber-input w-full rounded-xl px-3.5 py-2.5 font-mono text-sm"
            />
            {discoveredModels.length > 0 && (
              <div
                className="max-h-32 space-y-1 overflow-y-auto rounded-xl border p-2"
                style={{ borderColor: 'var(--border-subtle)' }}
              >
                <div className="flex flex-wrap gap-1.5">
                  {discoveredModels.map((item) => (
                    <button
                      key={item}
                      type="button"
                      onClick={() => setModelName(item)}
                      className="rounded-lg border px-2 py-1 font-mono text-xs transition"
                      style={{
                        borderColor:
                          modelName === item ? 'var(--accent-primary)' : 'var(--border-subtle)',
                        color: modelName === item ? 'var(--accent-primary)' : 'var(--text-primary)'
                      }}
                    >
                      {item}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label className="block text-xs" style={{ color: 'var(--text-muted)' }}>
                显示别名（可选）
              </label>
              <input
                type="text"
                placeholder="留空则显示模型名"
                value={modelLabel}
                onChange={(e) => setModelLabel(e.target.value)}
                className="cyber-input w-full rounded-xl px-3.5 py-2.5 text-sm"
              />
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs" style={{ color: 'var(--text-muted)' }}>
                单模型超时（秒，留空继承全局）
              </label>
              <input
                type="number"
                min={1}
                max={120}
                placeholder="默认继承全局"
                value={modelTimeoutSec}
                onChange={(e) => setModelTimeoutSec(e.target.value)}
                className="cyber-input w-full rounded-xl px-3.5 py-2.5 text-sm"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="text-xs" style={{ color: 'var(--text-muted)' }}>
                推理参数（JSON 对象，合并至请求体）
              </label>
              <div className="flex flex-wrap items-center gap-1.5">
                {EXTRA_PARAMS_PRESETS.map((preset) => (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => setModelExtraParams(preset.value)}
                    className="rounded-lg border px-2 py-0.5 text-xs transition"
                    style={{
                      borderColor: 'var(--border-subtle)',
                      color: 'var(--accent-gold)'
                    }}
                  >
                    {preset.label}
                  </button>
                ))}
                {modelExtraParams.trim() && (
                  <button
                    type="button"
                    onClick={() => setModelExtraParams('')}
                    className="rounded-lg border px-2 py-0.5 text-xs transition"
                    style={{
                      borderColor: 'var(--border-subtle)',
                      color: 'var(--text-muted)'
                    }}
                  >
                    清空
                  </button>
                )}
              </div>
            </div>
            <textarea
              rows={4}
              placeholder='例如：{"chat_template_kwargs": {"enable_thinking": false}}'
              value={modelExtraParams}
              onChange={(e) => setModelExtraParams(e.target.value)}
              className="cyber-input w-full rounded-xl px-3.5 py-2.5 font-mono text-xs leading-relaxed"
            />
          </div>

          <label
            className="flex items-center gap-2 text-sm"
            style={{ color: 'var(--text-primary)' }}
          >
            <input
              type="checkbox"
              checked={modelEnabled}
              onChange={(e) => setModelEnabled(e.target.checked)}
            />
            <span>启用此模型</span>
          </label>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              disabled={Boolean(busyKey)}
              onClick={() => setModelModalOpen(false)}
              className="min-h-10 rounded-xl border px-4 py-2 text-sm"
              style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-muted)' }}
            >
              取消
            </button>
            <button
              type="button"
              disabled={Boolean(busyKey)}
              onClick={() => void handleSaveModel()}
              className="min-h-10 rounded-xl px-4 py-2 text-sm"
              style={{ background: 'var(--accent-primary)', color: 'var(--bg-base)' }}
            >
              {busyKey === 'model:save' ? '保存中...' : '保存并生效'}
            </button>
          </div>
        </div>
      </ModalSheet>
    </section>
  );
}
