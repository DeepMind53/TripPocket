import { baggageFor, flightPointTimeZone, todayIn, type Booking } from '@trippocket/shared';
import { busAirportsOf } from './airportBus';
import { checkinHoursLeft } from './checkinOpen';
import { sunSideOf } from './sunSide';

/**
 * 항공 예약 카드 정보 버튼 (2026-12-15 사용자 요청 "정보가 너무 많아 정신없음"): 볼 수 있는 정보만 버튼으로,
 * 누르면 카드 아래 작은 칸에. 어느 버튼을 보일지는 여기서 정한다 — 값은 누를 때 받는다
 */
export type FlightInfoId = 'airport' | 'delay' | 'checkin' | 'parking' | 'baggage' | 'bus' | 'sun';

/** 공공데이터포털로 정보를 받는 국내 공항 (인천 + 한국공항공사 14곳) */
export const KOREAN_AIRPORTS = new Set(
  'ICN GMP PUS CJU TAE CJJ KWJ RSU USN KPO WJU YNY MWX HIN KUV'.split(' '),
);
/** 주차 정보가 있는 국내 공항 (서버 services/airportParking.ts와 같게) */
export const PARKING_AIRPORTS = KOREAN_AIRPORTS;

const code = (place?: string) => {
  const c = place?.trim().toUpperCase().slice(0, 3);
  return c && /^[A-Z]{3}$/.test(c) ? c : undefined;
};
const flightNo = (b: Booking) => b.details?.flightNo?.replace(/\s+/g, '').toUpperCase();

export interface FlightInfoFlags {
  flightDelay: boolean;
  airportBus: boolean;
  checkinLab: boolean;
  /** 실험실 "해 드는 창가" (2026-12-22) */
  sunSide?: boolean;
}

/** 이 예약에 보일 버튼 (순서대로) */
export function flightInfoIds(b: Booking, on: FlightInfoFlags, now: number): FlightInfoId[] {
  if (b.kind !== 'flight') return [];
  const no = flightNo(b);
  const from = code(b.start.place);
  const to = code(b.end?.place);
  const ids: FlightInfoId[] = [];
  if (no && [from, to].some((c) => c && KOREAN_AIRPORTS.has(c))) ids.push('airport');
  const today = todayIn(
    flightPointTimeZone(b.start, Intl.DateTimeFormat().resolvedOptions().timeZone),
  );
  if (on.flightDelay && no && b.start.date === today) ids.push('delay');
  if (on.checkinLab && checkinHoursLeft(b, now) !== null) ids.push('checkin');
  if (from && PARKING_AIRPORTS.has(from) && b.start.date === todayIn('Asia/Seoul'))
    ids.push('parking');
  if (baggageFor(b.provider, b.details?.flightNo)) ids.push('baggage');
  if (on.airportBus && busAirportsOf(b).length > 0) ids.push('bus');
  if (on.sunSide && sunSideOf(b)) ids.push('sun');
  return ids;
}
