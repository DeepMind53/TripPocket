import type { Booking, ItineraryItem, Trip } from '@trippocket/shared';
import { transferGaps } from './transferGap';

const base = {
  tripId: 't',
  createdAt: '2026-10-22T00:00:00.000Z',
  updatedAt: '2026-10-22T00:00:00.000Z',
};
const OSAKA = { lat: 34.69, lng: 135.5 };
const KYOTO = { lat: 35.01, lng: 135.77 };
const trip: Pick<Trip, 'startDate' | 'endDate' | 'destinations'> = {
  startDate: '2026-11-01',
  endDate: '2026-11-05',
  destinations: [
    { name: '오사카', kind: 'city', countryCode: 'JP', coords: OSAKA },
    { name: '교토', kind: 'city', countryCode: 'JP', coords: KYOTO },
  ],
};
const hotel = (id: string, start: string, end: string, at: typeof OSAKA): Booking => ({
  ...base,
  id,
  kind: 'lodging',
  title: id,
  start: { date: start, coords: at },
  end: { date: end },
});
const stays = [
  hotel('난바 호텔', '2026-11-01', '2026-11-03', OSAKA),
  hotel('기온 료칸', '2026-11-03', '2026-11-05', KYOTO),
];
const ride = (kind: Booking['kind'], start: string, end?: string): Booking => ({
  ...base,
  id: `${kind}-${start}`,
  kind,
  title: kind,
  start: { date: start },
  ...(end ? { end: { date: end } } : {}),
});
type Item = Pick<ItineraryItem, 'date' | 'kind' | 'transport' | 'deletedAt'>;

describe('이동 예약 확인', () => {
  it('숙소 도시가 바뀌는 날 이동 예약이 없으면 알린다', () => {
    expect(transferGaps(trip, stays, [])).toEqual([
      { date: '2026-11-03', from: '오사카', to: '교토' },
    ]);
  });

  it('같은 도시 숙소끼리는 알리지 않는다', () => {
    const same = [stays[0]!, hotel('우메다 호텔', '2026-11-03', '2026-11-05', OSAKA)];
    expect(transferGaps(trip, same, [])).toEqual([]);
  });

  it('그날 기차·항공 예약이 있으면 알리지 않는다', () => {
    expect(transferGaps(trip, [...stays, ride('train', '2026-11-03')], [])).toEqual([]);
    expect(transferGaps(trip, [...stays, ride('flight', '2026-11-02', '2026-11-03')], [])).toEqual(
      [],
    );
  });

  it('렌터카가 그날을 덮으면 알리지 않는다', () => {
    expect(transferGaps(trip, [...stays, ride('car', '2026-11-02', '2026-11-04')], [])).toEqual([]);
    // 다른 날 렌터카는 소용없다
    expect(
      transferGaps(trip, [...stays, ride('car', '2026-11-04', '2026-11-05')], []),
    ).toHaveLength(1);
  });

  it('그날 이동 일정이 있으면 알리지 않는다 (걷기·지운 일정은 빼고)', () => {
    const move: Item = { date: '2026-11-03', kind: 'transport', transport: { mode: 'train' } };
    expect(transferGaps(trip, stays, [move])).toEqual([]);
    const walk: Item = { ...move, transport: { mode: 'walk' } };
    const gone: Item = { ...move, deletedAt: '2026-10-30T00:00:00.000Z' };
    expect(transferGaps(trip, stays, [walk, gone])).toHaveLength(1);
  });

  it('지운 예약·도시를 모르는 숙소는 건너뛴다', () => {
    const deleted = { ...ride('train', '2026-11-03'), deletedAt: '2026-10-30T00:00:00.000Z' };
    expect(transferGaps(trip, [...stays, deleted], [])).toHaveLength(1);
    const one = { ...trip, destinations: [trip.destinations[0]!] };
    expect(transferGaps(one, stays, [])).toEqual([]);
  });
});
