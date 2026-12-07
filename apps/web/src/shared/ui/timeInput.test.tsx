import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { timeOf, typeTime } from '../../test/time';
import { TimeInput } from './TimeInput';

function Host({ start = '', onValue }: { start?: string; onValue?: (v: string) => void }) {
  const [v, setV] = useState(start);
  return (
    <label>
      시작
      <TimeInput
        id="t"
        value={v}
        onChange={(x) => {
          setV(x);
          onValue?.(x);
        }}
      />
    </label>
  );
}

describe('시간 입력 — 시·분 따로 (2026-12-07)', () => {
  it('시 칸·분 칸에 따로 친다', async () => {
    const user = userEvent.setup();
    const seen: string[] = [];
    render(<Host onValue={(v) => seen.push(v)} />);
    await typeTime(user, screen.getByLabelText('시작'), '0905');
    expect(seen.at(-1)).toBe('09:05');
    expect(timeOf(screen.getByLabelText('시작'))).toBe('09:05');
  });

  it('분 칸만 눌러 분만 고친다, 시는 그대로', async () => {
    const user = userEvent.setup();
    const seen: string[] = [];
    render(<Host start="14:00" onValue={(v) => seen.push(v)} />);
    await user.click(screen.getByLabelText('분'));
    await user.keyboard('30');
    expect(seen.at(-1)).toBe('14:30');
    await user.click(screen.getByLabelText('시작'));
    await user.keyboard('9');
    expect(seen.at(-1)).toBe('09:30');
  });

  it('치는 동안 [확인]이 보이고 누르면 닫힌다, 시를 지우면 시간도 지운다', async () => {
    const user = userEvent.setup();
    const seen: string[] = [];
    render(<Host start="14:00" onValue={(v) => seen.push(v)} />);
    expect(screen.queryByRole('button', { name: '확인' })).toBeNull();
    await user.click(screen.getByLabelText('시작'));
    await user.click(screen.getByRole('button', { name: '확인' }));
    expect(screen.queryByRole('button', { name: '확인' })).toBeNull();
    await user.clear(screen.getByLabelText('시작'));
    expect(seen.at(-1)).toBe('');
  });
});

it('시를 두 자리 치면 분 칸으로 넘어가고, "0930"을 한 번에 붙여 넣어도 알아본다', async () => {
  const user = userEvent.setup();
  const seen: string[] = [];
  render(<Host onValue={(v) => seen.push(v)} />);
  await user.type(screen.getByLabelText('시작'), '18');
  expect(screen.getByLabelText('분')).toHaveFocus();
  expect(seen.at(-1)).toBe('18:00');
  await user.clear(screen.getByLabelText('시작'));
  await user.click(screen.getByLabelText('시작'));
  await user.paste('0930');
  expect(seen.at(-1)).toBe('09:30');
  expect(timeOf(screen.getByLabelText('시작'))).toBe('09:30');
});
