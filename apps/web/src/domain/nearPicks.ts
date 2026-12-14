import type { NearPick } from '../data/api/labInfo';

/** 그 장소 자신으로 볼 거리 (m) */
const SELF_M = 30;
const squash = (s: string) => s.replace(/\s+/g, '').toLowerCase();

/** 그 장소 자신(같은 이름이거나 30m 안)은 뺀다 */
export function withoutSelf(picks: readonly NearPick[], placeName: string): NearPick[] {
  const me = squash(placeName);
  return picks.filter((p) => p.meters >= SELF_M && (!me || squash(p.title) !== me));
}
