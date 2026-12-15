import { useState } from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { expect, it } from 'vitest';
import { wavelengthModule, wavelengthConfigFields } from '@xigames/games';
import { DynamicConfigForm } from '../../components/DynamicConfigForm';
import { WavelengthPreview } from './WavelengthPreview';

function Lobby({
  seats,
  initial = wavelengthModule.defaultConfig
}: {
  seats: number;
  initial?: Record<string, unknown>;
}) {
  const [config, setConfig] = useState(initial);
  return (
    <>
      <WavelengthPreview config={config} seats={seats} />
      <DynamicConfigForm
        gameId="wavelength"
        fields={wavelengthConfigFields}
        value={config}
        onChange={setConfig}
      />
    </>
  );
}

it('按大厅人数预览标准、尽兴与快速局，手动 24 轮封顶', () => {
  const { rerender } = render(<Lobby seats={8} />);
  const mode = screen.getByRole('option', { name: /标准/ }).closest('select')!;
  expect(screen.getByRole('status')).toHaveTextContent('8 人预计 8 轮');
  expect(screen.queryByText('总轮数')).not.toBeInTheDocument();
  fireEvent.change(mode, { target: { value: 'extended' } });
  rerender(<Lobby seats={12} />);
  expect(screen.getByRole('status')).toHaveTextContent('12 人预计 24 轮');
  fireEvent.change(mode, { target: { value: 'quick' } });
  expect(screen.getByRole('status')).toHaveTextContent('12 人预计 4 轮');
  fireEvent.change(mode, { target: { value: 'manual' } });
  const plus = screen.getByRole('button', { name: '增加 总轮数' });
  for (let i = 4; i < 24; i++) fireEvent.click(plus);
  expect(plus).toBeDisabled();
  expect(screen.getByRole('status')).toHaveTextContent('12 人预计 24 轮');
});

it('你真的了解我吗限制 3～12 人，可多选本地专属主题', () => {
  const { rerender } = render(<Lobby seats={2} />);
  const mode = screen.getByRole('option', { name: /你真的了解我吗/ }).closest('select')!;
  fireEvent.change(mode, { target: { value: 'know_me' } });
  expect(screen.getByRole('status')).toHaveTextContent('需 3～12 人');
  expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
  for (const theme of ['私房钱', '前任边界']) fireEvent.click(screen.getByText(theme));
  rerender(<Lobby seats={3} />);
  expect(screen.getByRole('status')).toHaveTextContent('3 人预计 3 轮');
  for (const theme of ['私房钱', '前任边界'])
    expect(screen.getByText(theme)).toHaveAttribute('aria-pressed', 'true');
  rerender(<Lobby seats={13} />);
  expect(screen.getByRole('status')).toHaveTextContent('需 3～12 人');
  fireEvent.change(mode, { target: { value: 'classic' } });
  expect(screen.getByRole('textbox')).toHaveValue('');
});

it('只有显式轮数的旧房按手动显示，切回标准时忽略旧值', () => {
  render(<Lobby seats={6} initial={{ rounds: 9 }} />);
  const mode = screen.getByRole('option', { name: /手动/ }).closest('select')!;
  expect(mode).toHaveValue('manual');
  expect(screen.getByRole('status')).toHaveTextContent('6 人预计 9 轮');
  fireEvent.change(mode, { target: { value: 'standard' } });
  expect(screen.getByRole('status')).toHaveTextContent('6 人预计 6 轮');
});

it('全桌仅匿名可猜人，切到实名清除猜人设置，共用本地题库', () => {
  const { rerender } = render(<Lobby seats={2} />);
  const mode = screen.getByRole('option', { name: /全桌三观/ }).closest('select')!;
  fireEvent.change(mode, { target: { value: 'table' } });
  expect(screen.getByRole('status')).toHaveTextContent('全桌三观需 3～12 人');
  expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
  fireEvent.click(screen.getByText('私房钱'));
  rerender(<Lobby seats={12} />);
  expect(screen.getByRole('status')).toHaveTextContent('12 人预计 12 轮');
  const visibility = screen.getByRole('option', { name: /实名/ }).closest('select')!;
  expect(visibility).toHaveValue('anonymous');
  const toggle = () => screen.queryByRole('switch', { name: /猜/ });
  expect(toggle()).toHaveAttribute('aria-checked', 'false');
  fireEvent.click(toggle()!);
  expect(screen.getByRole('status')).toHaveTextContent('可猜极端刻度');
  fireEvent.change(visibility, { target: { value: 'named' } });
  expect(toggle()).not.toBeInTheDocument();
  expect(screen.getByRole('status')).toHaveTextContent('实名揭晓');
  fireEvent.change(visibility, { target: { value: 'anonymous' } });
  expect(toggle()).toHaveAttribute('aria-checked', 'false');
  fireEvent.change(mode, { target: { value: 'know_me' } });
  expect(screen.getByText('私房钱')).toHaveAttribute('aria-pressed', 'true');
  expect(screen.queryByRole('option', { name: /实名/ })).not.toBeInTheDocument();
});
