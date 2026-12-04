import type { ItineraryItem } from '@trippocket/shared';
import { weatherLook, type DayWeather } from './weather';

/**
 * 일정 시각에 비가 오는 야외 일정 (실험실 "비 오는 시간 일정", docs/35 B18).
 * 시작~끝 시각(없으면 시작 한 시간) 안에서 비·소나기·뇌우 예보이거나 강수 확률 50% 이상인 첫 시간.
 * 강수 확률이 없는 예전 예보면 표시하지 않는다 (확률을 보여 줄 수 없어서)
 */
export const RAIN_POP = 50;
const OUTDOOR: readonly ItineraryItem['kind'][] = ['place', 'activity'];

export function rainAt(
  w: DayWeather | undefined,
  item: Pick<ItineraryItem, 'kind' | 'startTime' | 'endTime'>,
): { h: number; p: number } | null {
  if (!w?.hours?.pop || !item.startTime || !OUTDOOR.includes(item.kind)) return null;
  const start = Number(item.startTime.slice(0, 2));
  let end = item.endTime ? Number(item.endTime.slice(0, 2)) : start;
  if (end < start) end = 23;
  for (let h = start; h <= Math.min(end, 23); h++) {
    const p = w.hours.pop[h];
    const code = w.hours.code[h];
    if (p === undefined) continue;
    const kind = code === undefined ? null : weatherLook(code).kind;
    if (p >= RAIN_POP || kind === 'rain' || kind === 'storm' || kind === 'drizzle') return { h, p };
  }
  return null;
}

/** 실내 찾기 검색어 — 그 나라 말로 (지도 앱 검색) */
export function indoorKeyword(countryCode: string | undefined): string {
  if (countryCode === 'KR') return '실내 가볼만한곳';
  if (countryCode === 'JP') return '屋内 観光';
  return 'indoor attractions';
}
