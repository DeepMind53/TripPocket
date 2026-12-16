import type { Booking } from '@trippocket/shared';
import { describe, expect, it } from 'vitest';
import {
  bookingsToPlan,
  draftPatch,
  fitPoints,
  isAirportStop,
  legacyCarItems,
  pairDrafts,
  planDraftsFromBooking,
  timeSlotIndex,
} from './bookingPlan';

const base = {
  tripId: 't',
  createdAt: '2026-10-01T00:00:00.000Z',
  updatedAt: '2026-10-01T00:00:00.000Z',
  rev: 0,
} as const;
const arrive = (a: string) => `${a} 도착`;

describe('예약 → 일정표 (처음 한 번)', () => {
  it('숙소: 이름 검색으로 고른 좌표가 일정 장소로 (숙소 방향·지도 핀, 2026-11-24)', () => {
    const b: Booking = {
      ...base,
      id: 'h',
      kind: 'lodging',
      title: '호텔 그레이스리 신주쿠',
      start: { date: '2026-11-01', time: '15:00', coords: { lat: 35.69, lng: 139.7 } },
      end: { date: '2026-11-03', time: '11:00' },
    };
    const [d] = planDraftsFromBooking(b, arrive);
    expect(d?.place?.coords).toEqual({ lat: 35.69, lng: 139.7 });
  });

  it('픽업 타는 곳·투어 만나는 곳의 좌표도 일정 장소로 (2026-11-24)', () => {
    const pickup: Booking = {
      ...base,
      id: 'p',
      kind: 'transfer',
      title: '공항 픽업',
      start: {
        date: '2026-11-01',
        place: '나리타국제공항 T1',
        coords: { lat: 35.77, lng: 140.39 },
      },
    };
    expect(planDraftsFromBooking(pickup, arrive)[0]?.place).toMatchObject({
      name: '나리타국제공항 T1',
      coords: { lat: 35.77, lng: 140.39 },
    });
    const tour: Booking = {
      ...base,
      id: 'u',
      kind: 'tour',
      title: '근교 투어',
      start: { date: '2026-11-02', coords: { lat: 35.68, lng: 139.76 } },
      details: { meetingPoint: '도쿄역 마루노우치 북쪽 출구' },
    };
    expect(planDraftsFromBooking(tour, arrive)[0]?.place).toMatchObject({
      name: '도쿄역 마루노우치 북쪽 출구',
      coords: { lat: 35.68, lng: 139.76 },
    });
  });

  it('항공: 출발 공항(탑승 시각) + 도착 공항(도착 시각), 공항 좌표로 지도 핀', () => {
    const b: Booking = {
      ...base,
      id: 'f',
      kind: 'flight',
      title: '대한항공 KE703',
      start: { date: '2026-11-01', time: '09:10', place: 'ICN' },
      end: { date: '2026-11-01', time: '11:30', place: 'NRT' },
    };
    const [dep, arr] = planDraftsFromBooking(b, arrive);
    expect(dep).toMatchObject({
      date: '2026-11-01',
      startTime: '09:10',
      kind: 'transport',
      bookingId: 'f',
      transport: { mode: 'flight', from: 'ICN', to: 'NRT' },
      place: { name: '인천국제공항' },
    });
    expect(dep?.place?.coords?.lat).toBeCloseTo(37.46, 1);
    // 도착 공항은 도착 1시간 뒤 (2026-12-06)
    expect(arr).toMatchObject({ title: '나리타국제공항 도착', startTime: '12:30' });
    expect(arr?.place?.coords).toBeDefined();
    // 출발 공항 이름을 주면 출발 2시간 전에 출발 공항 일정이 앞에 (자정 넘으면 전날)
    const three = planDraftsFromBooking(
      { ...b, start: { ...b.start, time: '01:00' } },
      arrive,
      (a) => `${a} 체크인`,
    );
    expect(three.map((d) => [d.date, d.startTime, d.title])).toEqual([
      ['2026-10-31', '23:00', '인천국제공항 체크인'],
      ['2026-11-01', '01:00', '대한항공 KE703'],
      ['2026-11-01', '12:30', '나리타국제공항 도착'],
    ]);
  });

  it('숙소: 체크인 날·체크인 시각, 주소', () => {
    const b: Booking = {
      ...base,
      id: 'l',
      kind: 'lodging',
      title: '호텔 그레이서리',
      start: { date: '2026-11-01', time: '15:00' },
      end: { date: '2026-11-03', time: '11:00' },
      details: { address: '도쿄 신주쿠' },
    };
    expect(planDraftsFromBooking(b, arrive)).toEqual([
      {
        bookingId: 'l',
        date: '2026-11-01',
        kind: 'lodging',
        title: '호텔 그레이서리',
        startTime: '15:00',
        place: { name: '호텔 그레이서리', address: '도쿄 신주쿠' },
      },
    ]);
  });

  it('시각에 맞는 자리: 더 늦은 일정 앞, 없으면 맨 뒤', () => {
    const day = [{ startTime: '08:00' }, {}, { startTime: '12:00' }];
    expect(timeSlotIndex(day, '10:00')).toBe(2);
    expect(timeSlotIndex(day, '07:00')).toBe(0);
    expect(timeSlotIndex(day, '13:00')).toBe(3);
    expect(timeSlotIndex(day, undefined)).toBe(3);
  });

  it('이미 넣은 예약(plannedAt)·연결된 일정이 있는 예약은 다시 넣지 않는다', () => {
    const mk = (id: string, extra: Partial<Booking> = {}): Booking => ({
      ...base,
      id,
      kind: 'restaurant',
      title: id,
      start: { date: '2026-11-01' },
      ...extra,
    });
    const list = [mk('a'), mk('b', { plannedAt: '2026-10-26T00:00:00.000Z' }), mk('c')];
    expect(bookingsToPlan(list, [{ bookingId: 'c' }]).map((b) => b.id)).toEqual(['a']);
  });
});

