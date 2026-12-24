import { dayPop } from './outfit';
import type { DayWeather } from './weather';

/**
 * 예보 바뀐 날 (실험실 5차 2026-12-24): 전에 본 예보와 비교해 비 확률 30%p 이상 또는 최고 기온 4° 이상 바뀌면 한 줄.
 * 예보는 이 기기에 하루 한 장만 남긴다 (화면에서 localStorage)
 */
export interface ForecastSnap {
  max: number;
  min: number;
  pop: number | null;
}

export type ForecastShift = { kind: 'pop'; delta: number } | { kind: 'max'; delta: number };

export const POP_STEP = 30;
export const TEMP_STEP = 4;

export function snapOf(w: DayWeather): ForecastSnap {
  return { max: Math.round(w.max), min: Math.round(w.min), pop: dayPop(w) };
}

/** 비 확률 변화가 먼저, 그다음 최고 기온. 작은 변화는 null (잦은 알림 방지) */
export function shiftOf(prev: ForecastSnap, cur: ForecastSnap): ForecastShift | null {
  if (prev.pop !== null && cur.pop !== null) {
    const d = cur.pop - prev.pop;
    if (Math.abs(d) >= POP_STEP) return { kind: 'pop', delta: d };
  }
  const t = cur.max - prev.max;
  if (Math.abs(t) >= TEMP_STEP) return { kind: 'max', delta: t };
  return null;
}

export interface SnapStore {
  /** 마지막으로 본 날 (기기 날짜) */
  at: string;
  cur: ForecastSnap;
  /** 그 전날까지 본 예보 — 비교 기준 */
  prev?: ForecastSnap | undefined;
}

/** 오늘 본 예보를 쌓는다: 날이 바뀌었으면 어제 값이 비교 기준(prev)이 된다 */
export function pushSnap(store: SnapStore | null, today: string, cur: ForecastSnap): SnapStore {
  if (!store) return { at: today, cur };
  if (store.at === today) return { ...store, cur };
  return { at: today, cur, prev: store.cur };
}
