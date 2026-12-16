/**
 * 서버가 만들고 웹이 받는 응답 모양 — 한 곳에 둔다 (2026-12-16 점검 M6, 전에는 웹·서버가 따로 정의)
 */

/** 공항 코드·터미널·시각(현지 HH:mm) — 모르는 항목은 비움 */
export interface FlightPoint {
  iata?: string | undefined;
  terminal?: string | undefined;
  time?: string | undefined;
}

/** 편명으로 불러온 항공편 (서버 services/flights.ts — AviationStack) */
export interface FlightInfo {
  flightNo: string;
  airline?: string;
  from: FlightPoint;
  to: FlightPoint;
}

/** 국내 공항 한쪽 정보 (서버 services/airportInfo.ts — 인천은 체크인 카운터까지, 김포 등은 게이트까지) */
export interface AirportSide {
  airport: string;
  /** "T1" · "T1 탑승동" · "T2" · 국내선/국제선 */
  terminal?: string;
  /** 체크인 카운터 ("B29-B32", "A B C D") */
  counter?: string;
  gate?: string;
  /** 도착: 수하물 수취대·출구 */
  carousel?: string;
  exit?: string;
  /** 예정·변경 시각 HH:mm */
  scheduled?: string;
  estimated?: string;
  /** 출발·지연·결항 등 */
  status?: string;
}

/** 공항 주차장 한 곳 (서버 services/airportParking.ts) */
export interface ParkingLot {
  name: string;
  /** 전체 면수 */
  total: number;
  /** 지금 주차된 차 */
  used: number;
}

/** 근처 추천 한 곳 (서버 services/labMore.ts — 관광공사 관광지·음식점·문화시설 / 위키백과 문서) */
export interface NearPick {
  title: string;
  kind: 'spot' | 'food' | 'culture' | 'wiki';
  meters: number;
  lat: number;
  lng: number;
  address?: string;
  url?: string;
}
