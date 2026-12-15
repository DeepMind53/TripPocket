import { offsetMinutes } from './travelExtras';

/**
 * 차 이동 시간 막힘 보정 (2026-12-15 사용자 요청 "거리로만 재서 너무 빨라 보여"): 교통을 반영하지 못한
 * 시간(한국 OSM 길·Google 무료량을 다 쓴 때)에 출발 시각별 어림 배수를 곱한다. 실제 교통이 아닌 평균 어림.
 * 평일 출근 7~9시 1.5 · 퇴근 17~19시 1.6 · 낮 10~16시 1.25 · 저녁 20~21시 1.15 · 그 밖 1.
 * 주말 10~19시 1.3 · 그 밖 1. 시각을 모르면 1.2
 */
export function congestionFactor(
  date: string | null | undefined,
  time: string | undefined,
): number {
  if (!date || !time || !/^\d{2}:\d{2}$/.test(time)) return 1.2;
  const h = Number(time.slice(0, 2));
  const [y, m, d] = date.split('-').map(Number) as [number, number, number];
  const day = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
  const weekend = day === 0 || day === 6;
  if (weekend) return h >= 10 && h < 20 ? 1.3 : 1;
  if (h >= 7 && h < 10) return 1.5;
  if (h >= 17 && h < 20) return 1.6;
  if (h >= 10 && h < 17) return 1.25;
  if (h >= 20 && h < 22) return 1.15;
  return 1;
}

/** 막힘 없는 시간 × 배수 (5분 단위 올림 없이 반올림, 1분 이상) */
export const withCongestion = (min: number, factor: number) =>
  Math.max(1, Math.round(min * factor));

/** 여행지 날짜·시각 → UTC ms (서버가 그 시각 교통 예측으로 재게). 틀린 값이면 undefined */
export function departEpoch(
  date: string | null | undefined,
  time: string | undefined,
  timeZone: string,
): number | undefined {
  if (!date || !time || !/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^\d{2}:\d{2}$/.test(time))
    return undefined;
  const [y, m, d] = date.split('-').map(Number) as [number, number, number];
  const asUtc = Date.UTC(y, m - 1, d, Number(time.slice(0, 2)), Number(time.slice(3, 5)));
  try {
    // 그 시각 무렵의 시차로 한 번 맞추고, 서머타임 경계면 한 번 더
    const first = asUtc - offsetMinutes(timeZone, asUtc) * 60_000;
    return asUtc - offsetMinutes(timeZone, first) * 60_000;
  } catch {
    return undefined;
  }
}

/** 차(자가용·택시)로만 고른 구간인지 */
export const isDriveLeg = (modes: readonly string[]) =>
  modes.length === 1 && (modes[0] === 'car' || modes[0] === 'taxi');

/**
 * 보여 줄 분: 차 구간이고 교통을 반영하지 못한 값이면 출발 시각 배수를 곱한다.
 * adjusted = 어림 배수를 곱했음 (화면에 "혼잡 예상")
 */
export function shownLegMin(
  eta: { min?: number | undefined; traffic?: boolean | undefined } | null | undefined,
  modes: readonly string[],
  date: string | null | undefined,
  time: string | undefined,
): { min: number; adjusted: boolean } | undefined {
  if (eta?.min === undefined) return undefined;
  if (!isDriveLeg(modes) || eta.traffic) return { min: eta.min, adjusted: false };
  const f = congestionFactor(date, time);
  return { min: withCongestion(eta.min, f), adjusted: f > 1 };
}
