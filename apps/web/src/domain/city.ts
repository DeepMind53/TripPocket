/** 여행 도시·도시 행사 모양 (data/cities.ts·cityEvents.data.ts의 자료, domain이 data를 import 하지 않게 여기 둠 — 2026-12-16 점검 M3) */

export interface City {
  id: string;
  name: string;
  /** ISO 3166-1 alpha-2 */
  cc: string;
  lat: number;
  lng: number;
  /** 도시 특색 이모지 (앞쪽이 대표) */
  emojis: readonly string[];
  /** 여행지 이름으로 맞출 때 쓰는 다른 이름 */
  aliases?: readonly string[];
}

export interface CityEvent {
  id: string;
  /** EventCity id */
  cities: readonly string[];
  title: string;
  /** 한 줄 = 한 문장, 줄 끝 마침표 없음 */
  desc: string;
  /** 공식 안내 */
  url: string;
  /** YYYY-MM-DD (현지 날짜, 끝 날 포함) */
  from: string;
  until: string;
}
