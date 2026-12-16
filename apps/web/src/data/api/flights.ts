import type { AirportSide, FlightInfo } from '@trippocket/shared';
import type { AirportNow } from '@trippocket/shared';
import { api } from './client';

/** 편명으로 항공편 불러오기 (서버 routes/flights.ts — AviationStack 무료, 최근 운항 기준) */
export type { AirportSide, FlightInfo, FlightPoint } from '@trippocket/shared';
/** info = 받은 정보(null = 그 편을 못 찾음), from = 이 날짜부터 확인 가능 */
export type AirportResult = { info?: AirportSide | null; from?: string } | null;
export interface AirportReport {
  checkedAt: string;
  dep: AirportResult;
  arr: AirportResult;
}

export const flightsApi = {
  lookup: (flightNo: string) =>
    api<FlightInfo>(`/api/flights/${encodeURIComponent(flightNo.replace(/\s+/g, ''))}`),
  airport: (
    flightNo: string,
    q: { date: string; from?: string; to?: string; arrDate?: string },
  ) => {
    const p = new URLSearchParams({ date: q.date });
    if (q.from) p.set('from', q.from);
    if (q.to) p.set('to', q.to);
    if (q.arrDate) p.set('arrDate', q.arrDate);
    return api<AirportReport>(
      `/api/flights/${encodeURIComponent(flightNo.replace(/\s+/g, ''))}/airport?${p}`,
    );
  },
  /** 출발 날 공항 지금 정보 (실험실 airportNow, docs/33 §2.1) — 공항 코드와 편명만 보낸다 */
  now: (airport: string, flightNo?: string) => {
    const p = new URLSearchParams({ airport });
    if (flightNo) p.set('flight', flightNo.replace(/\s+/g, ''));
    return api<AirportNow>(`/api/flights/airport-now?${p}`);
  },
};
