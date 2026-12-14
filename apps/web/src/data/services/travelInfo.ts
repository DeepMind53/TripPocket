import type { KoreanMission, LocalDate, MissionsInfo } from '@trippocket/shared';
import type { Holiday } from '../../domain/holidays';
import { dailyAir, type DayAir } from '../../domain/air';
import { pollenDays, POLLEN_TYPES, type PollenDay } from '../../domain/labWorld';
import type { DayWeather } from '../../domain/weather';
import { api } from '../api/client';
import { externalAllowed, reportExternal, type BrowserApi } from '../api/usage';
import { settingsRepo } from '../repositories/settingsRepo';

/**
 * 달력에 보여줄 공휴일·날씨 (무료·키 없음, docs/08 L 그룹):
 * - 공휴일: Nager.Date (https://date.nager.at) — 대만·태국·말레이시아 등은 미지원
 * - 날씨: Open-Meteo (https://open-meteo.com, 비상업 무료) — 예보는 16일까지
 * 받은 값은 기기에 저장해 오프라인에서도 보여준다. 실패해도 앱은 그대로 동작(빈 값).
 * 보내는 정보: 나라 코드·연도, 목적지 도시 좌표뿐 (사용자 위치·개인정보 없음)
 */

/** 관리자가 멈춘 외부 API는 부르지 않는다 (실패로 처리 → 저장해 둔 값). 부르면 사용 기록 (API 사용량) */
async function fetchCounted(id: BrowserApi, url: string): Promise<Response> {
  if (!(await externalAllowed(id))) throw new Error(`${id} paused`);
  reportExternal(id);
  return fetch(url);
}

const DAY = 86_400_000;
const HOLIDAY_TTL = 30 * DAY;
const WEATHER_TTL = 3 * 3_600_000;

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null;
const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const arr = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);

interface Cached<T> {
  fetchedAt: number;
  value: T;
}

async function cached<T>(
  key: string,
  ttl: number,
  load: () => Promise<T>,
  fallback: T,
): Promise<T> {
  const hit = await settingsRepo.get<Cached<T> | null>(key, null);
  if (hit && Date.now() - hit.fetchedAt < ttl) return hit.value;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return hit?.value ?? fallback;
  try {
    const value = await load();
    await settingsRepo.set(key, { fetchedAt: Date.now(), value } satisfies Cached<T>);
    return value;
  } catch {
    // 네트워크·형식 오류: 예전 값이 있으면 그것을, 없으면 빈 값
    return hit?.value ?? fallback;
  }
}

/**
 * 무료 API가 없는 나라: 앱에 담아 둔 공휴일 (Google 캘린더 공휴일 피드에서 scripts/gen-holidays.mjs로 생성).
 * 그 나라를 고를 때만 불러온다.
 */
const BUNDLED: Record<string, () => Promise<{ default: string[][] }>> = {
  TH: () => import('../holidays/TH.json'),
  MY: () => import('../holidays/MY.json'),
};

async function loadBundled(countryCode: string, year: number): Promise<Holiday[] | null> {
  const load = BUNDLED[countryCode];
  if (!load) return null;
  const list = (await load()).default.filter(([date]) => date?.startsWith(`${year}-`));
  if (list.length === 0) return null; // 담아 둔 해를 넘어감
  return list.map(([date = '', name = '']) => ({ date, countryCode, localName: name, name }));
}

/** 한 나라·한 해의 공휴일. 지원하지 않는 나라는 null (그것도 저장해 다시 묻지 않음), 오류는 [] */
export function getHolidays(countryCode: string, year: number): Promise<Holiday[] | null> {
  if (countryCode in BUNDLED) return loadBundled(countryCode, year);
  return cached(
    `holidays:${countryCode}:${year}`,
    HOLIDAY_TTL,
    async () => {
      if (countryCode === 'TW') return loadTaiwan(year);
      const res = await fetchCounted(
        'nager_date',
        `https://date.nager.at/api/v3/PublicHolidays/${year}/${countryCode}`,
      );
      if (res.status === 404 || res.status === 204) return null;
      if (!res.ok) throw new Error(`holidays ${res.status}`);
      // 외부 응답은 믿지 않고 필요한 칸만 확인해서 쓴다. 전국 공휴일만 (지역 공휴일 제외)
      return arr(await res.json()).flatMap((h): Holiday[] =>
        isObj(h) &&
        typeof h.date === 'string' &&
        DATE_RE.test(h.date) &&
        typeof h.localName === 'string' &&
        typeof h.name === 'string' &&
        h.global !== false
          ? [{ date: h.date, countryCode, localName: h.localName, name: h.name }]
          : [],
      );
    },
    [] as Holiday[] | null,
  );
}

