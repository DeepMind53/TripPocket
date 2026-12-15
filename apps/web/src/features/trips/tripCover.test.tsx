import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { resetLocalDb } from '../../data/dev';
import { setLab } from '../../data/labsStore';
import { tripRepo } from '../../data/repositories/tripRepo';
import { EmojiPicker } from './EmojiPicker';
import { TripCard } from './TripList';
import { TripCoverSample } from './TripCoverSample';

/** 실험실 tripCover (2026-12-15): 이모지 + 컨셉 배지 최대 4개 */
beforeEach(async () => {
  await resetLocalDb();
  localStorage.clear();
});
afterEach(() => setLab('tripCover', false, { silent: true }));

const makeTrip = (startDate: string, endDate: string, mark?: string) =>
  tripRepo.create({
    title: '도쿄',
    destinations: [{ name: '도쿄', kind: 'city', countryCode: 'JP' }],
    startDate,
    endDate,
    timezone: 'Asia/Tokyo',
    cover: { emoji: '🗼', color: '#FF6B4A', ...(mark ? { mark } : {}) },
  });
it('꺼져 있으면 이모지만, 켜면 이모지 모서리에 컨셉 배지', async () => {
  const trip = await makeTrip('2026-03-05', '2026-03-08', 'c:fry');
  const card = () => (
    <MemoryRouter>
      <TripCard trip={trip} onMenu={() => {}} as="div" />
    </MemoryRouter>
  );
  const { container, unmount } = render(card());
  expect(container).toHaveTextContent('🗼');
  expect(container.querySelector('.lucide-utensils-crossed')).toBeNull();
  unmount();
  setLab('tripCover', true, { silent: true });
  const again = render(card());
  await waitFor(() =>
    expect(again.container.querySelector('.lucide-utensils-crossed')).not.toBeNull(),
  );
  expect(again.container.querySelector('.lucide-tree-palm')).not.toBeNull();
  expect(again.container.querySelector('.lucide-users')).not.toBeNull();
  expect(again.container).toHaveTextContent('🗼');
});

it('여행 꾸미기: 켜면 컨셉 줄, 고르면 표시와 색이 함께 바뀐다', async () => {
  const user = userEvent.setup();
  const onMark = vi.fn();
  const onColor = vi.fn();
  const { rerender } = render(
    <EmojiPicker
      countryCodes={['JP']}
      value="🗼"
      onChange={() => {}}
      onMark={onMark}
      onColor={onColor}
    />,
  );
  expect(screen.queryByRole('group', { name: '여행 컨셉' })).toBeNull();
  setLab('tripCover', true, { silent: true });
  rerender(
    <EmojiPicker
      countryCodes={['JP']}
      value="🗼"
      onChange={() => {}}
      onMark={onMark}
      onColor={onColor}
    />,
  );
  const group = await screen.findByRole('group', { name: '여행 컨셉' });
  await user.click(within(group).getByRole('button', { name: /휴양/ }));
  expect(onMark).toHaveBeenLastCalledWith('c:r');
  expect(onColor).toHaveBeenCalledWith('#12B5A5');
  // 여러 개: 이미 고른 값에 더하고, 4개면 나머지는 못 누른다
  rerender(
    <EmojiPicker
      countryCodes={['JP']}
      value="🗼"
      onChange={() => {}}
      mark="c:frcn"
      onMark={onMark}
      onColor={onColor}
    />,
  );
  expect(within(group).getByRole('button', { name: /가족/ })).toBeDisabled();
  expect(screen.getByText('컨셉은 4개까지 고를 수 있어요')).toBeInTheDocument();
  await user.click(within(group).getByRole('button', { name: /미식/ }));
  expect(onMark).toHaveBeenLastCalledWith('c:rcn');
  expect(onColor).toHaveBeenCalledTimes(1);
});

it('[샘플]: 여러 조합 9개', () => {
  render(<TripCoverSample />);
  expect(screen.getAllByRole('listitem')).toHaveLength(9);
  expect(screen.getByText(/컨셉 4개/)).toBeInTheDocument();
  // 차오른 고리: 날짜 미정(뉴욕)·아직 0(오사카) 빼고 7개
  expect(document.querySelectorAll('path[pathLength="100"]').length).toBe(7);
});
