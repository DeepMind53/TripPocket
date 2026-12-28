import type { Booking, ItineraryItem } from '@trippocket/shared';
import {
  bookingRowsForDay,
  isNearLodging,
  lodgingForNight,
  lodgingsOfDay,
  minutesUntil,
  lodgingDestination,
  nextItem,
  nowTimeIn,
} from './lodging';

const base = {
  tripId: 't',
  createdAt: '2026-10-22T00:00:00.000Z',
  updatedAt: '2026-10-22T00:00:00.000Z',
};
const hotel = (id: string, start: string, end: string): Booking => ({
  ...base,
  id,
  kind: 'lodging',
  title: id,
  start: { date: start },
  end: { date: end },
});

describe('그날 밤 숙소', () => {
  const bookings = [
    hotel('신주쿠', '2026-10-24', '2026-10-26'),
    hotel('하코네', '2026-10-26', '2026-10-27'),
  ];

  it('체크인 날부터 체크아웃 전날까지, 몇 번째 밤인지', () => {
    expect(lodgingForNight(bookings, '2026-10-24')).toMatchObject({ night: 1, nights: 2 });
    expect(lodgingForNight(bookings, '2026-10-25')?.booking.title).toBe('신주쿠');
    // 체크아웃 날 밤은 다음 숙소
    expect(lodgingForNight(bookings, '2026-10-26')).toMatchObject({ night: 1, nights: 1 });
    expect(lodgingForNight(bookings, '2026-10-26')?.booking.title).toBe('하코네');
    expect(lodgingForNight(bookings, '2026-10-27')).toBeNull();
  });
});

describe('다음 일정', () => {
  const item = (title: string, startTime?: string, done = false): ItineraryItem => ({
    ...base,
    id: title,
    date: '2026-10-25',
    order: 'V',
    kind: 'place',
    title,
    ...(startTime ? { startTime } : {}),
    ...(done ? { done } : {}),
  });

  it('지금 이후 첫 일정, 다녀온 건 건너뛴다', () => {
    const list = [
      item('아침', '09:00'),
      item('점심', '11:30', true),
      item('저녁', '18:00'),
      item('메모'),
    ];
    expect(nextItem(list, '10:00')?.title).toBe('저녁');
    expect(nextItem(list, '19:00')?.title).toBe('메모');
    expect(nextItem([item('끝', '09:00', true)], '08:00')).toBeNull();
  });

  it('메모·미방문은 다음 일정이 아니다 (2026-12-28)', () => {
    const memo = { ...item('환전하기', '10:30'), kind: 'note' as const };
    const skipped = { ...item('안 감', '11:00'), visit: 'skipped' as const };
    expect(nextItem([memo, skipped, item('저녁', '18:00')], '10:00')?.title).toBe('저녁');
  });

  it('숙소 길찾기: 국내는 좌표까지, 해외는 이름·주소로 (2026-12-28)', () => {
    const at = (lat: number, lng: number) => {
      const b = hotel('숙소', '2026-10-24', '2026-10-26');
      return lodgingDestination({ ...b, start: { ...b.start, coords: { lat, lng } } });
    };
    expect(at(37.56, 126.98)).toHaveProperty('coords');
    expect(at(35.68, 139.76)).not.toHaveProperty('coords');
  });

  it('여행지 시각과 남은 분', () => {
    expect(nowTimeIn('Asia/Tokyo', new Date('2026-10-25T00:30:00Z'))).toBe('09:30');
    expect(minutesUntil('10:55', '11:30')).toBe(35);
  });
});