/**
 * 대만: 행정원 인사행정총처 공식 근무일 달력을 옮긴 TaiwanCalendar (jsDelivr, 무료·키 없음).
 * 정부 발표 후 해마다 추가된다. 쉬는 날 중 이름이 있는 날만 (그냥 주말 제외)
 */
async function loadTaiwan(year: number): Promise<Holiday[] | null> {
  const res = await fetchCounted(
    'jsdelivr',
    `https://cdn.jsdelivr.net/gh/ruyut/TaiwanCalendar/data/${year}.json`,
  );
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`holidays ${res.status}`);
  return arr(await res.json()).flatMap((d): Holiday[] => {
    if (!isObj(d) || d.isHoliday !== true || typeof d.description !== 'string') return [];
    const ymd = typeof d.date === 'string' ? d.date : '';
    const date = `${ymd.slice(0, 4)}-${ymd.slice(4, 6)}-${ymd.slice(6, 8)}`;
    if (!d.description || !DATE_RE.test(date)) return [];
    return [
      {
        date,
        countryCode: 'TW',
        localName: d.description,
        name: TW_EN[d.description] ?? d.description,
      },
    ];
  });
}

/** 대만 공휴일 중국어 이름 → 영어 (한국어는 domain/holidays의 KO_NAMES) */
const TW_EN: Record<string, string> = {
  開國紀念日: 'Founding Day of the Republic of China',
  小年夜: 'Lunar New Year',
  農曆除夕: 'Lunar New Year',
  春節: 'Lunar New Year',
  補假: 'Substitute Holiday',
  和平紀念日: 'Peace Memorial Day',
  兒童節: "Children's Day",
  清明節: 'Tomb Sweeping Day',
  勞動節: 'Labor Day',
  端午節: 'Dragon Boat Festival',
  中秋節: 'Mid-Autumn Festival',
  '孔子誕辰紀念日/教師節': "Teachers' Day",
  國慶日: 'National Day',
  臺灣光復暨金門古寧頭大捷紀念日: 'Retrocession Day',
  行憲紀念日: 'Constitution Day',
};

/**
 * 목적지 좌표의 미세먼지(PM2.5)·자외선 예보 (Open-Meteo 대기질, CAMS — 5일까지, docs/26 A3).
 * 보내는 것은 도시 좌표(소수 둘째 자리)뿐. 실패하면 빈 값
 */
export function getAirQuality(
  lat: number,
  lng: number,
  timezone: string,
): Promise<Record<LocalDate, DayAir>> {
  return cached(
    `air1:${lat.toFixed(2)},${lng.toFixed(2)}`,
    WEATHER_TTL,
    async () => {
      const url =
        `https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${lat.toFixed(2)}&longitude=${lng.toFixed(2)}` +
        `&hourly=pm2_5,uv_index&forecast_days=5&timezone=${encodeURIComponent(timezone)}`;
      const res = await fetchCounted('open_meteo', url);
      if (!res.ok) throw new Error(`air ${res.status}`);
      const body: unknown = await res.json();
      const h = isObj(body) && isObj(body.hourly) ? body.hourly : {};
      return dailyAir(arr(h.time), arr(h.pm2_5), arr(h.uv_index));
    },
    {},
  );
}

/**
 * 실험실 "유럽 꽃가루" (2026-12-14): 목적지 좌표의 꽃가루 예보 (Open-Meteo 대기질 — 유럽만, 4일까지).
 * 보내는 것은 도시 좌표(소수 둘째 자리)뿐. 실패하면 빈 목록
 */
