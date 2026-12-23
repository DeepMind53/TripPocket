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

/**
 * 경로 다시 보기 "그때 날씨" (2026-12-23): 도시 좌표의 지난 날짜별 시간대 날씨 코드(0~23시).
 * 지난 기록 API(약 5일 늦게 채워짐)에서 받고, 비어 있는 최근 날은 예보 API의 지난 값으로.
 * 다 받으면 바뀌지 않으니 계속 저장. 못 받으면 빈 값
 */
export async function getPastHourCodes(
  lat: number,
  lng: number,
  tz: string,
  dates: readonly string[],
): Promise<Record<string, number[]>> {
  if (dates.length === 0) return {};
  const sorted = [...dates].sort();
  const from = sorted[0]!;
  const to = sorted[sorted.length - 1]!;
  const la = lat.toFixed(2);
  const ln = lng.toFixed(2);
  const key = `pasthours1:${la},${ln}:${from}:${to}`;
  const hit = await settingsRepo.get<Record<string, number[]> | null>(key, null);
  if (hit) return hit;
  if (offline()) return {};
  const parse = (body: unknown, out: Record<string, number[]>) => {
    const h = isObj(body) && isObj(body.hourly) ? body.hourly : {};
    const codes = arr(h.weather_code);
    arr(h.time).forEach((at, i) => {
      const c = codes[i];
      if (typeof at !== 'string' || typeof c !== 'number' || !/^\d{4}-\d{2}-\d{2}T\d{2}/.test(at))
        return;
      (out[at.slice(0, 10)] ??= [])[Number(at.slice(11, 13))] = c;
    });
  };
  const out: Record<string, number[]> = {};
  const q = `latitude=${la}&longitude=${ln}&hourly=weather_code&timezone=${encodeURIComponent(tz)}`;
  try {
    parse(
      await counted(
        `https://archive-api.open-meteo.com/v1/archive?${q}&start_date=${from}&end_date=${to}`,
      ),
      out,
    );
    if (!dates.every((d) => out[d]?.length)) {
      // 최근 날은 기록 API에 아직 없다 — 예보 API는 지난 약 3달까지 날짜로 물을 수 있다
      parse(
        await counted(
          `https://api.open-meteo.com/v1/forecast?${q}&start_date=${from}&end_date=${to}`,
        ),
        out,
      );
    }
  } catch {
    // 받은 데까지만
  }
  if (dates.every((d) => out[d]?.length)) await settingsRepo.set(key, out);
  return out;
}