describe('그날 예약 줄', () => {
  const b = (
    id: string,
    kind: Booking['kind'],
    start: string,
    time?: string,
    end?: string,
  ): Booking => ({
    ...base,
    id,
    kind,
    title: id,
    start: { date: start, ...(time ? { time } : {}) },
    ...(end ? { end: { date: end, time: '06:00' } } : {}),
  });

  it('숙소는 빼고, 밤 비행기는 도착일에도, 시간순', () => {
    const list = [
      b('호텔', 'lodging', '2026-10-24', undefined, '2026-10-26'),
      b('저녁', 'restaurant', '2026-10-24', '19:00'),
      b('밤비행', 'flight', '2026-10-24', '23:30', '2026-10-25'),
      b('투어', 'tour', '2026-10-24', '10:00'),
    ];
    expect(bookingRowsForDay(list, '2026-10-24').map((r) => r.booking.id)).toEqual([
      '투어',
      '저녁',
      '밤비행',
    ]);
    expect(bookingRowsForDay(list, '2026-10-25')).toEqual([
      expect.objectContaining({ part: 'arrive', time: '06:00' }),
    ]);
  });
});

describe('숙소 조식 (사용자 요청 2026-10-26)', () => {
  const stay = (details: object) =>
    ({
      id: 'h',
      tripId: 't',
      kind: 'lodging',
      title: '호텔',
      start: { date: '2026-11-01' },
      end: { date: '2026-11-04' },
      details,
    }) as unknown as Booking;
  it('체크인 다음 날 ~ 체크아웃 날 아침, 날짜를 고르면 그날만', async () => {
    const { breakfastMornings, breakfastOn } = await import('./lodging');
    expect(breakfastMornings(stay({}))).toEqual(['2026-11-02', '2026-11-03', '2026-11-04']);
    expect(breakfastOn([stay({ breakfast: true })], '2026-11-01')).toBeNull();
    expect(breakfastOn([stay({ breakfast: true })], '2026-11-04')?.title).toBe('호텔');
    expect(
      breakfastOn([stay({ breakfast: true, breakfastDates: ['2026-11-03'] })], '2026-11-02'),
    ).toBeNull();
    expect(
      breakfastOn([stay({ breakfast: true, breakfastDates: ['2026-11-03'] })], '2026-11-03'),
    ).not.toBeNull();
    expect(breakfastOn([stay({ breakfast: false })], '2026-11-02')).toBeNull();
  });
});

describe('숙소 근처 (2026-11-25)', () => {
  const hotel = {
    id: 'h',
    kind: 'lodging',
    title: '호텔',
    start: { date: '2026-11-01', coords: { lat: 35.69, lng: 139.7 } },
    end: { date: '2026-11-03' },
  } as Booking;
  const at = (lat: number, kind: ItineraryItem['kind'] = 'food') =>
    ({
      id: 'i',
      kind,
      title: 't',
      place: { name: 't', coords: { lat, lng: 139.7 } },
    }) as ItineraryItem;
  it('직선 1km 안이면 근처, 넘으면 아님 · 숙소 일정·메모·좌표 없는 일정은 빼고', () => {
    expect(isNearLodging(at(35.695), [hotel])).toBe(true); // 약 0.56km
    expect(isNearLodging(at(35.71), [hotel])).toBe(false); // 약 2.2km
    expect(isNearLodging(at(35.69, 'lodging'), [hotel])).toBe(false);
    expect(isNearLodging({ id: 'x', kind: 'food', title: 'x' } as ItineraryItem, [hotel])).toBe(
      false,
    );
  });
  it('예약에 좌표가 없으면(해외 숙소) 그 숙소 일정의 좌표로 (2026-12-16)', () => {
    const bare = { ...hotel, start: { date: hotel.start.date } };
    expect(isNearLodging(at(35.695), [bare])).toBe(false);
    expect(isNearLodging(at(35.695), [bare], new Map([[bare.id, hotel.start.coords!]]))).toBe(true);
  });
  it('그날 숙소: 아침에 나오는 숙소 먼저, 오늘 밤 숙소 다음 (옮기는 날 둘 다)', () => {
    const next = {
      ...hotel,
      id: 'n',
      title: '료칸',
      start: { date: '2026-11-03' },
      end: { date: '2026-11-05' },
    } as Booking;
    expect(lodgingsOfDay([hotel, next], '2026-11-03').map((b) => b.id)).toEqual(['h', 'n']);
    expect(lodgingsOfDay([hotel, next], '2026-11-02').map((b) => b.id)).toEqual(['h']);
  });
});
