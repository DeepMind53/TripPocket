// 스키마(zod) 없이 쓰는 값 — 첫 화면이 이 값만 쓸 때 zod를 함께 싣지 않으려고 entities.ts에서 따로 뺐다 (2026-12-11)

/**
 * Plan B (실험실, 2026-11-03): 대안 플랜 조건 종류
 */
export const PLAN_CONDITION_TYPES = [
  'weather',
  'tempMax',
  'tempMin',
  'fatigue',
  'air',
  'weekday',
  'holiday',
] as const;

export const PLAN_WEATHER = ['rain', 'snow', 'clear', 'cloudy', 'storm'] as const;

/** 날짜 미정 여행의 날짜 칸 (아주 먼 날 — 늘 '다가오는' 여행) */
export const UNDATED_DATE = '2999-12-31';

export const ITEM_KINDS = [
  'place',
  'food',
  'cafe',
  'shopping',
  'transport',
  'lodging',
  'activity',
  'note',
] as const;
export type ItemKind = (typeof ITEM_KINDS)[number];

/** 음식점 예약 앱 (실험실 "음식점 예약 앱", 2026-12-04) */
export const RESERVE_APPS = ['naver', 'catchtable', 'tabling'] as const;
export type ReserveApp = (typeof RESERVE_APPS)[number];

/** 앞 일정에서 이 일정까지 이동 수단 (사용자 요청 2026-12-06 — 일정 사이 [?]를 눌러 고른다) */
export const LEG_MODES = [
  'walk',
  'subway',
  'train',
  'car',
  'flight',
  'bus',
  'taxi',
  'bike',
  'other',
  // 렌터카·셔틀(무료)·오토바이·트램·페리·케이블카 (2026-12-17 사용자 요청). 'car'는 자차
  'rental',
  'shuttle',
  'moto',
  'tram',
  'ferry',
  'cablecar',
  // 이동 없음 (같은 건물 안 등, 2026-12-06 사용자 요청) — 거리에 넣지 않는다
  'none',
] as const;
export type LegMode = (typeof LEG_MODES)[number];

/** 한 사람이 저장할 수 있는 장소 수 (사용자 결정 2026-10-26) — 기기와 서버가 같이 지킨다 */
export const SAVED_PLACES_MAX = 200;
