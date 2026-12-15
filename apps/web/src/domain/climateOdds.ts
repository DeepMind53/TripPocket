import { addDays, type LocalDate } from '@trippocket/shared';

/**
 * 실험실 "먼 날 비 확률" (climateOdds, 2026-12-15): 예보(16일)보다 먼 여행 날은
 * 지난 10년 같은 때(앞뒤 3일 포함) 기록으로 비 온 날 비율과 낮·밤 기온 중앙값을 보여 준다.
 * 순수 함수만 — 받기는 data/services/climateService.ts
 */

/** 하루 강수량이 이만큼(mm) 이상이면 비 온 날 */
export const RAIN_MM = 1;
/** 몇 해를 볼지 */
export const CLIMATE_YEARS = 10;
/** 그날 앞뒤 며칠까지 같은 때로 볼지 */
export const CLIMATE_PAD = 3;
/** 한 해에 받는 날 수 상한 (긴 여행도 요청이 커지지 않게) */
const MAX_SPAN = 31;

export interface ClimateDay {
  date: LocalDate;
  /** 하루 강수량 mm */
  rain: number;
  max: number;
  min: number;
}

export interface ClimateSummary {
  /** 실제로 기록이 있었던 해 수 */
  years: number;
  days: number;
  rainyDays: number;
  /** 비 온 날 비율 0~100 (반올림) */
  rainPct: number;
  /** 낮 최고·밤 최저 기온 중앙값 (반올림) */
  high: number;
  low: number;
}

/** 해를 옮긴 같은 날 (2월 29일 → 2월 28일) */
export function shiftYear(date: LocalDate, years: number): LocalDate {
  const y = Number(date.slice(0, 4)) + years;
  const md = date.slice(5) === '02-29' ? '02-28' : date.slice(5);
  return `${y}-${md}`;
}

/** 지난 `years`년 각 해의 같은 때 범위 (앞뒤 `pad`일, 한 해 최대 31일) — 가까운 해부터 */
export function climateRanges(
  from: LocalDate,
  to: LocalDate,
  years = CLIMATE_YEARS,
  pad = CLIMATE_PAD,
): { start: LocalDate; end: LocalDate }[] {
  const start = addDays(from, -pad);
  let end = addDays(to < from ? from : to, pad);
  if (end > addDays(start, MAX_SPAN - 1)) end = addDays(start, MAX_SPAN - 1);
  return Array.from({ length: years }, (_, i) => ({
    start: shiftYear(start, -(i + 1)),
    end: shiftYear(end, -(i + 1)),
  }));
}

function median(values: number[]): number {
  const s = [...values].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m]! : (s[m - 1]! + s[m]!) / 2;
}

/** 날마다의 기록 → 비 온 날 비율·기온 중앙값. 기록이 너무 적으면(3년치 미만 등) null */
export function summarizeClimate(days: readonly ClimateDay[]): ClimateSummary | null {
  const ok = days.filter(
    (d) => Number.isFinite(d.rain) && Number.isFinite(d.max) && Number.isFinite(d.min),
  );
  const years = new Set(ok.map((d) => d.date.slice(0, 4))).size;
  if (years < 3 || ok.length < 10) return null;
  const rainyDays = ok.filter((d) => d.rain >= RAIN_MM).length;
  return {
    years,
    days: ok.length,
    rainyDays,
    rainPct: Math.round((rainyDays / ok.length) * 100),
    high: Math.round(median(ok.map((d) => d.max))),
    low: Math.round(median(ok.map((d) => d.min))),
  };
}
