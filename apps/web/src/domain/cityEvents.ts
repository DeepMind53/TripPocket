import { distanceKm, type Destination } from '@trippocket/shared';
import type { CityEvent, EventCity } from '../data/cityEvents.data';

/** 여행지와 같은 도시로 보는 거리 (도시 가운데에서) */
const NEAR_KM = 60;

const norm = (s: string) => s.replace(/\s+/g, '').toLowerCase();

/**
 * 여행지 → 행사 도시 (실험실 cityEvents, 2026-12-13): 좌표가 도시 가운데 60km 안이거나 이름이 같으면.
 * 나라만 고른 여행지(kind country)는 도시를 정할 수 없어 맞추지 않는다
 */
export function citiesOfTrip(
  destinations: readonly Pick<Destination, 'name' | 'kind' | 'coords' | 'countryCode'>[],
  cities: readonly EventCity[],
): EventCity[] {
  const out = new Map<string, EventCity>();
  for (const d of destinations) {
    if (d.kind === 'country') continue;
    const name = norm(d.name);
    for (const city of cities) {
      if (d.countryCode && d.countryCode !== city.cc) continue;
      const named = [city.name, ...(city.aliases ?? [])].some((n) => name.includes(norm(n)));
      const near = d.coords && distanceKm(d.coords, city) <= NEAR_KM;
      if (named || near) out.set(city.id, city);
    }
  }
  return [...out.values()];
}

/** 그 도시들에서 [from, to]와 겹치고 아직 안 끝난 행사, 시작 순 */
export function eventsBetween(
  events: readonly CityEvent[],
  cityIds: readonly string[],
  from: string,
  to: string,
  today: string,
): CityEvent[] {
  return events
    .filter(
      (e) =>
        e.cities.some((id) => cityIds.includes(id)) &&
        e.from <= to &&
        e.until >= from &&
        e.until >= today,
    )
    .sort((a, b) => a.from.localeCompare(b.from) || a.id.localeCompare(b.id));
}

/** 도시 한 곳의 남은 행사를 시작 달(YYYY-MM)마다 */
export function eventsByMonth(
  events: readonly CityEvent[],
  cityId: string,
  today: string,
): { month: string; events: CityEvent[] }[] {
  const months = new Map<string, CityEvent[]>();
  for (const e of eventsBetween(events, [cityId], today, '9999-12-31', today)) {
    const m = (e.from < today ? today : e.from).slice(0, 7);
    months.set(m, [...(months.get(m) ?? []), e]);
  }
  return [...months.entries()].map(([month, list]) => ({ month, events: list }));
}
