import type { LocalDate } from '@trippocket/shared';
import {
  climateRanges,
  summarizeClimate,
  type ClimateDay,
  type ClimateSummary,
} from '../../domain/climateOdds';
import { externalAllowed, reportExternal } from '../api/usage';
import { settingsRepo } from '../repositories/settingsRepo';

/**
 * 실험실 "먼 날 비 확률" (climateOdds, 2026-12-15): 지난 10년 같은 때의 하루 강수량·최고·최저
 * (Open-Meteo 과거 기록, 비상업 무료·키 없음 — 작년 같은 날 날씨와 같은 곳).
 * 해마다 그 기간만 받아(최대 31일 × 10번) 요약만 기기에 30일 저장한다.
 * 보내는 것은 목적지 도시 좌표(소수 둘째 자리)와 날짜뿐
 */
const TTL = 30 * 86_400_000;

interface Cached {
  fetchedAt: number;
  value: ClimateSummary;
}

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null;
const arr = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);

function parse(body: unknown): ClimateDay[] {
  const daily = isObj(body) && isObj(body.daily) ? body.daily : {};
  const rain = arr(daily.precipitation_sum);
  const max = arr(daily.temperature_2m_max);
  const min = arr(daily.temperature_2m_min);
  return arr(daily.time).flatMap((date, i): ClimateDay[] => {
    const r = rain[i];
    const hi = max[i];
    const lo = min[i];
    return typeof date === 'string' &&
      typeof r === 'number' &&
      typeof hi === 'number' &&
      typeof lo === 'number'
      ? [{ date, rain: r, max: hi, min: lo }]
      : [];
  });
}

async function loadYear(
  lat: string,
  lng: string,
  tz: string,
  start: LocalDate,
  end: LocalDate,
): Promise<ClimateDay[]> {
  if (!(await externalAllowed('open_meteo'))) throw new Error('open_meteo paused');
  reportExternal('open_meteo');
  const res = await fetch(
    `https://archive-api.open-meteo.com/v1/archive?latitude=${lat}&longitude=${lng}` +
      `&start_date=${start}&end_date=${end}` +
      `&daily=precipitation_sum,temperature_2m_max,temperature_2m_min` +
      `&timezone=${encodeURIComponent(tz)}`,
  );
  if (!res.ok) throw new Error(`climate ${res.status}`);
  return parse(await res.json());
}

/** 여행의 먼 날(from~to) 같은 때 지난 10년 요약. 못 받으면 저장해 둔 값, 그것도 없으면 null */
export async function getClimateOdds(
  lat: number,
  lng: number,
  timezone: string,
  from: LocalDate,
  to: LocalDate,
): Promise<ClimateSummary | null> {
  const la = lat.toFixed(2);
  const ln = lng.toFixed(2);
  const key = `climate1:${la},${ln}:${from}:${to}`;
  const hit = await settingsRepo.get<Cached | null>(key, null);
  if (hit && Date.now() - hit.fetchedAt < TTL) return hit.value;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return hit?.value ?? null;
  try {
    const years = await Promise.allSettled(
      climateRanges(from, to).map((r) => loadYear(la, ln, timezone, r.start, r.end)),
    );
    const value = summarizeClimate(years.flatMap((y) => (y.status === 'fulfilled' ? y.value : [])));
    if (!value) return hit?.value ?? null;
    await settingsRepo.set(key, { fetchedAt: Date.now(), value } satisfies Cached);
    return value;
  } catch {
    return hit?.value ?? null;
  }
}
