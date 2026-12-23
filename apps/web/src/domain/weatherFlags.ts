import type { DestinationAlert, LocalDate } from '@trippocket/shared';
import type { DayAir } from './air';
import type { DayWeather } from './weather';

/**
 * 날씨 특이사항 (2026-12-23 사용자 요청): 날씨 글자 옆에 미세먼지·자외선·강풍·폭염·태풍을 작게.
 * 일별은 하루 값(미세먼지 평균·자외선 최고·최대 풍속·최고 기온), 시간대별은 그 시각 값. 순수 함수.
 * 기준: 미세먼지(PM2.5) 나쁨 36~·매우 나쁨 76~ (환경부), 자외선 8~ 매우 높음·11~ 위험 (WHO),
 * 강풍 14m/s(약 50km/h)~ (기상청 육상 강풍주의보), 폭염 33°~ (기상청 폭염주의보)
 */
export type WeatherFlagKey =
  'typhoon' | 'wind' | 'heat' | 'pm25VeryBad' | 'pm25Bad' | 'uvExtreme' | 'uvVeryHigh';

export interface WeatherFlag {
  key: WeatherFlagKey;
  /** danger = 빨강(위험), warn = 주황(조심) */
  tone: 'danger' | 'warn';
  /** 강풍 m/s·폭염 ° (문구에 넣는 값) */
  v?: number;
}

export const WIND_KMH = 50;
export const HEAT_C = 33;

function build(o: {
  typhoon: boolean;
  windKmh: number | undefined;
  temp: number | undefined;
  pm25: number | undefined;
  uv: number | undefined;
}): WeatherFlag[] {
  const out: WeatherFlag[] = [];
  if (o.typhoon) out.push({ key: 'typhoon', tone: 'danger' });
  if (o.windKmh !== undefined && o.windKmh >= WIND_KMH)
    out.push({ key: 'wind', tone: 'danger', v: Math.round(o.windKmh / 3.6) });
  if (o.temp !== undefined && o.temp >= HEAT_C)
    out.push({ key: 'heat', tone: 'danger', v: Math.round(o.temp) });
  if (o.pm25 !== undefined && o.pm25 > 35)
    out.push({ key: o.pm25 > 75 ? 'pm25VeryBad' : 'pm25Bad', tone: 'warn' });
  if (o.uv !== undefined && o.uv >= 8)
    out.push({ key: o.uv >= 11 ? 'uvExtreme' : 'uvVeryHigh', tone: 'warn' });
  return out;
}

type Day = Pick<DayWeather, 'max' | 'windMax' | 'uvMax' | 'hours'> & { air?: DayAir | undefined };

/** 그날 특이사항 (일별 줄) */
export function dayFlags(w: Day, typhoon = false): WeatherFlag[] {
  return build({
    typhoon,
    windKmh: w.windMax,
    temp: w.max,
    pm25: w.air?.pm25,
    uv: w.air?.uv ?? w.uvMax,
  });
}

/** 그 시각 특이사항 (시간대별 줄) */
export function hourFlags(w: Day, h: number, typhoon = false): WeatherFlag[] {
  return build({
    typhoon,
    windKmh: w.hours?.wind?.[h],
    temp: w.hours?.temp[h],
    pm25: w.air?.pm25Hours?.[h],
    uv: w.air?.uvHours?.[h],
  });
}

/** ISO 시각 → 그 시간대의 날짜 */
function dateIn(iso: string, tz: string): LocalDate | null {
  const t = Date.parse(iso);
  if (!Number.isFinite(t)) return null;
  try {
    return new Intl.DateTimeFormat('en-CA', { timeZone: tz }).format(t) as LocalDate;
  } catch {
    return iso.slice(0, 10) as LocalDate;
  }
}

const TYPHOON_NAME = /태풍|台風|颱風|台风|typhoon|hurricane|cyclone/i;

/**
 * 태풍 영향이 있는 날: GDACS 열대저기압(주황·빨강)이나 이름에 태풍이 들어간 나라 기상청 특보.
 * 시작~끝 시각이 걸친 날. 끝을 모르면 시작(모르면 오늘)부터 사흘
 */
export function typhoonDates(
  alerts: readonly DestinationAlert[],
  tz: string,
  today: LocalDate,
  dates: readonly LocalDate[],
): Set<LocalDate> {
  const out = new Set<LocalDate>();
  for (const a of alerts) {
    const storm =
      (a.kind === 'cyclone' && a.level !== 'info') ||
      (a.kind === 'weather' && (a.names ?? []).some((n) => TYPHOON_NAME.test(n)));
    if (!storm) continue;
    const from = (a.from && dateIn(a.from, tz)) || today;
    let until = a.until ? dateIn(a.until, tz) : null;
    if (!until) {
      const t = new Date(`${from}T00:00:00Z`);
      t.setUTCDate(t.getUTCDate() + 2);
      until = t.toISOString().slice(0, 10) as LocalDate;
    }
    for (const d of dates) if (d >= from && d <= until) out.add(d);
  }
  return out;
}