export function getPollen(lat: number, lng: number, timezone: string): Promise<PollenDay[]> {
  return cached(
    `pollen1:${lat.toFixed(2)},${lng.toFixed(2)}`,
    WEATHER_TTL,
    async () => {
      const url =
        `https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${lat.toFixed(2)}&longitude=${lng.toFixed(2)}` +
        `&hourly=${POLLEN_TYPES.join(',')}&forecast_days=4&timezone=${encodeURIComponent(timezone)}`;
      const res = await fetchCounted('open_meteo', url);
      if (!res.ok) throw new Error(`pollen ${res.status}`);
      const body: unknown = await res.json();
      const h = isObj(body) && isObj(body.hourly) ? body.hourly : {};
      return pollenDays(arr(h.time), Object.fromEntries(POLLEN_TYPES.map((k) => [k, arr(h[k])])));
    },
    [],
  );
}

/** 목적지 좌표의 일별 예보 (오늘부터 16일) + 지난 7일 실제에 가까운 값 (past_days, 날씨 정보 화면 '여행 전날' 등) */
export function getForecast(
  lat: number,
  lng: number,
  timezone: string,
): Promise<Record<LocalDate, DayWeather>> {
  // 지난 7일을 더하면서 저장 키를 바꿨다 (예전 저장본에는 지난 날이 없음)
  // 시간별 예보를 더하면서 저장 키를 바꿨다 (2026-10-28, 예전 저장본에는 시간별이 없음)
  // weather4: 시간대별 강수 확률을 더함 (docs/35 B18) — 키가 바뀌어 예전 캐시는 한 번 다시 받는다
  // weather5: 하루 최고 자외선(uv_index_max)을 더함 (docs/34 G3, 2026-12-12)
  // weather6: 하루 최대 풍속(wind_speed_10m_max)을 더함 (실험실 날씨 배경 바람, 2026-12-13)
  const key = `weather6:${lat.toFixed(2)},${lng.toFixed(2)}`;
  return cached(
    key,
    WEATHER_TTL,
    async () => {
      const url =
        `https://api.open-meteo.com/v1/forecast?latitude=${lat.toFixed(2)}&longitude=${lng.toFixed(2)}` +
        `&daily=weather_code,temperature_2m_max,temperature_2m_min,uv_index_max,wind_speed_10m_max&forecast_days=16&past_days=7` +
        `&hourly=weather_code,temperature_2m,precipitation_probability` +
        `&timezone=${encodeURIComponent(timezone)}`;
      const res = await fetchCounted('open_meteo', url);
      if (!res.ok) throw new Error(`weather ${res.status}`);
      const body: unknown = await res.json();
      const daily = isObj(body) && isObj(body.daily) ? body.daily : {};
      const codes = arr(daily.weather_code);
      const maxs = arr(daily.temperature_2m_max);
      const mins = arr(daily.temperature_2m_min);
      const uvs = arr(daily.uv_index_max);
      const winds = arr(daily.wind_speed_10m_max);
      const out: Record<LocalDate, DayWeather> = {};
      // 시간별: "2026-10-30T11:00" → 그날 11번째 칸
      const hourly = isObj(body) && isObj(body.hourly) ? body.hourly : {};
      const hCodes = arr(hourly.weather_code);
      const hTemps = arr(hourly.temperature_2m);
      const hPops = arr(hourly.precipitation_probability);
      const hours: Record<string, { code: number[]; temp: number[]; pop: number[] }> = {};
      arr(hourly.time).forEach((at, i) => {
        const code = num(hCodes[i]);
        const temp = num(hTemps[i]);
        if (
          typeof at !== 'string' ||
          !/^\d{4}-\d{2}-\d{2}T\d{2}/.test(at) ||
          code === null ||
          temp === null
        )
          return;
        const day = (hours[at.slice(0, 10)] ??= { code: [], temp: [], pop: [] });
        const h = Number(at.slice(11, 13));
        day.code[h] = code;
        day.temp[h] = temp;
        const pop = num(hPops[i]);
        if (pop !== null) day.pop[h] = pop;
      });
      arr(daily.time).forEach((date, i) => {
        const code = num(codes[i]);
        const max = num(maxs[i]);
        const min = num(mins[i]);
        if (
          typeof date === 'string' &&
          DATE_RE.test(date) &&
          code !== null &&
          max !== null &&
          min !== null
        ) {
          const uv = num(uvs[i]);
          const wind = num(winds[i]);
          out[date] = {
            code,
            min,
            max,
            ...(hours[date] ? { hours: hours[date] } : {}),
            ...(uv !== null ? { uvMax: Math.round(uv) } : {}),
            ...(wind !== null ? { windMax: Math.round(wind) } : {}),
          };
        }
      });
      return out;
    },
    {},
  );
}

