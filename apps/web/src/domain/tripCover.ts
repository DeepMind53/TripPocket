/**
 * 여행 카드 표지 (실험실 tripCover). 2026-12-15 사용자 요청으로 바꿈: 노선 그림·여권 도장은 빼고
 * 고른 이모지 + 컨셉 배지(미식·휴양 등, 최대 4개, 모서리마다 하나).
 * 저장값은 `cover.mark = c:<글자들>` (예: "c:fr" = 미식·휴양). 2026-12-14 한 개짜리 `concept:<id>`도 읽는다
 */
export const TRIP_CONCEPTS = [
  { id: 'food', code: 'f', color: '#FF6B4A' },
  { id: 'rest', code: 'r', color: '#12B5A5' },
  { id: 'city', code: 'c', color: '#2F6BFF' },
  { id: 'nature', code: 'n', color: '#3BA55C' },
  { id: 'shopping', code: 's', color: '#E5488A' },
  { id: 'business', code: 'b', color: '#5A6B85' },
  { id: 'family', code: 'y', color: '#F5A524' },
  { id: 'activity', code: 'a', color: '#0EA5E9' },
] as const;
export type TripConceptId = (typeof TRIP_CONCEPTS)[number]['id'];

/** 모서리 네 곳 — 배지는 이 수까지 */
export const MAX_CONCEPTS = 4;

/** 컨셉들 → 저장값 (없으면 undefined). 고른 순서를 지키고 4개까지 */
export function conceptsMark(ids: readonly TripConceptId[]): string | undefined {
  const codes = [...new Set(ids)]
    .slice(0, MAX_CONCEPTS)
    .map((id) => TRIP_CONCEPTS.find((c) => c.id === id)!.code);
  return codes.length ? `c:${codes.join('')}` : undefined;
}

/** 저장값 → 컨셉들 (다른 표시·모르는 값은 빈 목록) */
export function parseConcepts(mark: string | undefined): TripConceptId[] {
  if (!mark) return [];
  if (mark.startsWith('concept:')) {
    const id = mark.slice(8);
    const hit = TRIP_CONCEPTS.find((c) => c.id === id);
    return hit ? [hit.id] : [];
  }
  if (!/^c:[a-z]{1,4}$/.test(mark)) return [];
  const ids = [...mark.slice(2)].map((ch) => TRIP_CONCEPTS.find((c) => c.code === ch)?.id);
  return ids.every((x) => x) ? [...new Set(ids as TripConceptId[])] : [];
}

/** 있으면 빼고 없으면 더한다 (4개가 차 있으면 그대로) */
export function toggleConcept(ids: readonly TripConceptId[], id: TripConceptId): TripConceptId[] {
  if (ids.includes(id)) return ids.filter((x) => x !== id);
  return ids.length >= MAX_CONCEPTS ? [...ids] : [...ids, id];
}

export const conceptColor = (id: TripConceptId): string =>
  TRIP_CONCEPTS.find((c) => c.id === id)!.color;
