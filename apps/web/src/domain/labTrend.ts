/**
 * 실험실 "환율 2주 흐름"·"더 한산한 날" (2026-12-14) 계산 — React 없이
 */
export interface FxDay {
  date: string;
  /** 원화 기준 1단위 값 (서버 fx_rates.rate) */
  rate: number;
}
export interface FxTrendSummary {
  /** 표시 단위(엔 100 등)로 바꾼 값, 오래된 날부터 */
  values: number[];
  dates: string[];
  min: number;
  max: number;
  first: number;
  last: number;
  /** 어제(바로 앞 고시일) 대비 (표시 단위)와 % (소수 첫째 자리, 부호 없음) — 2026-12-15 사용자 요청 */
  dayChange: number;
  dayPct: number;
  /** 2주 최고 대비 (0 이하)·최저 대비 (0 이상)와 % */
  fromMax: number;
  fromMaxPct: number;
  fromMin: number;
  fromMinPct: number;
}

const round2 = (v: number) => Math.round(v * 100) / 100;

/** 2일 이상이면 요약, 아니면 null. unit = 표시 단위(1 또는 100) */
export function fxTrendSummary(days: readonly FxDay[], unit: number): FxTrendSummary | null {
  const ok = days.filter((d) => Number.isFinite(d.rate) && d.rate > 0).slice(-14);
  if (ok.length < 2) return null;
  const values = ok.map((d) => round2(d.rate * unit));
  const first = values[0]!;
  const last = values[values.length - 1]!;
  const prev = values[values.length - 2]!;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const pct = (d: number, base: number) => Math.round((Math.abs(d) / base) * 1000) / 10;
  return {
    values,
    dates: ok.map((d) => d.date),
    min,
    max,
    first,
    last,
    dayChange: round2(last - prev),
    dayPct: pct(last - prev, prev),
    fromMax: round2(last - max),
    fromMaxPct: pct(last - max, max),
    fromMin: round2(last - min),
    fromMinPct: pct(last - min, min),
  };
}

/** 값들 → w×h 칸 안 꺾은선 점 "x,y x,y" (같은 값뿐이면 가운데 가로선) */
export function sparkPoints(values: readonly number[], w: number, h: number, pad = 2): string {
  if (values.length === 0) return '';
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min;
  const step = values.length > 1 ? (w - pad * 2) / (values.length - 1) : 0;
  return values
    .map((v, i) => {
      const x = pad + i * step;
      const y = span === 0 ? h / 2 : pad + (1 - (v - min) / span) * (h - pad * 2);
      return `${Math.round(x * 10) / 10},${Math.round(y * 10) / 10}`;
    })
    .join(' ');
}

/** 이만큼(%p) 이상 낮을 때만 알려 준다 */
export const QUIET_GAP = 15;

/**
 * 여행 기간(from~to) 중 이날(current)을 뺀 날에서 집중률이 가장 낮은 날.
 * 이날보다 QUIET_GAP 이상 낮을 때만, 같으면 앞 날짜
 */
export function quietestDay(
  rateOn: (date: string) => number | null,
  dates: readonly string[],
  from: string,
  to: string,
  current: string,
  currentRate: number,
): { date: string; rate: number } | null {
  let best: { date: string; rate: number } | null = null;
  for (const d of dates) {
    if (d < from || d > to || d === current) continue;
    const r = rateOn(d);
    if (r === null) continue;
    if (!best || r < best.rate) best = { date: d, rate: r };
  }
  return best && currentRate - best.rate >= QUIET_GAP ? best : null;
}

/**
 * 글자색 (2026-12-15 사용자 요청): 내리면 빨강, 오르면 파랑. 1%마다 10%씩 진해지고 10%부터 가장 진하다
 * base = 원래 글자색 토큰
 */
export function fxTone(change: number, pct: number, base: string): string | undefined {
  const step = Math.min(10, Math.floor(pct));
  if (change === 0 || step < 1) return undefined;
  const hue = change < 0 ? 'var(--color-danger)' : 'var(--color-primary)';
  return `color-mix(in srgb, ${hue} ${step * 10}%, ${base})`;
}
