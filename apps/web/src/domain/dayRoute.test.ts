import { describe, expect, it } from 'vitest';
import { routeLink } from '../shared/lib/directions';
import { dayRouteStops, dayRouteUrl } from './dayRoute';

const p = (lat: number, lng: number, name = 'x') => ({
  kind: 'place' as const,
  place: { name, coords: { lat, lng } },
});
const url = (items: Parameters<typeof dayRouteStops>[0]) => dayRouteUrl(dayRouteStops(items));

describe('하루 동선', () => {
  it('좌표 있는 장소를 순서대로 출발 → 경유 → 도착', () => {
    const u = new URL(
      url([p(35.71, 139.79), { kind: 'note' as const }, p(35.66, 139.7), p(35.69, 139.7)])!,
    );
    expect(u.origin + u.pathname).toBe('https://www.google.com/maps/dir/');
    expect(u.searchParams.get('origin')).toBe('35.71,139.79');
    expect(u.searchParams.get('waypoints')).toBe('35.66,139.7');
    expect(u.searchParams.get('destination')).toBe('35.69,139.7');
    expect(u.searchParams.get('travelmode')).toBe('transit');
  });
  it('항공 구간(공항 → 공항)은 뺀다', () => {
    const flight = {
      kind: 'transport' as const,
      transport: { mode: 'flight' as const },
      place: { name: 'NRT', coords: { lat: 35.77, lng: 140.39 } },
    };
    const u = new URL(url([flight, p(35.71, 139.79), p(35.69, 139.7)])!);
    expect(u.searchParams.get('origin')).toBe('35.71,139.79');
    expect(u.searchParams.get('waypoints')).toBeNull();
  });
  it('2곳보다 적으면 없음, 10곳 넘으면 앞 9곳 + 마지막', () => {
    expect(url([p(1, 1)])).toBeNull();
    const many = Array.from({ length: 12 }, (_, i) => p(i, i));
    const u = new URL(url(many)!);
    expect(u.searchParams.get('waypoints')!.split('|')).toHaveLength(8);
    expect(u.searchParams.get('destination')).toBe('11,11');
  });
});

it('기차·버스 예약이면 출발역 다음에 도착역을 경유지로 (2026-12-03)', () => {
  const stops = dayRouteStops(
    [
      { kind: 'place', place: { name: 'a', coords: { lat: 35, lng: 135.75 } } },
      { kind: 'transport', place: { name: '교토역', coords: { lat: 34.985, lng: 135.758 } } },
      { kind: 'place', place: { name: 'b', coords: { lat: 34.69, lng: 135.5 } } },
    ],
    (i) =>
      i.place?.name === '교토역'
        ? { name: '오사카역', coords: { lat: 34.733, lng: 135.5 } }
        : undefined,
  );
  expect(new URL(dayRouteUrl(stops)!).searchParams.get('waypoints')).toBe(
    '34.985,135.758|34.733,135.5',
  );
  expect(stops[2]!.name).toBe('오사카역');
});

describe('국내 하루 동선은 네이버·카카오 (2026-12-15)', () => {
  const stops = dayRouteStops([
    p(37.55, 126.97, '서울역'),
    p(37.57, 126.98, '경복궁'),
    p(37.58, 126.99, '창덕궁'),
    p(37.51, 127.1, '롯데타워'),
  ]);
  it('네이버: 출발·경유·도착과 이동 방법', () => {
    const link = routeLink('naver', 'transit', stops, 'trippocket.day')!;
    const u = new URL(link.app!.replace('nmap://', 'https://nmap/'));
    expect(u.pathname).toBe('/route/public');
    expect(u.searchParams.get('sname')).toBe('서울역');
    expect(u.searchParams.get('v1name')).toBe('경복궁');
    expect(u.searchParams.get('v2lat')).toBe('37.58');
    expect(u.searchParams.get('dname')).toBe('롯데타워');
    expect(u.searchParams.get('appname')).toBe('trippocket.day');
  });
  it('카카오: 경유 2곳까지, 넘치면 앞쪽 + 마지막 곳', () => {
    const more = [...stops.slice(0, 3), { name: '남산', lat: 37.55, lng: 126.99 }, stops[3]!];
    const link = routeLink('kakao', 'walk', more, 'x')!;
    const u = new URL(link.app!.replace('kakaomap://', 'https://kakaomap/'));
    expect(u.searchParams.get('sp')).toBe('37.55,126.97');
    expect(u.searchParams.get('vp')).toBe('37.57,126.98');
    expect(u.searchParams.get('vp2')).toBe('37.58,126.99');
    expect(u.searchParams.get('ep')).toBe('37.51,127.1');
    expect(u.searchParams.get('by')).toBe('FOOT');
    expect(link.web).toContain('https://map.kakao.com/link/by/walk/');
  });
  it('2곳보다 적으면 없음', () => {
    expect(routeLink('naver', 'car', stops.slice(0, 1), 'x')).toBeNull();
  });
});
