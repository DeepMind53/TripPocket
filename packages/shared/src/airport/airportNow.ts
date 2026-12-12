/**
 * 출발 날 공항 지금 정보 (docs/33 §2.1 K1, 실험실 airportNow) — 서버가 공공데이터포털 값을 정리해 웹에 준다.
 * 받은 값과 출처만 담는다 (우리 판단 문구 없음, docs/33 §0-6)
 */

/** 인천: 출국장 혼잡(T1·T2), 한국공항공사: 소요시간·혼잡도 (김포·김해·제주·대구·청주 국내선) */
export const AIRPORT_NOW_ICN = 'ICN';
export const AIRPORT_NOW_KAC = ['GMP', 'PUS', 'CJU', 'TAE', 'CJJ'] as const;
export const isAirportNowAirport = (code: string): boolean =>
  code === AIRPORT_NOW_ICN || (AIRPORT_NOW_KAC as readonly string[]).includes(code);

/** 출국장 하나 (동·서 두 줄을 받은 그대로 — 출국장 번호 + 방향) */
export interface DepartureGateQueue {
  /** 출국장 번호 "1"~"6" */
  gate: string;
  /** 인천 T1: E(동)·W(서), T2: A~D */
  side: string;
  waitMin: number;
  waitPeople: number;
}
export interface TerminalQueue {
  terminal: 'T1' | 'T2';
  gates: DepartureGateQueue[];
  /** 공항공사 발표 시각 HH:mm */
  at?: string;
}
/** 한국공항공사 구간 소요시간 (분, 받은 초를 분으로 반올림). 1구간 체크인→신분확인, 2구간 신분확인→보안검색, 3구간 보안검색→탑승 */
export interface ProcessTime {
  totalMin: number;
  segmentsMin: [number, number, number];
  at?: string;
}
/** 한국공항공사 혼잡도 단계: 1 원활 · 2 보통 · 3 혼잡 · 4 매우혼잡 (공사 정의 그대로) */
export type CongestionLevel = 1 | 2 | 3 | 4;
export interface Congestion {
  level: CongestionLevel;
  at?: string;
}
/** 인천 편명별 체크인 카운터·탑승구 (수하물 적재대 정보) */
export interface FlightDesk {
  terminal?: string;
  counter?: string;
  gate?: string;
}
export interface AirportNow {
  airport: string;
  terminals?: TerminalQueue[];
  processTime?: ProcessTime;
  congestion?: Congestion;
  desk?: FlightDesk;
}
