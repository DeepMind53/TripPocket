import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { resetLocalDb } from '../../data/dev';
import { setLab } from '../../data/labsStore';
import { itemRepo } from '../../data/repositories/itemRepo';
import { tripRepo } from '../../data/repositories/tripRepo';
import { EmojiPicker } from './EmojiPicker';
import { TripCard } from './TripList';
import { TripCoverSample } from './TripCoverSample';

/** 실험실 tripCover (2026-12-14): 노선 실루엣·여권 도장·컨셉 */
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
const place = (tripId: string, date: string, lat: number, lng: number) =>
  itemRepo.create({ tripId, date, kind: 'place', title: 'p', place: { coords: { lat, lng } } });

it('꺼져 있으면 이모지, 켜면 일정 좌표로 노선을 그리고 컨셉 아이콘을 얹는다', async () => {
  const trip = await makeTrip('2099-01-01', '2099-01-03', 'concept:food');
  await place(trip.id, '2099-01-01', 35.68, 139.76);
  await place(trip.id, '2099-01-02', 35.71, 139.8);
  const { container, unmount } = render(
    <MemoryRouter>
      <TripCard trip={trip} onMenu={() => {}} as="div" />
    </MemoryRouter>,
  );
  expect(container.querySelector('svg[viewBox="0 0 56 56"]')).toBeNull();
  expect(container).toHaveTextContent('🗼');
  unmount();
  setLab('tripCover', true, { silent: true });
  const again = render(
    <MemoryRouter>
      <TripCard trip={trip} onMenu={() => {}} as="div" />
    </MemoryRouter>,
  );
  await waitFor(() =>
    expect(again.container.querySelector('svg[viewBox="0 0 56 56"] path')).not.toBeNull(),
  );
  expect(again.container.querySelector('.lucide-utensils-crossed')).not.toBeNull();
});

it('지난 여행은 도시 이름과 연·월 도장', async () => {
  setLab('tripCover', true, { silent: true });
  const trip = await makeTrip('2024-03-05', '2024-03-08');
  render(
    <MemoryRouter>
      <TripCard trip={trip} onMenu={() => {}} as="div" />
    </MemoryRouter>,
  );
  expect(await screen.findByText('24.03')).toBeInTheDocument();
  expect(screen.getAllByText('도쿄').length).toBeGreaterThan(1);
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
  expect(onMark).toHaveBeenCalledWith('concept:rest');
  expect(onColor).toHaveBeenCalledWith('#12B5A5');
});

it('[샘플]: 여러 조합 9개', () => {
  render(<TripCoverSample />);
  expect(screen.getAllByRole('listitem')).toHaveLength(9);
  expect(screen.getByText('23.11')).toBeInTheDocument();
});
