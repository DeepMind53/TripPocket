import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { setLab } from '../../data/labsStore';
import { TripMark } from '../../shared/ui';
import { EmojiPicker } from './EmojiPicker';

const jeju = [{ name: '제주', kind: 'city' as const, countryCode: 'KR' }];

afterEach(() => setLab('tripArt', false, { silent: true }));

it('여행 그림: 켜면 도시 그림 → 나라 그림 줄, 고르면 그림 표시와 대신 이모지를 함께 저장', async () => {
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
  expect(
    within(city)
      .getAllByRole('button')
      .map((b) => b.getAttribute('aria-label')),
  ).toEqual(['돌하르방', '감귤', '한라산']);
  expect(screen.getByRole('group', { name: '여행 나라 그림' })).toBeInTheDocument();
  await user.click(within(city).getByRole('button', { name: '돌하르방' }));
  expect(onChange).toHaveBeenCalledWith('🗿');
  expect(onMark).toHaveBeenCalledWith('art:k-hareubang');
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

it('그림을 고른 여행은 그림으로, 모르는 그림이면 이모지로 보인다', async () => {
  const { container, rerender } = render(
    <TripMark cover={{ emoji: '🗿', mark: 'art:k-hareubang' }} />,
  );
  await screen.findByText((_, el) => el?.tagName.toLowerCase() === 'svg');
  expect(container.querySelector('svg')).not.toBeNull();
  rerender(<TripMark cover={{ emoji: '🗿', mark: 'art:nope' }} />);
  expect(await screen.findByText('🗿')).toBeInTheDocument();
});
