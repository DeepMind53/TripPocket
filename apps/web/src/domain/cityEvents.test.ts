import { describe, expect, it } from 'vitest';
import { CITY_EVENTS, EVENT_CITIES } from '../data/cityEvents.data';
import { citiesOfTrip, eventsBetween, eventsByMonth } from './cityEvents';

describe('해외 도시 축제·행사 자료 (2026-12-13)', () => {
  it('도시: 한국 50, 일본·중국·대만 30씩, 그 밖 100 — id·이름이 겹치지 않고 이모지 5~8개', () => {
    const count = (f: (cc: string) => boolean) => EVENT_CITIES.filter((c) => f(c.cc)).length;
    expect(count((cc) => cc === 'KR')).toBe(50);
    expect(count((cc) => cc === 'JP')).toBe(30);
    expect(count((cc) => cc === 'CN')).toBe(30);
    expect(count((cc) => cc === 'TW')).toBe(30);
    expect(count((cc) => !['KR', 'JP', 'CN', 'TW'].includes(cc))).toBe(100);
    expect(new Set(EVENT_CITIES.map((c) => c.id)).size).toBe(EVENT_CITIES.length);
    expect(new Set(EVENT_CITIES.map((c) => c.name)).size).toBe(EVENT_CITIES.length);
    for (const c of EVENT_CITIES) {
      expect(c.emojis.length >= 5 && c.emojis.length <= 8, c.id).toBe(true);
      expect(new Set(c.emojis).size, c.id).toBe(c.emojis.length);
    }
  });

  it('행사: 있는 도시만, 날짜 순서, 공식 링크 https, 문구는 한 줄 24자 안쪽·마침표 없음', () => {
    const ids = new Set(EVENT_CITIES.map((c) => c.id));
    expect(new Set(CITY_EVENTS.map((e) => e.id)).size).toBe(CITY_EVENTS.length);
    for (const e of CITY_EVENTS) {
      for (const id of e.cities) expect(ids.has(id), `${e.id}: ${id}`).toBe(true);
      expect(e.from <= e.until, e.id).toBe(true);
      expect(e.from).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(e.url.startsWith('https://'), e.id).toBe(true);
      for (const line of e.desc.split('\n')) {
        expect(line.length <= 24, `${e.id}: ${line}`).toBe(true);
        expect(line.endsWith('.'), e.id).toBe(false);
      }
    }
  });
});

describe('여행지 → 도시', () => {
  it('좌표가 60km 안이면 같은 도시 (나라가 다르면 아님), 이름·다른 이름으로도', () => {
    const near = citiesOfTrip(
      [
        {
          name: '아라시야마',
          kind: 'city',
          countryCode: 'JP',
          coords: { lat: 35.01, lng: 135.67 },
        },
      ],
      EVENT_CITIES,
    ).map((c) => c.id);
    // 가장 가까운 한 곳만 (오사카도 60km 안이지만 교토가 더 가깝다)
    expect(near).toEqual(['kyoto']);
    expect(
      citiesOfTrip([{ name: '호치민', kind: 'city', countryCode: 'VN' }], EVENT_CITIES),
    ).toEqual([expect.objectContaining({ id: 'hochiminh' })]);
    expect(
      citiesOfTrip([{ name: '일본', kind: 'country', countryCode: 'JP' }], EVENT_CITIES),
    ).toEqual([]);
    expect(citiesOfTrip([{ name: '교토', kind: 'city', countryCode: 'KR' }], EVENT_CITIES)).toEqual(
      [],
    );
    // 이름 일부만 같은 곳은 아니다 (하얼빈 ≠ 빈), 행정 단위가 붙은 이름은 같다
    const ids = (name: string) =>
      citiesOfTrip([{ name, kind: 'city' }], EVENT_CITIES).map((c) => c.id);
    expect(ids('하얼빈')).toEqual(['harbin']);
    expect(ids('천안시')).toEqual(['cheonan']);
  });
});

describe('행사 고르기', () => {
  it('여행 날짜와 겹치고 아직 안 끝난 것만, 시작 순', () => {
    const list = eventsBetween(CITY_EVENTS, ['kyoto'], '2027-07-14', '2027-07-18', '2026-12-13');
    expect(list.map((e) => e.id)).toEqual(['kyoto-gion-2027']);
    expect(eventsBetween(CITY_EVENTS, ['kyoto'], '2027-07-14', '2027-07-18', '2027-08-01')).toEqual(
      [],
    );
    const jp = eventsBetween(CITY_EVENTS, ['osaka'], '2027-04-30', '2027-05-01', '2026-12-13');
    expect(jp.map((e) => e.id)).toEqual(['jp-gw-2027']);
  });

  it('도시별 목록: 시작 달마다, 이미 시작한 것은 이번 달에', () => {
    const months = eventsByMonth(CITY_EVENTS, 'dubai', '2026-12-13');
    expect(months[0]).toEqual({
      month: '2026-12',
      events: [expect.objectContaining({ id: 'dubai-dsf-2026' })],
    });
    expect(months.map((m) => m.month)).toEqual([...months.map((m) => m.month)].sort());
  });
});
