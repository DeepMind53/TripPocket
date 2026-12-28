import type { Booking, ItineraryItem } from '@trippocket/shared';
import { bestMonthsOf, monthClimate, type MonthClimate } from './bestMonths';
import { customsPhase, customsRegionOf, entryRegions } from './customsRules';
import { flightLog } from './flightLog';
import { layoversOf } from './layover';
import { replayPoints } from './routeReplay';
import { starNightOf } from './starNight';
import { sunPos, sunSideOf } from './sunSide';
import { swapMoves } from './swapDays';

/** 실험실 4차 계산 (2026-12-22) */
const flight = (
  id: string,
  from: string,
  to: string,
  dep: [string, string, string],
  arr?: [string, string, string],
): Booking =>
  ({
    id,
    tripId: 't',
    kind: 'flight',
    title: id,
    start: { date: dep[0], time: dep[1], timezone: dep[2], place: from },
    ...(arr
      ? { end: { date: arr[0], time: arr[1], timezone: arr[2], place: to } }
      : { end: { date: dep[0], place: to } }),
  }) as unknown as Booking;

describe('해 드는 창가', () => {
  it('서울 정오엔 해가 남쪽 높이, 자정엔 지평선 아래', () => {
    const noon = sunPos(Date.UTC(2026, 5, 21, 3, 30), 37.5, 127);
    expect(noon.alt).toBeGreaterThan(60);
    expect(noon.az).toBeGreaterThan(150);
    expect(noon.az).toBeLessThan(210);
    expect(sunPos(Date.UTC(2026, 5, 21, 15, 0), 37.5, 127).alt).toBeLessThan(0);
  });

  it('인천 → 도쿄 오전 비행(동쪽으로)은 해가 오른쪽(남쪽)', () => {
    const s = sunSideOf(
      flight(
        'a',
        'ICN',
        'NRT',
        ['2026-12-20', '10:00', 'Asia/Seoul'],
        ['2026-12-20', '12:20', 'Asia/Tokyo'],
      ),
    );
    expect(s?.side).toBe('right');
  });

  it('낮인데 해가 정면이면 밤이 아니라 ahead (2026-12-28)', () => {
    // 정오 무렵 정남쪽으로: 해가 앞에
    const s = sunSideOf(
      flight(
        'n',
        'ICN',
        'CJU',
        ['2026-12-20', '12:10', 'Asia/Seoul'],
        ['2026-12-20', '12:40', 'Asia/Seoul'],
      ),
    );
    expect(s).toEqual({ side: null, ahead: true });
  });

  it('밤 비행은 해가 없고, 공항 좌표를 모르면 null', () => {
    const night = sunSideOf(
      flight(
        'b',
        'ICN',
        'NRT',
        ['2026-12-20', '23:00', 'Asia/Seoul'],
        ['2026-12-21', '01:20', 'Asia/Tokyo'],
      ),
    );
    expect(night).toEqual({ side: null });
    expect(sunSideOf(flight('c', 'ICN', 'ZZZ', ['2026-12-20', '10:00', 'Asia/Seoul']))).toBeNull();
  });
});

describe('환승 시간 점검', () => {
  it('같은 공항 55분 국제선 환승은 빠듯, 같은 도시 다른 공항이면 옮겨 타기', () => {
    const a = flight(
      'a',
      'ICN',
      'NRT',
      ['2026-12-20', '08:00', 'Asia/Seoul'],
      ['2026-12-20', '10:30', 'Asia/Tokyo'],
    );
    const b = flight('b', 'NRT', 'HNL', ['2026-12-20', '11:25', 'Asia/Tokyo']);
    expect(layoversOf([b, a])).toEqual([
      { nextId: 'b', airport: 'NRT', minutes: 55, min: 90, short: true },
    ]);
    const c = flight('c', 'HND', 'CTS', ['2026-12-20', '15:00', 'Asia/Tokyo']);
    const [l] = layoversOf([a, c]);
    expect(l).toMatchObject({ nextId: 'c', otherAirport: 'HND', short: false, minutes: 270 });
  });

  it('하루 넘게 떨어지거나 다른 도시면 환승이 아니다', () => {
    const a = flight(
      'a',
      'ICN',
      'NRT',
      ['2026-12-20', '08:00', 'Asia/Seoul'],
      ['2026-12-20', '10:30', 'Asia/Tokyo'],
    );
    expect(
      layoversOf([a, flight('b', 'NRT', 'ICN', ['2026-12-25', '11:00', 'Asia/Tokyo'])]),
    ).toEqual([]);
    expect(
      layoversOf([a, flight('c', 'KIX', 'ICN', ['2026-12-20', '15:00', 'Asia/Tokyo'])]),
    ).toEqual([]);
  });
});

it('비행 기록: 횟수·거리·공항 수·가장 긴 비행', () => {
  const log = flightLog([
    flight(
      'a',
      'ICN',
      'NRT',
      ['2026-12-20', '08:00', 'Asia/Seoul'],
      ['2026-12-20', '10:30', 'Asia/Tokyo'],
    ),
    flight(
      'b',
      'NRT',
      'ICN',
      ['2026-12-24', '12:00', 'Asia/Tokyo'],
      ['2026-12-24', '14:40', 'Asia/Seoul'],
    ),
  ]);
  expect(log.flights).toBe(2);
  expect(log.airports).toBe(2);
  expect(log.km).toBeGreaterThan(2400);
  expect(log.km).toBeLessThan(2700);
  expect(log.hours).toBe(5);
  expect(['ICN', 'NRT']).toContain(log.longest?.from);
});

