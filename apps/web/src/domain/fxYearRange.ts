/**
 * 실험실 "1년 중 지금 환율" (fxYearRange, 2026-12-15): 지난 1년 환율 안에서 오늘 값의 자리.
 * 사실만 (낮은 편·높은 편, 하위·상위 몇 %) — 사라·팔라는 말은 하지 않는다.
 * 순수 함수만 — 받기는 data/services/fxYearService.ts
 */

/** Frankfurter(유럽중앙은행)가 원화 기준으로 주는 통화 (대만달러·베트남 동 등은 서버 보조 기록으로) */
export const FRANKFURTER_CODES: ReadonlySet<string> = new Set([
  'AUD',
  'BGN',
  'BRL',
  'CAD',
  'CHF',
  'CNY',
  'CZK',
  'DKK',
  'EUR',
  'GBP',
  'HKD',
  'HUF',
  'IDR',
  'ILS',
  'INR',
  'ISK',
  'JPY',
  'MXN',
  'MYR',
  'NOK',
  'NZD',
  'PHP',
  'PLN',
  'RON',
  'SEK',
  'SGD',
  'THB',
  'TRY',
  'USD',
  'ZAR',
]);

export interface FxYearPoint {
  date: string;
  /** 표시 단위(1 또는 100)당 원화 */
  rate: number;
}

export interface FxYearRange {
  now: number;
  min: number;
  max: number;
  /** 막대 위 자리 0~1 (최저 0, 최고 1) */
  pos: number;
  /** 낮은 편 · 중간쯤 · 높은 편 */
  level: 'low' | 'mid' | 'high';
  /** low·mid: 하위 몇 %(지금 이하인 날 비율), high: 상위 몇 % (지금 이상인 날 비율). 1~100 */
  pct: number;
}

/**
 * Frankfurter 기간 응답 `{ rates: { "2026-01-02": { "JPY": 0.107 } } }` (원화 1원당 외화)
 * → 날짜순 [표시 단위당 원화]. 이상한 값은 뺀다
 */
export function parseFxSeries(body: unknown, code: string, unit: number): FxYearPoint[] {
  const rates =
    typeof body === 'object' && body !== null ? (body as { rates?: unknown }).rates : undefined;
  if (typeof rates !== 'object' || rates === null) return [];
  return Object.entries(rates as Record<string, unknown>)
    .flatMap(([date, day]): FxYearPoint[] => {
      const v =
        typeof day === 'object' && day !== null
          ? (day as Record<string, unknown>)[code]
          : undefined;
      return /^\d{4}-\d{2}-\d{2}$/.test(date) && typeof v === 'number' && v > 0
        ? [{ date, rate: (1 / v) * unit }]
        : [];
    })
    .sort((a, b) => (a.date < b.date ? -1 : 1));
}

/** 마지막 값(오늘)이 1년 중 어디쯤인지. 30일치 미만이거나 값이 모두 같으면 null */
export function fxYearRange(points: readonly FxYearPoint[]): FxYearRange | null {
  if (points.length < 30) return null;
  const values = points.map((p) => p.rate);
  const now = values[values.length - 1]!;
  const min = Math.min(...values);
  const max = Math.max(...values);
  if (max - min <= 0) return null;
  const n = values.length;
  const atOrBelow = values.filter((v) => v <= now).length;
  const atOrAbove = values.filter((v) => v >= now).length;
  const lowPct = Math.max(1, Math.round((atOrBelow / n) * 100));
  const highPct = Math.max(1, Math.round((atOrAbove / n) * 100));
  const level = lowPct <= 33 ? 'low' : highPct <= 33 ? 'high' : 'mid';
  return {
    now,
    min,
    max,
    pos: (now - min) / (max - min),
    level,
    pct: level === 'high' ? highPct : lowPct,
  };
}
