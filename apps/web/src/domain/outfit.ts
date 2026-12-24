import type { DayWeather } from './weather';

/**
 * 오늘 옷차림 (실험실 5차 2026-12-24): 낮 최고·최저 기온·비·바람으로 한 줄.
 * 기준은 국내 기온별 옷차림 표를 줄인 것 (28° 이상 반팔 … 5° 이하 패딩)
 */
export type OutfitTop = 'tee' | 'light' | 'long' | 'knit' | 'coat' | 'padding';
export type OutfitExtra = 'jacket' | 'windbreaker' | 'umbrella';

export interface Outfit {
  top: OutfitTop;
  extras: OutfitExtra[];
  /** 일교차 (°, 반올림) */
  swing: number;
}

/** 강수 확률 최대 (시간별 예보, 없으면 null) */
export function dayPop(w: Pick<DayWeather, 'hours'>): number | null {
  const pop = w.hours?.pop;
  return pop && pop.length ? Math.max(...pop) : null;
}

const RAIN_CODE = (c: number) => (c >= 51 && c <= 67) || (c >= 80 && c <= 82) || c >= 95;

export function outfitOf(w: DayWeather): Outfit {
  const max = Math.round(w.max);
  const swing = Math.round(w.max - w.min);
  const top: OutfitTop =
    max >= 28
      ? 'tee'
      : max >= 23
        ? 'light'
        : max >= 17
          ? 'long'
          : max >= 12
            ? 'knit'
            : max >= 6
              ? 'coat'
              : 'padding';
  const extras: OutfitExtra[] = [];
  const windy = (w.windMax ?? 0) >= 30;
  // 겉옷이 이미 두꺼우면(코트·패딩) 얇은 겉옷은 더하지 않는다
  if (windy && max >= 12) extras.push('windbreaker');
  else if (swing >= 10 && max >= 17) extras.push('jacket');
  const pop = dayPop(w);
  if ((pop ?? 0) >= 50 || (pop === null && RAIN_CODE(w.code))) extras.push('umbrella');
  return { top, extras, swing };
}