/**
 * 바다 일정 장소의 하루 최대 파고 (Open-Meteo Marine, 비상업 무료·키 없음, docs/34 §4.3 G2).
 * 보내는 것은 그 장소 좌표(소수 둘째 자리)뿐. 내륙이면 값이 비어 빈 객체. 실패해도 빈 값
 */
export function getMarine(
  lat: number,
  lng: number,
  timezone: string,
): Promise<Record<LocalDate, number>> {
  return cached(
    `marine1:${lat.toFixed(2)},${lng.toFixed(2)}`,
    WEATHER_TTL,
    async () => {
      const url =
        `https://marine-api.open-meteo.com/v1/marine?latitude=${lat.toFixed(2)}&longitude=${lng.toFixed(2)}` +
        `&daily=wave_height_max&forecast_days=16&timezone=${encodeURIComponent(timezone)}`;
      const res = await fetchCounted('open_meteo', url);
      if (!res.ok) throw new Error(`marine ${res.status}`);
      const body: unknown = await res.json();
      return dailyWaves(body);
    },
    {},
  );
}

/** Marine 응답 → 날짜별 최대 파고 (m, 소수 첫째 자리). 빈 값(내륙·예보 밖)은 뺀다 */
export function dailyWaves(body: unknown): Record<LocalDate, number> {
  const daily = isObj(body) && isObj(body.daily) ? body.daily : {};
  const waves = arr(daily.wave_height_max);
  const out: Record<LocalDate, number> = {};
  arr(daily.time).forEach((date, i) => {
    const w = num(waves[i]);
    if (typeof date === 'string' && DATE_RE.test(date) && w !== null)
      out[date] = Math.round(w * 10) / 10;
  });
  return out;
}

/** 1년 전 같은 날 (2월 29일 → 2월 28일) */
export function lastYearDate(date: LocalDate): LocalDate {
  const y = Number(date.slice(0, 4)) - 1;
  const md = date.slice(5) === '02-29' ? '02-28' : date.slice(5);
  return `${y}-${md}`;
}

/**
 * 예보(16일)보다 먼 날: 작년 같은 날의 실제 날씨 (Open-Meteo 과거 기록, 비상업 무료·키 없음).
 * 결과 키는 올해 날짜. 지난 기록은 바뀌지 않으니 30일 저장
 */
export function getLastYearWeather(
  lat: number,
  lng: number,
  timezone: string,
  dates: readonly LocalDate[],
): Promise<Record<LocalDate, DayWeather>> {
  if (dates.length === 0) return Promise.resolve({});
  const sorted = [...dates].sort();
  const from = lastYearDate(sorted[0]!);
  const to = lastYearDate(sorted[sorted.length - 1]!);
  const key = `weather-ly:${lat.toFixed(2)},${lng.toFixed(2)}:${from}:${to}`;
  return cached(
    key,
    HOLIDAY_TTL,
    async () => {
      const url =
        `https://archive-api.open-meteo.com/v1/archive?latitude=${lat.toFixed(2)}&longitude=${lng.toFixed(2)}` +
        `&start_date=${from}&end_date=${to}` +
        `&daily=weather_code,temperature_2m_max,temperature_2m_min` +
        `&timezone=${encodeURIComponent(timezone)}`;
      const res = await fetchCounted('open_meteo', url);
      if (!res.ok) throw new Error(`weather archive ${res.status}`);
      const byPast = parseDaily(await res.json());
      const out: Record<LocalDate, DayWeather> = {};
      for (const d of dates) {
        const w = byPast.get(lastYearDate(d));
        if (w) out[d] = w;
      }
      return out;
    },
    {},
  );
}

