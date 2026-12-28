import { distanceKm, walkMinutes } from '@trippocket/shared';
import type { LegMode } from '@trippocket/shared';
import {
  dayModeMinutes,
  currentItemId,
  dayText,
  dayLegs,
  isAirItem,
  routePoints,
  stationEnds,
  dayDistance,
  nextStop,
  pastItemIds,
  visitableItemIds,
} from './dayTools';

it('하루 일정 글: 제목 줄 + 번호·시각·이름·주소, 메모는 첫 줄', () => {
  expect(
    dayText(
      '1일차 · 10.24 (토)',
      [
        {
          kind: 'place',
          title: '센소지',
          startTime: '10:00',
          place: { name: '센소지', address: '도쿄 다이토구' },
        },
        { kind: 'note', title: '환전', memo: '환전하기\n공항에서' },
        { kind: 'food', title: '이치란' },
      ],
      (t) => t ?? null,
    ),
  ).toBe('1일차 · 10.24 (토)\n1. 10:00 센소지 (도쿄 다이토구)\n2. 환전하기\n3. 이치란');
});

describe('currentItemId', () => {
  const items = [
    { id: 'a', startTime: '09:00' },
    { id: 'memo' },
    { id: 'b', startTime: '11:30', endTime: '12:30' },
    { id: 'c', startTime: '14:00' },
  ];

  it('runs until the next item starts', () => {
    expect(currentItemId(items, '10:59')).toBe('a');
  });

  it('uses the end time when written', () => {
    expect(currentItemId(items, '12:00')).toBe('b');
    expect(currentItemId(items, '13:00')).toBeNull();
  });

  it('keeps the last item for two hours', () => {
    expect(currentItemId(items, '15:59')).toBe('c');
    expect(currentItemId(items, '16:00')).toBeNull();
  });

  it('is empty before the first item', () => {
    expect(currentItemId(items, '08:00')).toBeNull();
  });
});

describe('pastItemIds', () => {
  const items = [
    { id: 'y', date: '2026-10-24' },
    { id: 'a', date: '2026-10-25', startTime: '09:00' },
    { id: 'b', date: '2026-10-25', startTime: '11:00', endTime: '12:00' },
    { id: 'memo', date: '2026-10-25' },
    { id: 'tomorrow', date: '2026-10-26', startTime: '09:00' },
    { id: 'wish', date: null },
  ];

  it('지난 날은 모두, 오늘은 끝난 일정만', () => {
    expect([...pastItemIds(items, '2026-10-25', '11:30')].sort()).toEqual(['a', 'y']);
    expect([...pastItemIds(items, '2026-10-25', '12:00')].sort()).toEqual(['a', 'b', 'y']);
  });

  it('메모는 방문 기록 대상이 아니다', () => {
    expect([
      ...pastItemIds([{ id: 'n', date: '2026-10-24', kind: 'note' }], '2026-10-25', '08:00'),
    ]).toEqual([]);
  });

  it('하루가 지나면 시각 없는 일정도', () => {
    expect([...pastItemIds(items, '2026-10-26', '08:00')].sort()).toEqual(['a', 'b', 'memo', 'y']);
  });
});

describe('visitableItemIds', () => {
  it('숙소는 지났어도 방문·미방문 버튼이 없다 (2026-12-25 사용자 요청)', () => {
    const items = [
      { id: 'h', date: '2026-10-26', startTime: '09:00', kind: 'lodging' as const },
      { id: 'a', date: '2026-10-26', startTime: '10:00', kind: 'activity' as const },
      { id: 'y', date: '2026-10-25', startTime: '20:00', kind: 'lodging' as const },
    ];
    expect([...visitableItemIds(items, '2026-10-26', '11:30')]).toEqual(['a']);
  });

  const items = [
    { id: 'y', date: '2026-10-25' },
    { id: 'a', date: '2026-10-26', startTime: '09:00' },
    { id: 'free', date: '2026-10-26' },
    { id: 'memo', date: '2026-10-26', kind: 'note' as const },
    { id: 'b', date: '2026-10-26', startTime: '11:00', endTime: '12:00' },
    { id: 'c', date: '2026-10-26', startTime: '14:00' },
  ];

  it('지금 진행 중인 일정과 그 앞 일정(시각 없는 것 포함)까지, 메모는 빼고', () => {
    expect([...visitableItemIds(items, '2026-10-26', '11:30')].sort()).toEqual([
      'a',
      'b',
      'free',
      'y',
    ]);
  });

  it('진행 중인 일정이 없으면 지난 일정과 그 앞 일정까지', () => {
    expect([...visitableItemIds(items, '2026-10-26', '08:00')].sort()).toEqual(['y']);
    expect([...visitableItemIds(items, '2026-10-26', '13:00')].sort()).toEqual([
      'a',
      'b',
      'free',
      'y',
    ]);
  });
});

