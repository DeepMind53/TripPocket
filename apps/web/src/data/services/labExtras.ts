import { monthClimate, type DailyRecord, type MonthClimate } from '../../domain/bestMonths';
import { externalAllowed, reportExternal } from '../api/usage';
import { settingsRepo } from '../repositories/settingsRepo';

/**
 * 실험실 4차 (2026-12-22) 외부 값 — Open-Meteo (비상업 무료·키 없음, 이미 쓰는 open_meteo 사용량으로 센다).
 * - 높은 곳 주의: 장소 좌표(소수 둘째 자리)의 해발 고도 (Elevation API, 바뀌지 않으니 한 번 받으면 계속)
 * - 가기 좋은 달: 도시 좌표의 지난 3년 하루 최고기온·강수량 → 달마다 요약만 90일 저장
 * 보내는 것은 장소·도시 좌표뿐 (사용자 위치 아님). 못 받으면 저장해 둔 값, 그것도 없으면 null
 */
const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null;
const arr = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const offline = () => typeof navigator !== 'undefined' && navigator.onLine === false;

async function counted(url: string): Promise<unknown> {
  if (!(await externalAllowed('open_meteo'))) throw new Error('open_meteo paused');
  reportExternal('open_meteo');
  const res = await fetch(url);
  if (!res.ok) throw new Error(`open-meteo ${res.status}`);
  return res.json();
}

/** 해발 고도(m, 정수). 바다·실패면 null */
export async function getElevation(lat: number, lng: number): Promise<number | null> {
  const la = lat.toFixed(2);
  const ln = lng.toFixed(2);
  const key = `elev1:${la},${ln}`;
  const hit = await settingsRepo.get<{ m: number } | null>(key, null);
  if (hit) return hit.m;
  if (offline()) return null;
  try {
    const body = await counted(
      `https://api.open-meteo.com/v1/elevation?latitude=${la}&longitude=${ln}`,
    );
    const m = isObj(body) ? arr(body.elevation)[0] : undefined;
    if (typeof m !== 'number' || !Number.isFinite(m)) return null;
    await settingsRepo.set(key, { m: Math.round(m) });
    return Math.round(m);
  } catch {
    return null;
  }
}

const CLIMATE_TTL = 90 * 86_400_000;

/** 지난 3년(올해 빼고) 달마다 평균 최고기온·비 온 날 비율 */
export async function getMonthClimate(
  lat: number,
  lng: number,
  now = new Date(),
): Promise<MonthClimate[] | null> {
  const la = lat.toFixed(2);
  const ln = lng.toFixed(2);
  const key = `months1:${la},${ln}`;
  const hit = await settingsRepo.get<{ fetchedAt: number; value: MonthClimate[] } | null>(
    key,
    null,
  );
  if (hit && Date.now() - hit.fetchedAt < CLIMATE_TTL) return hit.value;
  if (offline()) return hit?.value ?? null;
  const y = now.getFullYear();
  try {
    const body = await counted(
      `https://archive-api.open-meteo.com/v1/archive?latitude=${la}&longitude=${ln}` +
        `&start_date=${y - 3}-01-01&end_date=${y - 1}-12-31` +
        `&daily=temperature_2m_max,precipitation_sum&timezone=GMT`,
    );
    const daily = isObj(body) && isObj(body.daily) ? body.daily : {};
    const max = arr(daily.temperature_2m_max);
    const rain = arr(daily.precipitation_sum);
    const days = arr(daily.time).flatMap((date, i): DailyRecord[] => {
      const hi = max[i];
      const r = rain[i];
      return typeof date === 'string' && typeof hi === 'number' && typeof r === 'number'
        ? [{ date, max: hi, rain: r }]
        : [];
    });
    const value = monthClimate(days);
    if (value.length < 12) return hit?.value ?? null;
    await settingsRepo.set(key, { fetchedAt: Date.now(), value });
    return value;
  } catch {
    return hit?.value ?? null;
  }
}