/** 과거 날씨 응답(daily) → 날짜별 날씨 */
function parseDaily(body: unknown): Map<string, DayWeather> {
  const daily = isObj(body) && isObj(body.daily) ? body.daily : {};
  const codes = arr(daily.weather_code);
  const maxs = arr(daily.temperature_2m_max);
  const mins = arr(daily.temperature_2m_min);
  const out = new Map<string, DayWeather>();
  arr(daily.time).forEach((d, i) => {
    const code = num(codes[i]);
    const max = num(maxs[i]);
    const min = num(mins[i]);
    if (typeof d === 'string' && code !== null && max !== null && min !== null)
      out.set(d, { code, min, max });
  });
  return out;
}

/**
 * 지난 날의 실제 날씨 (사용자 요청 2026-11-23: 지난 일정에도 그해 그날 실제 날씨, 바뀌지 않으니 저장해서 기록).
 * 예보 API의 지난 7일보다 오래된 날 — Open-Meteo 과거 기록(비상업 무료·키 없음, 여행지 좌표와 날짜만 보냄).
 * 요청한 날이 모두 오면 기간 없이 기기에 저장해 다시 묻지 않는다. 과거 기록은 며칠 늦게 채워지므로 빠진 날이 있으면 저장하지 않는다
 */
export async function getPastWeather(
  lat: number,
  lng: number,
  timezone: string,
  dates: readonly LocalDate[],
): Promise<Record<LocalDate, DayWeather>> {
  if (dates.length === 0) return {};
  const sorted = [...dates].sort();
  const from = sorted[0]!;
  const to = sorted[sorted.length - 1]!;
  const key = `weather-past:${lat.toFixed(2)},${lng.toFixed(2)}:${from}:${to}`;
  const hit = await settingsRepo.get<Record<LocalDate, DayWeather> | null>(key, null);
  if (hit) return hit;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return {};
  try {
    const url =
      `https://archive-api.open-meteo.com/v1/archive?latitude=${lat.toFixed(2)}&longitude=${lng.toFixed(2)}` +
      `&start_date=${from}&end_date=${to}` +
      `&daily=weather_code,temperature_2m_max,temperature_2m_min` +
      `&timezone=${encodeURIComponent(timezone)}`;
    const res = await fetchCounted('open_meteo', url);
    if (!res.ok) return {};
    const byDay = parseDaily(await res.json());
    const out: Record<LocalDate, DayWeather> = {};
    for (const d of dates) {
      const w = byDay.get(d);
      if (w) out[d] = w;
    }
    if (dates.every((d) => out[d])) await settingsRepo.set(key, out);
    return out;
  } catch {
    return {};
  }
}

/**
 * 재외공관 연락처 (docs/34 §4.4 K6, 실험실 embassyContacts): 서버가 외교부에서 받은 나라별 공관 목록.
 * + 현지 연락처 글 (경찰·구급·병원, 서버가 HTML을 글자로만 바꾼 것).
 * 공공 정보라 기기에 30일 저장해 오프라인에서도 보여 준다. 보내는 것은 나라 코드뿐. 못 받으면 null
 */
export async function getMissions(countryCode: string): Promise<MissionsInfo | null> {
  const v = await cached<MissionsInfo | KoreanMission[] | null>(
    `missions:${countryCode}`,
    30 * DAY,
    async () => {
      const r = await api<Partial<MissionsInfo>>(
        `/api/info/missions?country=${encodeURIComponent(countryCode)}`,
      );
      if (!r.ok || !Array.isArray(r.data.missions)) throw new Error('missions unavailable');
      return {
        missions: r.data.missions,
        contacts: typeof r.data.contacts === 'string' ? r.data.contacts : '',
      };
    },
    null,
  );
  // 현지 연락처를 붙이기 전(2026-12-12 첫 판)에 저장한 목록
  return Array.isArray(v) ? { missions: v, contacts: '' } : v;
}
