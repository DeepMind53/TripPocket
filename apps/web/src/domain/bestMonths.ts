/**
 * 실험실 "가기 좋은 달" (bestMonths, 2026-12-22): 지난 3년 하루 기록(Open-Meteo 과거 날씨)을 달마다 모아
 * 평균 최고기온·비 온 날(1mm 넘음) 비율을 낸다. 낮 최고 18~28도이고 비 온 날이 적을수록 점수가 높다.
 * 점수 상위 달(최대 3개, 최고 점수보다 10점 안쪽)을 "가기 좋은 달"로
 */
export interface MonthClimate {
  /** 1~12 */
  month: number;
  /** 평균 최고기온 (°C, 정수) */
  max: number;
  /** 비 온 날 비율 (0~100, 정수) */
  rainPct: number;
}

export interface DailyRecord {
  date: string;
  max: number;
  rain: number;
}

export function monthClimate(days: readonly DailyRecord[]): MonthClimate[] {
  const acc = Array.from({ length: 12 }, () => ({ n: 0, max: 0, wet: 0 }));
  for (const d of days) {
    const m = Number(d.date.slice(5, 7));
    const a = acc[m - 1];
    if (!a) continue;
    a.n++;
    a.max += d.max;
    if (d.rain >= 1) a.wet++;
  }
  return acc.flatMap((a, i) =>
    a.n === 0
      ? []
      : [{ month: i + 1, max: Math.round(a.max / a.n), rainPct: Math.round((a.wet / a.n) * 100) }],
  );
}

const score = (m: MonthClimate) => {
  const heat = m.max < 18 ? 18 - m.max : m.max > 28 ? m.max - 28 : 0;
  return 100 - heat * 4 - m.rainPct;
};

export function bestMonthsOf(months: readonly MonthClimate[]): number[] {
  if (months.length < 12) return [];
  const scored = months.map((m) => ({ m: m.month, s: score(m) })).sort((a, z) => z.s - a.s);
  const top = scored[0]!.s;
  return scored
    .filter((x) => x.s >= top - 10)
    .slice(0, 3)
    .map((x) => x.m)
    .sort((a, z) => a - z);
}
