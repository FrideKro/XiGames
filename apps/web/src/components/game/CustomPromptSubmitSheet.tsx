import { useState, type ChangeEvent } from 'react';
import { MessageSquarePlus, Sparkles } from 'lucide-react';
import { ModalSheet } from '../ModalSheet';
import { Button } from '../ui';
import { triggerHaptic } from '../../lib/haptics';

export type CustomPromptMode =
  'single-text' | 'binary-dilemma' | 'multi-options' | 'secret-mission';

export interface CustomPromptSubmitSheetProps {
  mode: CustomPromptMode;
  queueCount: number;
  remaining: number;
  disabled?: boolean;
  onSubmit: (actionType: string, payload: Record<string, unknown>) => Promise<boolean> | void;
  buttonLabel?: string;
}

export function CustomPromptSubmitSheet({
  mode,
  queueCount,
  remaining,
  disabled = false,
  onSubmit,
  buttonLabel = '匿名塞内梗题'
}: CustomPromptSubmitSheetProps) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [text, setText] = useState('');
  const [optionA, setOptionA] = useState('');
  const [optionB, setOptionB] = useState('');
  const [optionC, setOptionC] = useState('');
  const [title, setTitle] = useState('');
  const [condition, setCondition] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const canOpen = !disabled && remaining > 0;

  const resetForm = () => {
    setText('');
    setOptionA('');
    setOptionB('');
    setOptionC('');
    setTitle('');
    setCondition('');
    setErrorMsg(null);
  };

  const handleConfirm = async () => {
    setErrorMsg(null);
    let actionType: string;
    let payload: Record<string, unknown>;

    if (mode === 'single-text') {
      const cleaned = text.trim();
      if (cleaned.length < 4 || cleaned.length > 80) {
        setErrorMsg('题干需在 4 到 80 个字之间');
        return;
      }
      actionType = 'submit-custom-prompt';
      payload = { text: cleaned };
    } else if (mode === 'binary-dilemma') {
      const p = text.trim();
      const a = optionA.trim();
      const b = optionB.trim();
      if (p.length < 4 || p.length > 80) {
        setErrorMsg('题干需在 4 到 80 个字之间');
        return;
      }
      if (!a || !b || a === b) {
        setErrorMsg('两个选项均需填写且不能相同');
        return;
      }
      actionType = 'submit-custom-dilemma';
      payload = { prompt: p, optionA: a, optionB: b };
    } else if (mode === 'multi-options') {
      const p = text.trim();
      const opts = Array.from(
        new Set([optionA, optionB, optionC].map((s) => s.trim()).filter(Boolean))
      );
      if (p.length < 4 || p.length > 80) {
        setErrorMsg('题干需在 4 到 80 个字之间');
        return;
      }
      if (opts.length < 2) {
        setErrorMsg('请至少填写 2 个互不相同的选项');
        return;
      }
      actionType = 'submit-custom-question';
      payload = { text: p, options: opts };
    } else {
      const t = title.trim();
      const c = condition.trim();
      if (t.length < 2 || t.length > 20) {
        setErrorMsg('任务代号需在 2 到 20 个字之间');
        return;
      }
      if (c.length < 6 || c.length > 80) {
        setErrorMsg('完成条件需在 6 到 80 个字之间');
        return;
      }
      actionType = 'submit-custom-mission';
      payload = { title: t, condition: c };
    }

    setBusy(true);
    try {
      const ok = await onSubmit(actionType, payload);
      if (ok !== false) {
        triggerHaptic('confirm');
        resetForm();
        setOpen(false);
      } else {
        setErrorMsg('提交未成功，可能待揭晓队列已满或内容不合规，请稍后重试');
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <div className="flex flex-wrap items-center justify-end gap-2">
        {queueCount > 0 && (
          <span
            className="inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs"
            style={{
              borderColor: 'var(--accent-gold)',
              color: 'var(--accent-gold)',
              background: 'color-mix(in srgb, var(--accent-gold) 10%, var(--bg-soft))'
            }}
          >
            <Sparkles className="h-3.5 w-3.5" />
            <span>本桌待揭晓内梗 {queueCount} 题</span>
          </span>
        )}
        <button
          type="button"
          disabled={!canOpen}
          onClick={() => setOpen(true)}
          className="inline-flex min-h-8 items-center gap-1.5 rounded-full border px-3 py-1 text-xs transition active:scale-[0.98] disabled:opacity-50"
          style={{
            borderColor: 'var(--border-subtle)',
            background: 'var(--bg-soft)',
            color: 'var(--text-secondary)'
          }}
        >
          <MessageSquarePlus className="h-3.5 w-3.5" />
          <span>{remaining > 0 ? `${buttonLabel}（剩 ${remaining}）` : '已达投稿上限'}</span>
        </button>
      </div>

      <ModalSheet
        open={open}
        title="匿名塞一道本桌内梗题"
        onClose={() => {
          if (!busy) setOpen(false);
        }}
      >
        <div className="space-y-4">
          <p className="text-xs leading-relaxed" style={{ color: 'var(--text-muted)' }}>
            提交后全程匿名，不会暴露作者是谁。后续换题、下一轮或他人换任务时优先登场，且默认不写入公开战报
          </p>

          {mode === 'secret-mission' ? (
            <div className="space-y-3">
              <div className="space-y-1.5">
                <label className="text-xs" style={{ color: 'var(--text-secondary)' }}>
                  任务代号（2-20 字）
                </label>
                <input
                  value={title}
                  maxLength={20}
                  placeholder="例如：反向劝酒王"
                  className="cyber-input w-full rounded-xl px-3 py-2 text-sm"
                  onChange={(e: ChangeEvent<HTMLInputElement>) => setTitle(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs" style={{ color: 'var(--text-secondary)' }}>
                  具体完成条件（6-80 字）
                </label>
                <textarea
                  rows={3}
                  value={condition}
                  maxLength={80}
                  placeholder="例如：在不直接提酒字的情况下，让两位老友主动提议再加一轮"
                  className="cyber-input w-full rounded-xl px-3 py-2 text-sm"
                  onChange={(e: ChangeEvent<HTMLTextAreaElement>) => setCondition(e.target.value)}
                />
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="space-y-1.5">
                <label className="text-xs" style={{ color: 'var(--text-secondary)' }}>
                  题干内容（4-80 字）
                </label>
                <textarea
                  rows={3}
                  value={text}
                  maxLength={80}
                  placeholder="写点只有你们这桌人秒懂的损梗或八卦..."
                  className="cyber-input w-full rounded-xl px-3 py-2 text-sm"
                  onChange={(e: ChangeEvent<HTMLTextAreaElement>) => setText(e.target.value)}
                />
              </div>
              {(mode === 'binary-dilemma' || mode === 'multi-options') && (
                <div className="space-y-2">
                  <input
                    value={optionA}
                    maxLength={36}
                    placeholder="选项 A（必填）"
                    className="cyber-input w-full rounded-xl px-3 py-2 text-sm"
                    onChange={(e: ChangeEvent<HTMLInputElement>) => setOptionA(e.target.value)}
                  />
                  <input
                    value={optionB}
                    maxLength={36}
                    placeholder="选项 B（必填）"
                    className="cyber-input w-full rounded-xl px-3 py-2 text-sm"
                    onChange={(e: ChangeEvent<HTMLInputElement>) => setOptionB(e.target.value)}
                  />
                  {mode === 'multi-options' && (
                    <input
                      value={optionC}
                      maxLength={36}
                      placeholder="选项 C（选填）"
                      className="cyber-input w-full rounded-xl px-3 py-2 text-sm"
                      onChange={(e: ChangeEvent<HTMLInputElement>) => setOptionC(e.target.value)}
                    />
                  )}
                </div>
              )}
            </div>
          )}

          {errorMsg && (
            <p className="text-xs" style={{ color: 'var(--accent-danger)' }}>
              {errorMsg}
            </p>
          )}

          <div className="flex items-center justify-end gap-2 pt-1">
            <Button variant="secondary" size="sm" disabled={busy} onClick={() => setOpen(false)}>
              取消
            </Button>
            <Button
              variant="primary"
              size="sm"
              disabled={busy}
              onClick={() => void handleConfirm()}
            >
              {busy ? '塞题中...' : '匿名塞进题库'}
            </Button>
          </div>
        </div>
      </ModalSheet>
    </>
  );
}
