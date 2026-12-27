import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { SecretCard } from './SecretCard';

describe('SecretCard', () => {
  it('默认加密隐藏词卡，按住显示秘密词条，松手后立即隐藏', () => {
    render(<SecretCard title="你的身份词卡" secretText="珍珠奶茶" />);

    expect(screen.getByText('[ 机密内容已隐藏 · 长按查看 ]')).toBeInTheDocument();
    expect(screen.queryByText('珍珠奶茶')).not.toBeInTheDocument();

    const trigger = screen.getByText('[ 机密内容已隐藏 · 长按查看 ]');
    fireEvent.pointerDown(trigger, { pointerId: 1 });
    expect(screen.getByText('珍珠奶茶')).toBeInTheDocument();
    expect(screen.getByText('正在查看 · 松手立即隐藏')).toBeInTheDocument();

    fireEvent.pointerUp(screen.getByText('珍珠奶茶'), { pointerId: 1 });
    expect(screen.queryByText('珍珠奶茶')).not.toBeInTheDocument();
    expect(screen.getByText('[ 机密内容已隐藏 · 长按查看 ]')).toBeInTheDocument();
  });

  it('secretText 为 null 时展示白板兜底文案', () => {
    render(<SecretCard title="你的身份词卡" secretText={null} />);

    fireEvent.pointerDown(screen.getByText('[ 机密内容已隐藏 · 长按查看 ]'), { pointerId: 1 });
    expect(screen.getByText('你是白板（无词）')).toBeInTheDocument();
  });

  it('触屏纵向滑动超过阈值或窗口失焦时立即隐藏底牌', () => {
    render(<SecretCard title="你的身份词卡" secretText="麻辣香锅" />);

    const card = screen.getByRole('button', { name: /你的身份词卡/ });
    fireEvent.pointerDown(card, {
      pointerId: 1,
      pointerType: 'touch',
      clientX: 120,
      clientY: 200
    });
    expect(screen.getByText('麻辣香锅')).toBeInTheDocument();

    fireEvent.pointerMove(card, {
      pointerId: 99,
      pointerType: 'touch',
      isPrimary: false,
      clientX: 120,
      clientY: 260
    });
    fireEvent.pointerUp(card, {
      pointerId: 99,
      pointerType: 'touch',
      isPrimary: false
    });
    expect(screen.getByText('麻辣香锅')).toBeInTheDocument();

    fireEvent.pointerMove(card, {
      pointerId: 1,
      pointerType: 'touch',
      clientX: 122,
      clientY: 220
    });
    expect(screen.queryByText('麻辣香锅')).not.toBeInTheDocument();

    fireEvent.pointerDown(card, {
      pointerId: 2,
      pointerType: 'touch',
      clientX: 120,
      clientY: 200
    });
    expect(screen.getByText('麻辣香锅')).toBeInTheDocument();

    fireEvent.blur(window);
    expect(screen.queryByText('麻辣香锅')).not.toBeInTheDocument();
  });
});
