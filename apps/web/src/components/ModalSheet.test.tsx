import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { ModalSheet } from './ModalSheet';

describe('ModalSheet', () => {
  it('open 为 false 时不渲染，为 true 时展示标题与内容', () => {
    const { rerender } = render(
      <ModalSheet open={false} onClose={() => {}} title="测试弹窗">
        <div>弹窗正文</div>
      </ModalSheet>
    );
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    rerender(
      <ModalSheet open={true} onClose={() => {}} title="测试弹窗">
        <div>弹窗正文</div>
      </ModalSheet>
    );
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(screen.getByText('测试弹窗')).toBeInTheDocument();
    expect(screen.getByText('弹窗正文')).toBeInTheDocument();
  });

  it('支持 Escape 与点击遮罩关闭，disableBackdropClose 为 true 时阻止两者关闭', () => {
    const onClose = vi.fn();
    const { rerender } = render(
      <ModalSheet open={true} onClose={onClose} title="普通弹窗">
        <div>正文</div>
      </ModalSheet>
    );

    fireEvent.keyDown(window, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('dialog'));
    expect(onClose).toHaveBeenCalledTimes(2);

    onClose.mockClear();
    rerender(
      <ModalSheet open={true} onClose={onClose} title="锁定弹窗" disableBackdropClose={true}>
        <div>正文</div>
      </ModalSheet>
    );

    fireEvent.keyDown(window, { key: 'Escape' });
    fireEvent.click(screen.getByRole('dialog'));
    expect(onClose).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: '关闭弹窗' }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('嵌套多个弹层时保持页面滚动锁定，全部关闭后才恢复 overflow', () => {
    const { rerender } = render(
      <>
        <ModalSheet open={true} onClose={() => {}} title="外层弹窗">
          <div>外层</div>
        </ModalSheet>
        <ModalSheet open={true} onClose={() => {}} title="内层弹窗">
          <div>内层</div>
        </ModalSheet>
      </>
    );
    expect(document.body.style.overflow).toBe('hidden');

    rerender(
      <>
        <ModalSheet open={true} onClose={() => {}} title="外层弹窗">
          <div>外层</div>
        </ModalSheet>
        <ModalSheet open={false} onClose={() => {}} title="内层弹窗">
          <div>内层</div>
        </ModalSheet>
      </>
    );
    expect(document.body.style.overflow).toBe('hidden');

    rerender(
      <>
        <ModalSheet open={false} onClose={() => {}} title="外层弹窗">
          <div>外层</div>
        </ModalSheet>
        <ModalSheet open={false} onClose={() => {}} title="内层弹窗">
          <div>内层</div>
        </ModalSheet>
      </>
    );
    expect(document.body.style.overflow).toBe('');
  });

  it('标题栏下拉超过阈值触发关闭，微小下滑或禁用背景关闭时不关闭', () => {
    const onClose = vi.fn();
    const { rerender } = render(
      <ModalSheet open={true} onClose={onClose} title="手势弹窗">
        <div>正文</div>
      </ModalSheet>
    );

    const header = screen.getByText('手势弹窗');
    fireEvent.pointerDown(header, { pointerId: 1, clientY: 100, button: 0, pointerType: 'touch' });
    fireEvent.pointerMove(header, { pointerId: 1, clientY: 120, pointerType: 'touch' });
    fireEvent.pointerUp(header, { pointerId: 1, clientY: 120, pointerType: 'touch' });
    expect(onClose).not.toHaveBeenCalled();

    fireEvent.pointerDown(header, { pointerId: 2, clientY: 100, button: 0, pointerType: 'touch' });
    fireEvent.pointerMove(header, { pointerId: 2, clientY: 210, pointerType: 'touch' });
    fireEvent.pointerUp(header, { pointerId: 2, clientY: 210, pointerType: 'touch' });
    expect(onClose).toHaveBeenCalledTimes(1);

    onClose.mockClear();
    rerender(
      <ModalSheet open={true} onClose={onClose} title="锁定弹窗" disableBackdropClose={true}>
        <div>正文</div>
      </ModalSheet>
    );
    const lockedHeader = screen.getByText('锁定弹窗');
    fireEvent.pointerDown(lockedHeader, {
      pointerId: 3,
      clientY: 100,
      button: 0,
      pointerType: 'touch'
    });
    fireEvent.pointerMove(lockedHeader, { pointerId: 3, clientY: 220, pointerType: 'touch' });
    fireEvent.pointerUp(lockedHeader, { pointerId: 3, clientY: 220, pointerType: 'touch' });
    expect(onClose).not.toHaveBeenCalled();
  });
});
