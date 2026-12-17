import type { LegMode } from '@trippocket/shared';

/**
 * 길찾기로 잴 수 없는 수단의 어림 시간(분) — 페리·케이블카 (2026-12-17 사용자 요청).
 * 케이블카는 이름이 알려진 노선이면 그 노선의 탑승 시간, 아니면 직선거리로.
 * 노선 시간은 2026-12-17 웹 검색으로 찾은 편도 대략값 (운행 속도·날씨에 따라 달라진다)
 */
const CABLE_CARS: readonly { keys: readonly string[]; min: number }[] = [
  // 통영 미륵산 케이블카: 하부역 → 상부역 약 10분
  { keys: ['미륵산', '통영케이블카'], min: 10 },
  // 여수 해상 케이블카: 돌산 ↔ 자산 편도 약 13분
  { keys: ['여수해상케이블카', '돌산공원', '자산공원'], min: 13 },
  // 홍콩 옹핑 360: 약 25분 (5.7km)
  { keys: ['옹핑', 'ngongping', 'np360'], min: 25 },
];

/** 케이블카 평균 속도 — 분당 약 300m (곤돌라 초속 5m 안팎) */
const CABLE_M_PER_MIN = 300;
/** 페리 평균 속도 — 시속 약 30km */
const FERRY_KMH = 30;

const norm = (s: string) => s.toLowerCase().replace(/[\s·\-_()]/g, '');

export function roughLegMin(
  modes: readonly LegMode[],
  km: number | null,
  names: readonly string[] = [],
): number | null {
  if (modes.length !== 1) return null;
  const m = modes[0];
  if (m === 'cablecar') {
    const text = names.map(norm).join('|');
    const line = CABLE_CARS.find((c) => c.keys.some((k) => text.includes(norm(k))));
    if (line) return line.min;
    return km === null ? null : Math.max(3, Math.round((km * 1000) / CABLE_M_PER_MIN));
  }
  if (m === 'ferry') return km === null ? null : Math.max(5, Math.round((km / FERRY_KMH) * 60));
  return null;
}
