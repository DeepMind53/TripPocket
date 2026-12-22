import { zonedEpoch } from './checkinOpen';
import { moonAt } from './skyScene';

/**
 * 실험실 "별 보기 좋은 밤" (starNight, 2026-12-22): 그날 밤(20~23시) 예보가 모두 맑음(날씨 코드 0·1)이고
 * 22시 달이 40% 아래로 밝으면 별 보기 좋은 밤. 예보는 이미 받는 Open-Meteo 시간별 날씨 코드, 달은 기기 계산
 */
const NIGHT_HOURS = [20, 21, 22, 23];
const MOON_MAX = 0.4;

export interface StarNight {
  /** 달 밝기 0~100(%) */
  moon: number;
}

export function starNightOf(
  date: string,
  timezone: string,
  hourCodes: readonly (number | undefined)[] | undefined,
): StarNight | null {
  if (!hourCodes) return null;
  const night = NIGHT_HOURS.map((h) => hourCodes[h]);
  if (night.some((c) => c === undefined || c > 1)) return null;
  let ms: number;
  try {
    ms = zonedEpoch(date, '22:00', timezone);
  } catch {
    return null;
  }
  const lit = moonAt(ms).lit;
  return lit < MOON_MAX ? { moon: Math.round(lit * 100) } : null;
}
