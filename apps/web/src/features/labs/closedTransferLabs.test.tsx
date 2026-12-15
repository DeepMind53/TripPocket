import { act, fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react';
import type { Booking, ItineraryItem, Trip } from '@trippocket/shared';
import { resetLocalDb } from '../../data/dev';
import { resetClosedDayBudget } from '../../data/closedDayHours';
import { setLab } from '../../data/labsStore';
import { settingsRepo } from '../../data/repositories/settingsRepo';
import { TransferGapNotices } from '../bookings/TransferGapNotices';
import { ClosedDayNote } from '../itinerary/ClosedDayNote';
import { closedKey, useClosedDays, useClosedDayStore } from '../itinerary/useClosedDays';
import { ClosedDayCheckSample } from './samples/ClosedDayCheckSample';
import { TransferGapSample } from './samples/TransferGapSample';

/** 실험실 3차: 쉬는 날 확인·이동 예약 확인 (2026-12-15) */
let urls: string[] = [];
beforeEach(async () => {
  await resetLocalDb();
  resetClosedDayBudget();
  useClosedDayStore.setState({}, true);
  setLab('closedDayCheck', false, { silent: true });
  setLab('transferGap', false, { silent: true });
  urls = [];
  vi.stubGlobal('fetch', async (u: string) => {
    urls.push(String(u));
    return Response.json({ found: true, name: '국립서양미술관', hours: 'Tu-Su 09:30-17:30' });
  });
});
afterEach(() => {
  vi.unstubAllGlobals();
});

const base = {
  tripId: 't',
  createdAt: '2026-12-01T00:00:00.000Z',
  updatedAt: '2026-12-01T00:00:00.000Z',
};
const museum: ItineraryItem = {
  ...base,
  id: 'm',
  date: '2026-12-21', // 월요일
  order: 'a0',
  kind: 'place',
  title: '국립서양미술관',
  place: { name: '국립서양미술관', coords: { lat: 35.7155, lng: 139.7757 }, coordsSource: 'osm' },
};
const googled: ItineraryItem = {
  ...museum,
  id: 'g',
  place: { ...museum.place, coordsSource: 'google', googlePlaceId: 'x' },
};
const noRef = { current: null };

it('쉬는 날 확인: 끄면 묻지 않고, 켜면 쉬는 요일 일정만 표시 (Google 장소는 묻지 않음, 한 번만)', async () => {
  const off = renderHook(() => useClosedDays([museum], '2026-12-21', false, false, noRef));
  expect(off.result.current.size).toBe(0);
  expect(urls).toEqual([]);

  const on = renderHook(() => useClosedDays([museum, googled], '2026-12-21', false, true, noRef));
  await waitFor(() => expect(on.result.current.get('m')).toBe('weekday'));
  expect(on.result.current.has('g')).toBe(false);
  expect(urls).toEqual(['/api/places/osm-hours']);
  expect(useClosedDayStore.getState()[closedKey('m', '2026-12-21')]).toBe('weekday');

  // 화요일은 여는 날 · 같은 장소는 기기 저장값으로 (다시 묻지 않음)
  const tue = renderHook(() =>
    useClosedDays([{ ...museum, date: '2026-12-22' }], '2026-12-22', false, true, noRef),
  );
  await waitFor(() =>
    expect(useClosedDayStore.getState()[closedKey('m', '2026-12-22')]).toBeUndefined(),
  );
  await new Promise((r) => setTimeout(r, 20));
  expect(tue.result.current.size).toBe(0);
  expect(urls).toHaveLength(1);
});

it('쉬는 날 확인: 상세 한 줄은 켰을 때만', () => {
  useClosedDayStore.setState({ [closedKey('m', '2026-12-21')]: 'weekday' });
  const { container, rerender } = render(<ClosedDayNote item={museum} />);
  expect(container).toBeEmptyDOMElement();
  act(() => setLab('closedDayCheck', true, { silent: true }));
  rerender(<ClosedDayNote item={museum} />);
  expect(screen.getByText('월요일엔 쉬는 곳일 수 있어요')).toBeInTheDocument();
});

const trip: Trip = {
  ...base,
  id: 't',
  title: '간사이',
  startDate: '2026-11-01',
  endDate: '2026-11-05',
  timezone: 'Asia/Tokyo',
  cover: {},
  destinations: [
    { name: '오사카', kind: 'city', countryCode: 'JP', coords: { lat: 34.69, lng: 135.5 } },
    { name: '교토', kind: 'city', countryCode: 'JP', coords: { lat: 35.01, lng: 135.77 } },
  ],
};
const stay = (id: string, from: string, to: string, lat: number, lng: number): Booking => ({
  ...base,
  id,
  kind: 'lodging',
  title: id,
  start: { date: from, coords: { lat, lng } },
  end: { date: to },
});
const stays = [
  stay('난바 호텔', '2026-11-01', '2026-11-03', 34.66, 135.5),
  stay('기온 료칸', '2026-11-03', '2026-11-05', 35.0, 135.77),
];

it('이동 예약 확인: 끄면 없음, 켜면 한 줄, [괜찮아요]면 사라지고 기기에 남긴다', async () => {
  const { container, rerender } = render(<TransferGapNotices trip={trip} bookings={stays} />);
  expect(container).toBeEmptyDOMElement();
  act(() => setLab('transferGap', true, { silent: true }));
  rerender(<TransferGapNotices trip={trip} bookings={stays} />);
  expect(await screen.findByText(/오사카 → 교토/)).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: '괜찮아요' }));
  await waitFor(() => expect(screen.queryByText(/오사카 → 교토/)).toBeNull());
  await waitFor(async () =>
    expect(await settingsRepo.get<string[]>('transferGap:dismissed', [])).toEqual(['t|2026-11-03']),
  );
  expect(urls).toEqual([]);
});

it('샘플: 미술관 줄 표시와 이동 예약 한 줄 (네트워크 없음)', () => {
  render(
    <>
      <ClosedDayCheckSample />
      <TransferGapSample />
    </>,
  );
  expect(screen.getByText('쉬는 날일 수도')).toBeInTheDocument();
  expect(screen.getByText('월요일엔 쉬는 곳일 수 있어요')).toBeInTheDocument();
  expect(screen.getByText(/오사카 → 교토/)).toBeInTheDocument();
  expect(urls).toEqual([]);
});
