/**
 * 실험실 계산 (2026-12-14) — 더위 지수 단계·꽃가루 단계·홍콩 신호·공항 지연·짐 무게·환율 목표. React 없이 순수 함수
 */

/** 일본 환경성 더위 지수(WBGT) 단계: 21 미만 거의 안전 · 21 주의 · 25 경계 · 28 엄중 경계 · 31 위험 */
export type HeatLevel = 'safe' | 'care' | 'warn' | 'severe' | 'danger';
export function heatLevel(wbgt: number): HeatLevel {
  if (wbgt >= 31) return 'danger';
  if (wbgt >= 28) return 'severe';
  if (wbgt >= 25) return 'warn';
  if (wbgt >= 21) return 'care';
  return 'safe';
}

/** Open-Meteo 꽃가루 (유럽 CAMS, grains/m³) */
export const POLLEN_TYPES = [
  'alder_pollen',
  'birch_pollen',
  'olive_pollen',
  'grass_pollen',
  'mugwort_pollen',
  'ragweed_pollen',
] as const;
export type PollenType = (typeof POLLEN_TYPES)[number];
export type PollenLevel = 'low' | 'mid' | 'high';

/** 단계 기준 (미국 알레르기 협회 NAB 기준을 따름): 나무 15·90, 풀 5·20, 잡초 10·50 이상이면 보통·높음 */
const POLLEN_LIMIT: Record<PollenType, [number, number]> = {
  alder_pollen: [15, 90],
  birch_pollen: [15, 90],
  olive_pollen: [15, 90],
  grass_pollen: [5, 20],
  mugwort_pollen: [10, 50],
  ragweed_pollen: [10, 50],
};
export function pollenLevel(type: PollenType, v: number): PollenLevel {
  const [mid, high] = POLLEN_LIMIT[type];
  return v >= high ? 'high' : v >= mid ? 'mid' : 'low';
}

export interface PollenDay {
  date: string;
  /** 그날 보통 이상인 꽃가루 (높은 단계 먼저) */
  top: { type: PollenType; level: PollenLevel }[];
}

/** 시간별 값 → 날마다 종류별 최고값의 단계. 보통 이상만 남긴다 */
export function pollenDays(
  times: readonly unknown[],
  series: Partial<Record<PollenType, readonly unknown[]>>,
): PollenDay[] {
  const max = new Map<string, Map<PollenType, number>>();
  times.forEach((t, i) => {
    if (typeof t !== 'string' || !/^\d{4}-\d{2}-\d{2}/.test(t)) return;
    const date = t.slice(0, 10);
    const day = max.get(date) ?? new Map<PollenType, number>();
    for (const type of POLLEN_TYPES) {
      const v = series[type]?.[i];
      if (typeof v === 'number' && Number.isFinite(v))
        day.set(type, Math.max(day.get(type) ?? 0, v));
    }
    max.set(date, day);
  });
  const rank = { high: 2, mid: 1, low: 0 };
  return [...max]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, day]) => ({
      date,
      top: [...day]
        .map(([type, v]) => ({ type, level: pollenLevel(type, v) }))
        .filter((x) => x.level !== 'low')
        .sort((a, b) => rank[b.level] - rank[a.level]),
    }));
}

/** 꽃가루 예보가 있는 유럽 나라 (Open-Meteo 유럽 대기질 모델 범위) */
export const POLLEN_COUNTRIES = new Set(
  'AD AL AT BA BE BG CH CY CZ DE DK EE ES FI FR GB GR HR HU IE IS IT LI LT LU LV MC ME MK MT NL NO PL PT RO RS SE SI SK SM UA VA XK'.split(
    ' ',
  ),
);

/**
 * 홍콩 신호 (천문대 경보 id "hko-<코드>") → 여행자에게 알려 줄 단계. 높은 것 하나.
 * 8호 이상·흑색 폭우: 대중교통·가게·관광지가 멈출 수 있음 / 3호·적색 폭우: 야외·바다 일정 주의
 */
export type HkSignal = 'tc8' | 'black' | 'tc3' | 'red';
export function hkSignal(alertIds: readonly string[]): HkSignal | null {
  const codes = alertIds.filter((id) => id.startsWith('hko-')).map((id) => id.slice(4));
  if (codes.some((c) => /^TC(8|9|10)/.test(c))) return 'tc8';
  if (codes.includes('WRAINB')) return 'black';
  if (codes.includes('TC3')) return 'tc3';
  if (codes.includes('WRAINR')) return 'red';
  return null;
}

/** 예약 공항 코드(앞 3글자) — "SFO 샌프란시스코" → SFO */
export const airportCode = (place?: string): string | undefined => {
  const c = place?.trim().toUpperCase().slice(0, 3);
  return c && /^[A-Z]{3}$/.test(c) ? c : undefined;
};

/** 짐 무게 합 (g) */
export const bagTotal = (weights: readonly (number | undefined)[]): number =>
  weights.reduce<number>((s, w) => s + (w && w > 0 ? w : 0), 0);

/** "1.2" · "800g" · "1.5kg" → g (모르면 undefined). 단위가 없으면 kg */
export function parseWeight(text: string): number | undefined {
  const m = /^\s*(\d+(?:[.,]\d+)?)\s*(kg|g)?\s*$/i.exec(text);
  if (!m) return undefined;
  const n = Number(m[1]!.replace(',', '.'));
  const g = m[2]?.toLowerCase() === 'g' ? n : n * 1000;
  return g > 0 && g <= 50_000 ? Math.round(g) : undefined;
}

/** g → "1.2kg" · "800g" */
export const formatWeight = (g: number): string =>
  g >= 1000 ? `${(Math.round(g / 100) / 10).toString()}kg` : `${Math.round(g)}g`;

/**
 * 환율 목표 (실험실 "fxTarget"): 원화 기준 표시 단위(엔화 100엔 등)당 목표 환율.
 * below = 이 값 이하가 되면(외화가 싸지면), 아니면 이상이 되면
 */
export interface FxTarget {
  currency: string;
  rate: number;
  below: boolean;
}
export const fxTargetHit = (t: FxTarget, rate: number): boolean =>
  t.below ? rate <= t.rate : rate >= t.rate;
