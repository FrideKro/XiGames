import { useCallback, useEffect, useRef, useState } from 'react';

type Config = Record<string, unknown>;
type Draft = { value: Config; saved: boolean };

export function useLobbyConfig(
  serverConfig: Config | undefined,
  save: (config: Config) => Promise<boolean>,
  launch: () => Promise<boolean>
) {
  const [draft, setDraft] = useState<Draft | null>(null);
  const latest = useRef<Draft | null>(null);
  const [saving, setSaving] = useState(false);
  const [starting, setStarting] = useState(false);
  const pending = useRef<{ start: boolean } | null>(null);

  const updateDraft = useCallback((next: Draft | null) => {
    latest.current = next;
    setDraft(next);
  }, []);

  const reset = useCallback(() => {
    pending.current = null;
    setSaving(false);
    setStarting(false);
    updateDraft(null);
  }, [updateDraft]);

  // 保存 ACK 先于快照到达。等服务端回显（文本会去掉首尾空白）后再交还表单控制权
  useEffect(() => {
    if (!serverConfig || !draft?.saved || latest.current !== draft) return;
    const echoed = Object.entries(draft.value).every(([key, value]) =>
      Object.is(serverConfig[key], typeof value === 'string' ? value.trim() : value)
    );
    if (echoed) updateDraft(null);
  }, [draft, serverConfig, updateDraft]);

  const submit = async (start: boolean) => {
    if (start) setStarting(true);
    // 保存中也能继续编辑或请求开局，复用在途请求并在开局前补交更新的草稿
    if (pending.current) {
      if (start) pending.current.start = true;
      return;
    }
    const operation = { start };
    pending.current = operation;
    try {
      while (latest.current && !latest.current.saved) {
        const submitted = latest.current;
        setSaving(true);
        const ok = await save(submitted.value);
        if (!ok || pending.current !== operation) return;
        if (latest.current === submitted) updateDraft({ ...submitted, saved: true });
        if (!operation.start) return;
      }
      setSaving(false);
      if (operation.start) await launch();
    } finally {
      if (pending.current === operation) {
        pending.current = null;
        setSaving(false);
        setStarting(false);
      }
    }
  };

  return {
    value: draft?.value ?? serverConfig ?? {},
    dirty: Boolean(draft && !draft.saved),
    change: (value: Config) => {
      if (!pending.current?.start) updateDraft({ value, saved: false });
    },
    saving,
    starting,
    reset,
    submit
  };
}
