import { distanceKm, type KoreanMission, type LatLng } from '@trippocket/shared';

/**
 * 재외공관 순서 (docs/34 §4.4 K6): 여행지 도시와 가까운 공관 먼저.
 * 여행지 좌표나 공관 좌표가 없으면 받은 순서(대사관 먼저) 그대로 — 좌표 없는 공관은 뒤로
 */
export function sortMissionsByNear(
  missions: readonly KoreanMission[],
  near: readonly LatLng[],
): KoreanMission[] {
  if (near.length === 0) return [...missions];
  const dist = (m: KoreanMission) =>
    m.lat == null || m.lng == null
      ? Infinity
      : Math.min(...near.map((p) => distanceKm(p, { lat: m.lat!, lng: m.lng! })));
  return missions
    .map((m, i) => ({ m, i, d: dist(m) }))
    .sort((a, b) => a.d - b.d || a.i - b.i)
    .map((x) => x.m);
}
