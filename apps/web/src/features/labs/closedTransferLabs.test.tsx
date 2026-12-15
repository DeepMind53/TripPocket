import { render, renderHook, screen, waitFor } from '@testing-library/react';
import type { ItineraryItem } from '@trippocket/shared';
import { resetLocalDb } from '../../data/dev';
import { resetClosedDayBudget } from '../../data/closedDayHours';
import { ClosedDayNote } from '../itinerary/ClosedDayNote';
import { closedKey, useClosedDays, useClosedDayStore } from '../itinerary/useClosedDays';
import { ClosedDayCheckSample } from './samples/ClosedDayCheckSample';

/** 쉬는 날 확인 (2026-12-15 실험실 → 정식, 늘 켜짐) */
let urls: string[] = [];
beforeEach(async () => {
  await resetLocalDb();
  resetClosedDayBudget();
  useClosedDayStore.setState({}, true);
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

it('쉬는 날 확인: 상세 한 줄', () => {
  useClosedDayStore.setState({ [closedKey('m', '2026-12-21')]: 'weekday' });
  render(<ClosedDayNote item={museum} />);
  expect(screen.getByText('월요일엔 쉬는 곳일 수 있어요')).toBeInTheDocument();
});

it('샘플: 미술관 줄 표시 (네트워크 없음)', () => {
  render(<ClosedDayCheckSample />);
  expect(screen.getByText('쉬는 날일 수도')).toBeInTheDocument();
  expect(screen.getByText('월요일엔 쉬는 곳일 수 있어요')).toBeInTheDocument();
  expect(urls).toEqual([]);
});