describe('nextStop', () => {
  const items = [
    { id: 'a', kind: 'place' as const, startTime: '09:00' },
    { id: 'm', kind: 'note' as const, startTime: '13:00' },
    { id: 'c', kind: 'cafe' as const, startTime: '15:00' },
    { id: 'b', kind: 'food' as const, startTime: '13:30' },
    { id: 'x', kind: 'place' as const },
  ];

  it('지금 뒤 첫 일정 (메모·시각 없는 것 빼고)', () => {
    expect(nextStop(items, '12:00')?.id).toBe('b');
    expect(nextStop(items, '16:00')).toBeNull();
  });
});

describe('dayLegs·routePoints — 역·터미널 예약은 이전 장소 → 출발역, 도착역 → 다음 장소 (2026-12-03)', () => {
  const A = { lat: 35.0, lng: 135.75 }; // 교토 장소
  const KYOTO = { lat: 34.985, lng: 135.758 }; // 교토역
  const OSAKA = { lat: 34.733, lng: 135.5 }; // 신오사카역
  const B = { lat: 34.69, lng: 135.5 }; // 오사카 장소
  type It = Parameters<typeof dayLegs>[0][number];
  const place = (id: string, coords: typeof A): It => ({
    id,
    kind: 'place',
    place: { name: id, coords },
  });
  const train: It = {
    id: 'train',
    kind: 'transport',
    bookingId: 'bk',
    transport: { mode: 'train', from: '교토역', to: '신오사카역' },
    place: { name: '교토역', coords: KYOTO },
  };
  const booking = {
    kind: 'train' as const,
    start: { date: '2026-10-24', place: '교토역', coords: KYOTO },
    end: { date: '2026-10-24', place: '신오사카역', coords: OSAKA },
  };
  const endsOf = (i: It) => stationEnds(i, i.bookingId ? booking : undefined);

  it('이전 장소 → 출발역, 도착역 → 다음 장소', () => {
    const m = dayLegs([place('a', A), train, place('b', B)], endsOf);
    expect(m.get('train')).toEqual({ from: A, to: KYOTO });
    expect(m.get('b')).toEqual({ from: OSAKA, to: B });
  });

  it('도착역을 모르면 다음 장소 구간은 없다 (그 사이는 기차로 이동)', () => {
    const noEnd = { ...booking, end: { date: '2026-10-24', place: '신오사카역' } };
    const m = dayLegs([place('a', A), train, place('b', B)], (i) =>
      stationEnds(i, i.bookingId ? noEnd : undefined),
    );
    expect(m.get('train')).toEqual({ from: A, to: KYOTO });
    expect(m.has('b')).toBe(false);
  });

  it('공항 드랍: 타는 곳(숙소) 좌표가 없으면 앞 장소 → 출발 공항으로 잰다 (2026-12-22 사용자 신고)', () => {
    const HOTEL = { lat: 25.07, lng: 121.49 };
    const TPE = { lat: 25.08, lng: 121.23 };
    const drop: It = { id: 'drop', kind: 'transport', bookingId: 'drop', place: { name: '숙소' } };
    const flight: It = {
      id: 'fl',
      kind: 'transport',
      transport: { mode: 'flight' },
      place: { name: 'TPE', coords: TPE },
    };
    const dropBooking = {
      kind: 'transfer' as const,
      start: { date: '2027-01-04', place: '숙소' },
      end: { date: '2027-01-04', place: '타오위안 공항', coords: TPE },
    };
    // DaySection과 같게: 픽업·드랍은 타는 곳부터, 모르면 앞에서 온 곳 그대로
    const ends = (i: It) => {
      const e = stationEnds(i, i.bookingId === 'drop' ? dropBooking : undefined);
      return e && i.bookingId === 'drop' ? { enter: e.enter, exit: e.enter, keepPrev: true } : e;
    };
    const m = dayLegs([place('hotel', HOTEL), drop, flight], ends);
    expect(m.get('fl')).toEqual({ from: HOTEL, to: TPE });
  });

  it('항공·예약 없는 이동은 예전처럼 건너뛴다', () => {
    const flight: It = { ...train, transport: { mode: 'flight' } };
    expect(stationEnds(flight, booking)).toBeNull();
    const m = dayLegs([place('a', A), { ...train, bookingId: undefined }, place('b', B)], endsOf);
    expect(m.get('b')).toEqual({ from: A, to: B });
  });

  it('하루 이동 거리: 걷는 구간 합과 기차 구간 합 (docs/35 B6)', () => {
    const d = dayDistance([place('a', A), train, place('b', B)], endsOf);
    expect(d.byMode.unset).toBeCloseTo(distanceKm(A, KYOTO) + distanceKm(OSAKA, B), 5);
    expect(d.byMode.train).toBeCloseTo(distanceKm(KYOTO, OSAKA), 5);
    expect(d.walkKm).toBeCloseTo(d.byMode.unset!, 5);
    expect(dayDistance([place('a', A)], endsOf)).toEqual({ byMode: {}, walkKm: 0 });
    // 고른 이동 수단별로 (2026-12-06)
    const byBus = dayDistance([place('a', A), { ...place('b', B), legMode: 'bus' }], endsOf);
    expect(Object.keys(byBus.byMode)).toEqual(['bus']);
    expect(byBus.walkKm).toBe(0);
    expect(dayDistance([place('a', A), { ...place('b', B), legMode: 'none' }], endsOf)).toEqual({
      byMode: {},
      walkKm: 0,
    });
  });

  it('버스+지하철 조합: 잰 길이 있으면 실제로 탄 수단마다 나눠 더하고, 없으면 대중교통 한 칸 (2026-12-12)', () => {
    const combo = {
      ...place('b', B),
      legModes: ['bus', 'subway'] as LegMode[],
      legMode: 'bus' as const,
    };
    const items = [place('a', A), combo];
    const parts = [
      { mode: 'walk' as const, km: 0.4, min: 6 },
      { mode: 'bus' as const, km: 3, min: 12 },
      { mode: 'subway' as const, km: 10, min: 30 },
    ];
    const d = dayDistance(items, endsOf, () => parts);
    expect(d.byMode).toEqual({ walk: 0.4, bus: 3, subway: 10 });
    expect(d.walkKm).toBe(0.4);
    expect(
      dayModeMinutes(
        items,
        endsOf,
        () => 48,
        () => parts,
      ),
    ).toEqual({
      walk: 6,
      bus: 12,
      subway: 30,
    });
    // 버스+지하철을 골라도 지하철만 탔으면 지하철에만
    const subwayOnly = dayDistance(items, endsOf, () => [{ mode: 'subway', km: 8, min: 20 }]);
    expect(subwayOnly.byMode).toEqual({ subway: 8 });
    // 아직 안 쟀으면 예전처럼 "대중교통" 한 칸에 직선거리
    expect(Object.keys(dayDistance(items, endsOf, () => undefined).byMode)).toEqual(['transit']);
  });

  it('잰 길은 실제 거리: 자동차는 도로 거리, 지하철 하나만 골라도 역까지 걷기 포함 (2026-12-13)', () => {
    const car = [place('a', A), { ...place('b', B), legMode: 'car' as const }];
    expect(dayDistance(car, endsOf, undefined, () => 7.3).byMode).toEqual({ car: 7.3 });
    const subway = [place('a', A), { ...place('b', B), legMode: 'subway' as const }];
    const parts = [
      { mode: 'walk' as const, km: 0.6, min: 9 },
      { mode: 'subway' as const, km: 6, min: 15 },
    ];
    const d = dayDistance(
      subway,
      endsOf,
      () => parts,
      () => 6.6,
    );
    expect(d.byMode).toEqual({ walk: 0.6, subway: 6 });
    expect(d.walkKm).toBe(0.6);
    expect(
      dayModeMinutes(
        subway,
        endsOf,
        () => 26,
        () => parts,
      ),
    ).toEqual({ walk: 9, subway: 15 });
  });

  it('수단별 시간: 잰 구간 합, 걷기는 안 쟀으면 어림, 탈것에 모르는 구간·기차 표가 있으면 null (2026-12-11)', () => {
    const C = { lat: A.lat + 0.05, lng: A.lng };
    const items = [
      place('a', A),
      { ...place('b', B), legMode: 'bus' as const },
      { ...place('c', C), legMode: 'bus' as const },
    ];
    expect(dayModeMinutes(items, endsOf, (it) => (it.id === 'b' ? 12 : 20))).toEqual({ bus: 32 });
    expect(dayModeMinutes(items, endsOf, (it) => (it.id === 'b' ? 12 : undefined))).toEqual({
      bus: null,
    });
    const walk = dayModeMinutes([place('a', A), place('b', B)], endsOf, () => undefined);
    expect(walk.unset).toBe(walkMinutes(distanceKm(A, B)));
    expect(dayModeMinutes([place('a', A), train, place('b', B)], endsOf, () => 5).train).toBeNull();
  });

  it('공항 도착 일정(장소만 있는 이동) → 숙소를 잰다, 비행 구간은 끊는다 (2026-12-10)', () => {
    const CJJ = { lat: 36.7166, lng: 127.4991 };
    const TPE = { lat: 25.0777, lng: 121.2328 };
    const HOTEL = { lat: 25.05, lng: 121.55 };
    const flight: It = {
      id: 'flight',
      kind: 'transport',
      bookingId: 'fl',
      transport: { mode: 'flight', from: 'CJJ', to: 'TPE' },
      place: { name: '청주국제공항', coords: CJJ },
    };
    const arrive: It = {
      id: 'arrive',
      kind: 'transport',
      bookingId: 'fl',
      place: { name: '타오위안국제공항', coords: TPE },
    };
    const m = dayLegs([place('home', A), flight, arrive, place('hotel', HOTEL)], () => null);
    expect(m.get('flight')).toEqual({ from: A, to: CJJ });
    expect(m.has('arrive')).toBe(false);
    expect(m.get('hotel')).toEqual({ from: TPE, to: HOTEL });

    // 일행이 다른 비행기: 비행·공항 도착끼리는 구간 없음, 마지막 도착 공항 → 다음 장소만 (2026-12-13)
    const flight2: It = { ...flight, id: 'flight2', bookingId: 'fl2' };
    const arrive2: It = {
      ...arrive,
      id: 'arrive2',
      bookingId: 'fl2',
      place: { name: 'x', coords: HOTEL },
    };
    const m2 = dayLegs(
      [place('home', A), flight, flight2, arrive, arrive2, place('hotel', TPE)],
      () => null,
    );
    expect(m2.get('flight')).toEqual({ from: A, to: CJJ });
    expect(m2.has('flight2')).toBe(false);
    expect(m2.has('arrive')).toBe(false);
    expect(m2.has('arrive2')).toBe(false);
    expect(m2.get('hotel')).toEqual({ from: HOTEL, to: TPE });
    expect(isAirItem(flight)).toBe(true);
    expect(isAirItem(arrive)).toBe(true);
    expect(isAirItem(place('p', A))).toBe(false);
  });

  it('지도·동선 점: 출발역 다음에 도착역', () => {
    expect(routePoints([place('a', A), train, place('b', B)], endsOf)).toEqual([
      A,
      KYOTO,
      OSAKA,
      B,
    ]);
  });
});

it('자정을 넘기는 일정(22:00–01:00)은 아침에 지난 일정이 아니고 밤에는 진행 중 (2026-12-28)', () => {
  const bar = [{ id: 'bar', startTime: '22:00', endTime: '01:00' }];
  expect(currentItemId(bar, '10:00')).toBeNull();
  expect(currentItemId(bar, '23:00')).toBe('bar');
});