describe('fitPoints', () => {
  const depart = {
    kind: 'transport' as const,
    bookingId: 'b',
    transport: { mode: 'flight' as const },
  };
  const arrive = { kind: 'transport' as const, bookingId: 'b' };
  const train = { kind: 'transport' as const, transport: { mode: 'train' as const } };
  const sight = { kind: 'place' as const };

  it('leaves airports out of the map bounds', () => {
    expect(isAirportStop(depart)).toBe(true);
    expect(isAirportStop(arrive)).toBe(true);
    expect(isAirportStop(train)).toBe(false);
    expect(fitPoints([depart, sight, train, arrive])).toEqual([sight, train]);
  });

  it('uses airports when nothing else is on the map', () => {
    expect(fitPoints([depart, arrive])).toEqual([depart, arrive]);
  });
});

describe('예약 고치면 일정에 반영', () => {
  const flight = {
    ...base,
    id: 'b',
    kind: 'flight',
    title: 'KE705',
    start: { date: '2026-10-25', time: '10:00', place: 'ICN' },
    end: { date: '2026-10-25', time: '12:30', place: 'NRT' },
  } as Booking;

  it('항공 출발·도착 일정과 새 초안을 이동 정보로 짝짓는다', () => {
    const drafts = planDraftsFromBooking(flight, arrive);
    const linked = [
      { id: 'arr', transport: undefined },
      { id: 'dep', transport: { mode: 'flight' as const } },
    ];
    expect(pairDrafts(linked, drafts).map((p) => [p.item.id, p.draft.startTime])).toEqual([
      ['dep', '10:00'],
      ['arr', '13:30'],
    ]);
  });

  it('지운 일정은 짝이 없어 다시 만들지 않는다', () => {
    const drafts = planDraftsFromBooking(flight, arrive);
    expect(
      pairDrafts([{ id: 'dep', transport: { mode: 'flight' as const } }], drafts),
    ).toHaveLength(1);
  });

  it('장소가 같으면 사용자가 넣은 좌표를 살리고, 바뀌면 예약 장소로', () => {
    const draft = {
      date: '2026-10-25',
      kind: 'lodging',
      title: '호텔',
      bookingId: 'b',
      place: { name: '호텔', address: '신주쿠' },
    } as const;
    const kept = draftPatch(
      { place: { name: '호텔', address: '신주쿠', coords: { lat: 1, lng: 2 } } },
      draft,
    );
    expect(kept.place?.coords).toEqual({ lat: 1, lng: 2 });
    const moved = draftPatch(
      { place: { name: '호텔', address: '시부야', coords: { lat: 1, lng: 2 } } },
      draft,
    );
    expect(moved.place).toEqual({ name: '호텔', address: '신주쿠' });
  });
});

