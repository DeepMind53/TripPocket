import { distanceKm, type Coords, type ItineraryItem, type LocalDate } from '@trippocket/shared';

/** 옮길 한 곳: 가고 싶은 곳 → 가장 가까운 장소가 있는 날 */
export interface WishMove {
  id: string;
  date: LocalDate;
  /** 그날 가장 가까운 장소 이름과 직선거리(km) */
  near: string;
  km: number;
}

type Item = Pick<ItineraryItem, 'id' | 'date' | 'title' | 'kind' | 'place'>;

/**
 * 가고 싶은 곳을 가까운 날에 나눠 넣기 (2026-12-17 사용자 요청): 장소마다 그날 일정 장소 중 가장 가까운 곳이
 * 있는 날을 고른다 (직선거리). 위치를 모르는 곳·장소가 하나도 없는 날은 건너뛴다
 */
export function spreadWish(wish: readonly Item[], days: ReadonlyMap<LocalDate, readonly Item[]>) {
  const stops: { date: LocalDate; name: string; at: Coords }[] = [];
  for (const [date, list] of days)
    for (const i of list)
      if (i.place?.coords && i.kind !== 'note')
        stops.push({ date, name: i.place.name || i.title, at: i.place.coords });
  const moves: WishMove[] = [];
  const skipped: string[] = [];
  for (const w of wish) {
    const at = w.place?.coords;
    if (!at || stops.length === 0) {
      skipped.push(w.id);
      continue;
    }
    let best = stops[0]!;
    let bestKm = distanceKm(at, best.at);
    for (const s of stops) {
      const km = distanceKm(at, s.at);
      if (km < bestKm) {
        best = s;
        bestKm = km;
      }
    }
    moves.push({ id: w.id, date: best.date, near: best.name, km: bestKm });
  }
  return { moves, skipped };
}
