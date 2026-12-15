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

it('只有显式轮数的旧房按手动显示，切回标准时忽略旧值', () => {
  render(<Lobby seats={6} initial={{ rounds: 9 }} />);
  const mode = screen.getByRole('option', { name: /手动/ }).closest('select')!;
  expect(mode).toHaveValue('manual');
  expect(screen.getByRole('status')).toHaveTextContent('6 人预计 9 轮');
  fireEvent.change(mode, { target: { value: 'standard' } });
  expect(screen.getByRole('status')).toHaveTextContent('6 人预计 6 轮');
});