it('예전 예약(출발 공항 일정 없음)은 도착 공항 일정과 공항 이름으로 짝짓고, 새 출발 공항 일정은 만들지 않는다 (2026-12-06)', () => {
  const flight = {
    id: 'b',
    tripId: 't',
    createdAt: '',
    updatedAt: '',
    kind: 'flight',
    title: 'KE705',
    start: { date: '2026-10-25', time: '10:00', place: 'ICN' },
    end: { date: '2026-10-25', time: '12:30', place: 'NRT' },
  } as Booking;
  const drafts = planDraftsFromBooking(
    flight,
    (a) => `${a} 도착`,
    (a) => `${a} 체크인`,
  );
  const linked = [
    { id: 'arr', transport: undefined, place: { name: '나리타국제공항' } },
    { id: 'dep', transport: { mode: 'flight' as const }, place: { name: '인천국제공항' } },
  ];
  expect(pairDrafts(linked, drafts).map((p) => [p.item.id, p.draft.title])).toEqual([
    ['dep', 'KE705'],
    ['arr', '나리타국제공항 도착'],
  ]);
});

describe('렌터카 (2026-12-16 사용자 요청)', () => {
  const car: Booking = {
    ...base,
    id: 'c',
    kind: 'car',
    title: 'EV9',
    start: { date: '2027-05-07', time: '11:00', place: 'SK렌터카 제주지점' },
    end: { date: '2027-05-15', time: '15:00', place: 'SK렌터카 제주지점' },
    details: { carModel: 'EV9' },
  };
  const label = (s: 'pickup' | 'return') => (s === 'pickup' ? '렌터카 수령' : '렌터카 반납');

  it('수령·반납 두 일정 — 날짜·시각·지점, 이동(→) 표시 없음', () => {
    const ds = planDraftsFromBooking(car, arrive, undefined, label);
    expect(ds.map((d) => [d.title, d.date, d.startTime, d.place?.name, d.transport])).toEqual([
      ['렌터카 수령', '2027-05-07', '11:00', 'SK렌터카 제주지점', undefined],
      ['렌터카 반납', '2027-05-15', '15:00', 'SK렌터카 제주지점', undefined],
    ]);
  });

  it('지점이 같아도 고치면 수령은 수령 일정, 반납은 반납 일정에', () => {
    const linked = [
      { id: 'r', title: '렌터카 반납', place: { name: 'SK렌터카 제주지점' } },
      { id: 'p', title: '렌터카 수령', place: { name: 'SK렌터카 제주지점' } },
    ];
    const pairs = pairDrafts(linked, planDraftsFromBooking(car, arrive, undefined, label));
    expect(pairs.map((p) => [p.item.id, p.draft.title])).toEqual([
      ['p', '렌터카 수령'],
      ['r', '렌터카 반납'],
    ]);
  });

  it('예전 렌터카 일정(이동 하나)만 골라 바꾼다', () => {
    const items = [
      { id: 'old', bookingId: 'c', transport: { mode: 'car' as const } },
      { id: 'new', bookingId: 'c' },
      { id: 'mine', transport: { mode: 'car' as const } },
    ];
    expect(legacyCarItems([car], items).map((i) => i.id)).toEqual(['old']);
  });
});