describe('면세·검역 주의', () => {
  const trip = (cc: string, name = '도쿄') => ({
    destinations: [{ name, kind: 'city' as const, countryCode: cc }],
    startDate: '2026-12-20',
    endDate: '2026-12-24',
  });
  it('출발 3일 전~첫날은 여행지, 마지막 날 전날~마지막 날은 귀국, 국내 여행은 없음', () => {
    expect(customsPhase(trip('JP'), '2026-12-16')).toBeNull();
    expect(customsPhase(trip('JP'), '2026-12-17')).toBe('entry');
    expect(customsPhase(trip('JP'), '2026-12-20')).toBe('entry');
    expect(customsPhase(trip('JP'), '2026-12-22')).toBeNull();
    expect(customsPhase(trip('JP'), '2026-12-23')).toBe('return');
    expect(customsPhase(trip('KR', '부산'), '2026-12-23')).toBeNull();
  });
  it('하와이·발리·EU는 따로, 표에 없는 나라는 없음', () => {
    const known = new Set(['US', 'US-HI', 'ID', 'ID-BA', 'EU', 'JP']);
    expect(customsRegionOf({ name: '하와이', countryCode: 'US' }, known)).toBe('US-HI');
    expect(customsRegionOf({ name: '뉴욕', countryCode: 'US' }, known)).toBe('US');
    expect(customsRegionOf({ name: '발리', countryCode: 'ID' }, known)).toBe('ID-BA');
    expect(customsRegionOf({ name: '파리', countryCode: 'FR' }, known)).toBe('EU');
    expect(customsRegionOf({ name: '마닐라', countryCode: 'PH' }, known)).toBeUndefined();
    expect(
      entryRegions(
        {
          destinations: [
            { name: '파리', kind: 'city', countryCode: 'FR' },
            { name: '로마', kind: 'city', countryCode: 'IT' },
          ],
        },
        known,
      ),
    ).toEqual(['EU']);
  });
});

describe('별 보기 좋은 밤', () => {
  const clear = Array.from({ length: 24 }, () => 0);
  it('밤이 맑고 그믐 무렵이면 좋은 밤, 보름이면 아님', () => {
    // 2026-12-09 무렵 그믐, 2026-12-24 무렵 보름
    expect(starNightOf('2026-12-09', 'Asia/Seoul', clear)).not.toBeNull();
    expect(starNightOf('2026-12-24', 'Asia/Seoul', clear)).toBeNull();
  });
  it('밤에 구름(코드 2 이상)이나 예보가 없으면 아님', () => {
    const cloudy = [...clear];
    cloudy[22] = 3;
    expect(starNightOf('2026-12-09', 'Asia/Seoul', cloudy)).toBeNull();
    expect(starNightOf('2026-12-09', 'Asia/Seoul', undefined)).toBeNull();
  });
});

it('가기 좋은 달: 달마다 요약, 덥거나 비 많은 달은 빠진다', () => {
  const m = monthClimate([
    { date: '2024-05-01', max: 24, rain: 0 },
    { date: '2024-05-02', max: 26, rain: 3 },
  ]);
  expect(m).toEqual([{ month: 5, max: 25, rainPct: 50 }]);
  const year: MonthClimate[] = Array.from({ length: 12 }, (_, i) => ({
    month: i + 1,
    max: [5, 7, 12, 18, 23, 27, 31, 32, 27, 21, 14, 8][i]!,
    rainPct: [10, 12, 20, 22, 25, 45, 50, 40, 30, 15, 15, 10][i]!,
  }));
  const best = bestMonthsOf(year);
  expect(best).toContain(10);
  expect(best).not.toContain(8);
  expect(bestMonthsOf(year.slice(0, 6))).toEqual([]);
});

const item = (id: string, date: string | null, extra: Partial<ItineraryItem> = {}) =>
  ({ id, tripId: 't', date, title: id, kind: 'sight', order: id, ...extra }) as ItineraryItem;

it('다른 날과 바꾸기: 두 날 일정을 맞바꾸고 예약 일정은 그대로', () => {
  const r = swapMoves(
    [
      item('a', '2026-12-20'),
      item('b', '2026-12-21'),
      item('c', '2026-12-21', { bookingId: 'bk' }),
      item('d', '2026-12-22'),
    ],
    '2026-12-20',
    '2026-12-21',
  );
  expect(r).toEqual({
    moves: [
      { id: 'a', to: '2026-12-21' },
      { id: 'b', to: '2026-12-20' },
    ],
    kept: 1,
  });
});

it('여행 경로 다시 보기: 좌표 있는 일정만 날짜·순서대로, 그림 안에', () => {
  const at = (lat: number, lng: number) => ({ place: { name: 'p', coords: { lat, lng } } });
  const pts = replayPoints(
    [
      item('b', '2026-12-21', at(35.0, 135.0)),
      item('a', '2026-12-20', at(35.1, 135.1)),
      item('n', '2026-12-20', { kind: 'note', ...at(35, 135) }),
      item('s', '2026-12-20', { visit: 'skipped', ...at(35, 135) }),
      item('x', '2026-12-20'),
    ],
    ['2026-12-20', '2026-12-21'],
    { w: 100, h: 100, pad: 10 },
  );
  expect(pts.map((p) => p.day)).toEqual([0, 1]);
  for (const p of pts) {
    expect(p.x).toBeGreaterThanOrEqual(0);
    expect(p.x).toBeLessThanOrEqual(100);
  }
  expect(
    replayPoints([item('a', '2026-12-20', at(35, 135))], ['2026-12-20'], { w: 1, h: 1, pad: 0 }),
  ).toEqual([]);
});
