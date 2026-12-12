import type { ItineraryItem } from '@trippocket/shared';

/**
 * 파도·자외선을 보여 줄 바다 일정 (실험실 "해변 파도·자외선", docs/34 §4.3 G2·G3) — 순수 함수.
 * 해변 일정이거나 바다 근처로 가는 일정만 (사용자 요청 2026-12-12).
 * 이름(일정 제목·장소 이름)에 바다 말이 있어야 하고, 좌표가 있어야 한다.
 * 바다 예보 값이 없는 곳(내륙)은 화면에서 한 번 더 거른다 (Marine API가 빈 값)
 */
const SEA_WORDS =
  /해변|해수욕장|비치|바닷가|바다|해안|포구|방파제|등대|마리나|요트|스노클링|다이빙|서핑|패러세일링|호핑|beach|coast|seaside|ocean|marina|snorkel|surf|diving|playa|praia|plage|pantai|bãi|ビーチ|海岸|海水浴/i;

/** 숙소·이동·메모는 빼고 (숙소는 매일 반복돼 줄이 너무 많아진다) */
const SEA_KINDS: readonly ItineraryItem['kind'][] = [
  'place',
  'activity',
  'food',
  'cafe',
  'shopping',
];

/** 바다 일정이면 그 좌표, 아니면 null */
export function seaSpotCoords(
  item: Pick<ItineraryItem, 'kind' | 'title' | 'place'>,
): { lat: number; lng: number } | null {
  const c = item.place?.coords;
  if (!c || !SEA_KINDS.includes(item.kind)) return null;
  return SEA_WORDS.test(`${item.title} ${item.place?.name ?? ''}`) ? c : null;
}

/** 좌표를 소수 둘째 자리로 (보내는 값·저장 키를 같게, 지금 날씨와 같은 규칙) */
export const seaKey = (c: { lat: number; lng: number }): string =>
  `${c.lat.toFixed(2)},${c.lng.toFixed(2)}`;
