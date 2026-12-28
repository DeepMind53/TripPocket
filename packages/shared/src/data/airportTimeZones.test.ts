import { expect, it } from 'vitest';
import { airportTimeZone, flightPointTimeZone } from './airportTimeZones';
import { allAirports } from './airports';

it('모든 공항에 쓸 수 있는 시간대가 있다', () => {
  for (const a of allAirports()) {
    const tz = airportTimeZone(a.iata);
    expect(tz, a.iata).toBeTruthy();
    expect(() => new Intl.DateTimeFormat('en', { timeZone: tz })).not.toThrow();
  }
});

it('시간대가 여럿인 나라(미국·캐나다·호주·멕시코)는 좌표의 경도와 맞는다', () => {
  // 1월 기준 시차와 경도/15의 차이가 2시간 안 — 공항을 새로 넣고 시간대를 빠뜨리면 걸린다
  const offset = (tz: string) => {
    const at = Date.UTC(2026, 0, 15, 12);
    const h = new Date(at).toLocaleString('en-US', { timeZone: tz, hour12: false });
    return (Date.parse(`${h} UTC`) - at) / 3_600_000;
  };
  for (const a of allAirports().filter((x) =>
    ['US', 'CA', 'AU', 'MX', 'ID'].includes(x.countryCode),
  ))
    expect(Math.abs(offset(airportTimeZone(a.iata)!) - a.coords!.lng / 15), a.iata).toBeLessThan(2);
});

it('적어 둔 시간대가 먼저, 공항 뒤 글자는 무시, 모르면 fallback', () => {
  expect(airportTimeZone(' cdg T2')).toBe('Europe/Paris');
  expect(airportTimeZone('PERTH')).toBeUndefined();
  expect(flightPointTimeZone({ place: 'LAX' }, 'Asia/Seoul')).toBe('America/Los_Angeles');
  expect(flightPointTimeZone({ place: 'LAX', timezone: 'Asia/Tokyo' }, 'Asia/Seoul')).toBe(
    'Asia/Tokyo',
  );
  expect(flightPointTimeZone({ place: 'ZZZ' }, 'Europe/Rome')).toBe('Europe/Rome');
});
