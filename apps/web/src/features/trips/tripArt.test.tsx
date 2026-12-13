import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { setLab } from '../../data/labsStore';
import { TripMark } from '../../shared/ui';
import { CITY_PICS, PICS } from '../../shared/art/pics';
import { EmojiPicker } from './EmojiPicker';

const jeju = [{ name: '제주', kind: 'city' as const, countryCode: 'KR' }];

afterEach(() => setLab('tripArt', false, { silent: true }));

it('여행 그림: 켜면 실물·스케치 선택 + 도시 그림 → 나라 그림 줄, 고르면 그림 표시를 저장 (이모지는 그대로)', async () => {
  setLab('tripArt', true, { silent: true });
  const user = userEvent.setup();
  const onChange = vi.fn();
  const onMark = vi.fn();
  render(
    <EmojiPicker
      countryCodes={['KR']}
      value="🧳"
      onChange={onChange}
      mark={undefined}
      onMark={onMark}
      destinations={jeju}
    />,
  );
  const city = await screen.findByRole('group', { name: '여행 도시 그림' });
  const codes = CITY_PICS.jeju!;
  const first = within(city).getAllByRole('button')[0]!;
  expect(first).toHaveAccessibleName(PICS[codes[0]!]![0]);
  expect(screen.getByRole('radio', { name: '실물' })).toBeChecked();
  await user.click(first);
  expect(onChange).toHaveBeenCalledWith('🧳');
  expect(onMark).toHaveBeenLastCalledWith(`art:${codes[0]}-p`);
  await user.click(screen.getByRole('radio', { name: '스케치' }));
  await user.click(within(city).getAllByRole('button')[0]!);
  expect(onMark).toHaveBeenLastCalledWith(`art:${codes[0]}-s`);
});

it('여행 그림: 끄면 그림 줄이 없다', () => {
  render(
    <EmojiPicker
      countryCodes={['KR']}
      value="🧳"
      onChange={() => {}}
      mark={undefined}
      onMark={() => {}}
      destinations={jeju}
    />,
  );
  expect(screen.queryByRole('group', { name: '여행 도시 그림' })).not.toBeInTheDocument();
});

it('사진 그림을 고른 여행은 그림 파일로 보인다', async () => {
  const code = CITY_PICS.jeju![0]!;
  const { container } = render(<TripMark cover={{ emoji: '🗿', mark: `art:${code}-s` }} />);
  await waitFor(() => expect(container.querySelector('img')).not.toBeNull());
  expect(container.querySelector('img')!.getAttribute('src')).toMatch(
    new RegExp(`^/art/${code}-s\\.`),
  );
});

it('그림을 고른 여행은 그림으로, 모르는 그림이면 이모지로 보인다', async () => {
  const { container, rerender } = render(
    <TripMark cover={{ emoji: '🗿', mark: 'art:k-hareubang' }} />,
  );
  await screen.findByText((_, el) => el?.tagName.toLowerCase() === 'svg');
  expect(container.querySelector('svg')).not.toBeNull();
  rerender(<TripMark cover={{ emoji: '🗿', mark: 'art:nope' }} />);
  expect(await screen.findByText('🗿')).toBeInTheDocument();
});
