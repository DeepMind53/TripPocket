import { distanceKm, type Coords, type ItineraryItem } from '@trippocket/shared';
import { NEARBY_KM } from './dayExtras';

/** 근처 추천 (실험실 2차 tourNear·wikiNear): 관광공사 관광지·음식점·문화시설 / 위키백과 문서 */
export interface NearPick {
  title: string;
  kind: 'spot' | 'food' | 'culture' | 'wiki' | 'wish';
  meters: number;
  lat: number;
  lng: number;
  address?: string;
  url?: string;
}

/** 그 장소 자신으로 볼 거리 (m) */
const SELF_M = 30;
const squash = (s: string) => s.replace(/\s+/g, '').toLowerCase();

/** 그 장소 자신(같은 이름이거나 30m 안)은 뺀다 */
export function withoutSelf(picks: readonly NearPick[], placeName: string): NearPick[] {
  const me = squash(placeName);
  return picks.filter((p) => p.meters >= SELF_M && (!me || squash(p.title) !== me));
}

/** 근처 추천: 이 장소에서 1km 안 날짜 없는 가고 싶은 곳 (자기 자신 빼고, 가까운 순, 5곳까지) */
export function wishesNear(
  self: Pick<ItineraryItem, 'id'>,
  at: Coords,
  items: readonly Pick<ItineraryItem, 'id' | 'date' | 'title' | 'place' | 'deletedAt'>[],
): NearPick[] {
  return items
    .flatMap((w) => {
      const c = w.place?.coords;
      if (w.id === self.id || w.date !== null || w.deletedAt || !c) return [];
      const km = distanceKm(at, c);
      return km <= NEARBY_KM
        ? [
            {
              title: w.title,
              kind: 'wish' as const,
              meters: Math.round(km * 1000),
              lat: c.lat,
              lng: c.lng,
              ...(w.place?.address ? { address: w.place.address } : {}),
            },
          ]
        : [];
    })
    .sort((a, b) => a.meters - b.meters)
    .slice(0, 5);
}
