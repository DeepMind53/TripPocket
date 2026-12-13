import { distanceKm, type Destination } from '@trippocket/shared';
import type { City } from '../data/cities';
import type { CityEvent } from '../data/cityEvents.data';

/** 여행지와 같은 도시로 보는 거리 (도시 가운데에서) */
const NEAR_KM = 60;

const norm = (s: string) => s.replace(/\s+/g, '').toLowerCase();

/** 이름이 같거나 뒤에 행정 단위만 붙음 ("교토시", "제주도") — "하얼빈"이 "빈"(Vienna)으로 맞지 않게 */
const sameName = (dest: string, city: string) =>
  dest === city ||
  (dest.startsWith(city) &&
    /^(시|도|섬|현|부|군|구|성|특별시|광역시)$/.test(dest.slice(city.length)));

/**
 * 여행지 → 도시 (2026-12-13): 이름(다른 이름 포함)이 들어 있으면 그 도시, 아니면 좌표에서 가장 가까운 도시 하나(60km 안).
 * 도시가 촘촘한 곳(대만 북부 등)에서 옆 도시까지 겹치지 않게 가까운 한 곳만. 나라만 고른 여행지(kind country)는 맞추지 않는다
 */
export function citiesOfTrip(
  destinations: readonly Pick<Destination, 'name' | 'kind' | 'coords' | 'countryCode'>[],
  cities: readonly City[],
): City[] {
  const out = new Map<string, City>();
  for (const d of destinations) {
    if (d.kind === 'country') continue;
    const name = norm(d.name);
    const same = cities.filter((c) => !d.countryCode || d.countryCode === c.cc);
    const named = same.filter((c) =>
      [c.name, ...(c.aliases ?? [])].some((n) => sameName(name, norm(n))),
    );
    if (named.length) {
      for (const c of named) out.set(c.id, c);
      continue;
    }
    if (!d.coords) continue;
    let best: City | undefined;
    let bestKm = NEAR_KM;
    for (const c of same) {
      const km = distanceKm(d.coords, c);
      if (km <= bestKm) {
        best = c;
        bestKm = km;
      }
    }
    if (best) out.set(best.id, best);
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
