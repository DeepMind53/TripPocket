import type { Trip } from '@trippocket/shared';
import type { DayAir } from './air';
import type { DayWeather } from './weather';

/**
 * 날씨 배경 (실험실 weatherBackdrop, 2026-12-13 사용자 요청): 앱 전체 맨 뒤에 여행지 날씨를 은은하게.
 * 여행 안이면 그 여행, 아니면 가장 가까운 여행(여행 중 → 곧 떠날 여행) — 순수 함수
 */

/** 예보가 있는 날 (Open-Meteo 16일, 오늘 포함) */
const FORECAST_DAYS = 15;

const dayDiff = (from: string, to: string) =>
  Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);

/** 가장 가까운 여행: 지금 여행 중인 것, 없으면 가장 먼저 떠날 것 (날짜 미정·지난 여행·삭제한 여행 제외) */
export function nearestTrip<
  T extends Pick<Trip, 'startDate' | 'endDate' | 'undated' | 'deletedAt'>,
>(trips: readonly T[], today: string): T | undefined {
  const live = trips.filter((t) => !t.undated && !t.deletedAt && t.endDate >= today);
  return (
    live.find((t) => t.startDate <= today) ??
    [...live].sort((a, b) => a.startDate.localeCompare(b.startDate))[0]
  );
}

/** 보여 줄 날짜: 여행 중이면 오늘, 떠나기 전이면 첫날 — 예보 밖(16일 넘게 남음)·지난 여행은 null */
export function backdropDate(
  trip: Pick<Trip, 'startDate' | 'endDate' | 'undated'>,
  today: string,
): string | null {
  if (trip.undated || trip.endDate < today) return null;
  if (trip.startDate <= today) return today;
  return dayDiff(today, trip.startDate) <= FORECAST_DAYS ? trip.startDate : null;
}

export type Sky =
  'clear' | 'partly' | 'cloud' | 'fog' | 'drizzle' | 'rain' | 'sleet' | 'snow' | 'storm';

export type Season = 'spring' | 'summer' | 'autumn' | 'winter';

export interface BackdropLook {
  sky: Sky;
  /** 자외선 매우 높음 (8 이상) */
  uv: boolean;
  /** 미세먼지 나쁨 이상 (PM2.5 36 이상) */
  dust: boolean;
  /** 바람이 셈 (하루 최대 풍속 30km/h 이상) — 봄 꽃잎·여름 잎·가을 낙엽·겨울 바람 줄 */
  wind: boolean;
  season: Season;
  /** 비 세기 — light(이슬비·잠깐 오는 비)는 물이 차오르지 않고 바닥에 튀기만, heavy(폭우·뇌우)는 더 빨리 차고 빗방울도 많다 */
  rain: RainKind;
}

export type RainKind = 'none' | 'light' | 'normal' | 'heavy';

/** WMO 코드 → 비 세기 (61·80 약한 비·소나기, 63·81 보통, 65·82 강한 비, 95~ 뇌우) */
export function rainOf(code: number): RainKind {
  if (code >= 95 || code === 65 || code === 82) return 'heavy';
  if (code === 63 || code === 81) return 'normal';
  if ((code >= 51 && code <= 57) || code === 61 || code === 66 || code === 67 || code === 80)
    return 'light';
  return 'none';
}

/** 바람이 세다고 보는 하루 최대 풍속 (km/h, 보퍼트 5 "흔들바람"쯤) */
export const WINDY_KMH = 30;

/** 그날의 계절 — 남반구(위도 < 0)는 반대 */
export function seasonOf(date: string, lat: number): Season {
  const m = Number(date.slice(5, 7));
  const north: Season =
    m >= 3 && m <= 5
      ? 'spring'
      : m >= 6 && m <= 8
        ? 'summer'
        : m >= 9 && m <= 11
          ? 'autumn'
          : 'winter';
  if (lat >= 0) return north;
  return ({ spring: 'autumn', summer: 'winter', autumn: 'spring', winter: 'summer' } as const)[
    north
  ];
}

/** WMO 날씨 코드 → 하늘 */
export function skyOf(code: number): Sky {
  if (code >= 95) return 'storm';
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return 'snow';
  if (code === 56 || code === 57 || code === 66 || code === 67) return 'sleet';
  if (code >= 51 && code <= 55) return 'drizzle';
  if ((code >= 61 && code <= 65) || (code >= 80 && code <= 82)) return 'rain';
  if (code === 45 || code === 48) return 'fog';
  if (code === 3) return 'cloud';
  if (code === 1 || code === 2) return 'partly';
  return 'clear';
}

/** 그날 날씨·대기 → 배경. 날씨를 모르면 null (아무것도 안 그림) */
export function backdropLook(
  day: DayWeather | undefined,
  air: DayAir | undefined,
  date = '2026-01-01',
  lat = 37,
): BackdropLook | null {
  if (!day) return null;
  const uv = Math.max(day.uvMax ?? 0, air?.uv ?? 0);
  return {
    sky: skyOf(day.code),
    uv: uv >= 8,
    dust: (air?.pm25 ?? 0) > 35,
    wind: (day.windMax ?? 0) >= WINDY_KMH,
    season: seasonOf(date, lat),
    rain: rainOf(day.code),
  };
}

/**
 * 눈사람 (사용자 요청 "오래 보고 있으면 눈사람도"): 눈을 본 시간(초)에 따라 조금씩 만들어진다.
 * 0 없음 · 1 아래 몸 · 2 위 몸 · 3 머리 · 4 눈·코 · 5 팔·목도리
 */
export const SNOWMAN_STEPS = [40, 60, 80, 95, 110] as const;
export function snowmanStage(seconds: number): number {
  return SNOWMAN_STEPS.filter((s) => seconds >= s).length;
}

/** 차오르는 물 (px/초): 보통 비 1, 폭우 2.6 — 이슬비·약한 비는 0 */
export function waterRise(rain: RainKind): number {
  return rain === 'heavy' ? 2.6 : rain === 'normal' ? 1 : 0;
}

/** 물 높이(px)에 따라 나오는 것: 40 공기 방울 · 70 물고기 · 130 물고기 떼 · 200 상어 */
export function seaLife(level: number): { bubbles: boolean; fish: number; shark: boolean } {
  return {
    bubbles: level >= 40,
    fish: level >= 130 ? 5 : level >= 70 ? 2 : 0,
    shark: level >= 200,
  };
}

/** 눈사람 크기: 다 만들어진 뒤 5분 동안 0.55배 → 1.15배로 자란다 */
export function snowmanScale(seconds: number): number {
  const done = SNOWMAN_STEPS[SNOWMAN_STEPS.length - 1]!;
  return 0.55 + 0.6 * Math.min(1, Math.max(0, (seconds - done) / 300));
}

/** 쌓인 눈 높이 (칸마다, px): 떨어진 눈 한 송이가 그 칸과 옆 칸을 조금씩 올린다 — 최대 높이까지 */
export function addSnow(pile: Float32Array, x: number, width: number, amount: number, max: number) {
  const n = pile.length;
  const i = Math.max(0, Math.min(n - 1, Math.floor((x / width) * n)));
  for (const [k, w] of [
    [i - 1, 0.5],
    [i, 1],
    [i + 1, 0.5],
  ] as const) {
    if (k < 0 || k >= n) continue;
    pile[k] = Math.min(max, (pile[k] ?? 0) + amount * w);
  }
}
