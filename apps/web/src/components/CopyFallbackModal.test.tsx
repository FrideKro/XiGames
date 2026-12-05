import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { CopyFallbackModal } from './CopyFallbackModal';

describe('CopyFallbackModal', () => {
  it('text 为 null 时不渲染，传入文本时展示只读文本框并支持关闭', () => {
    const onClose = vi.fn();
    const { rerender } = render(<CopyFallbackModal text={null} onClose={onClose} />);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    rerender(
      <CopyFallbackModal
        text="https://example.com/j/abc123"
        title="复制邀请链接"
        onClose={onClose}
      />
    );
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(screen.getByText('复制邀请链接')).toBeInTheDocument();

    const textarea = screen.getByRole('textbox') as HTMLTextAreaElement;
    expect(textarea).toHaveAttribute('readonly');
    expect(textarea.value).toBe('https://example.com/j/abc123');

    fireEvent.click(screen.getByRole('button', { name: '完成' }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
