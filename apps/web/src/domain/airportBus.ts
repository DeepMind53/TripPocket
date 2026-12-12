import type { Booking } from '@trippocket/shared';

/** 공항 버스 노선 (서버 /api/info/airport-bus, 실험실 "공항 버스") — 순수 함수 */
export interface BusRoute {
  no: string;
  kind: string;
  fare?: string;
  times: { label?: string; first: string; last: string }[];
  stop?: string;
  route?: string;
}

/** 노선 정보가 있는 국내 공항 (인천 + 한국공항공사 14곳) */
export const BUS_AIRPORTS: readonly string[] = [
  'ICN',
  'GMP',
  'PUS',
  'CJU',
  'TAE',
  'KWJ',
  'CJJ',
  'MWX',
  'USN',
  'RSU',
  'YNY',
  'KPO',
  'HIN',
  'WJU',
  'KUV',
];

/** 항공 예약의 출발·도착 공항 중 노선 정보가 있는 곳 (순서대로, 겹치면 하나) */
export function busAirportsOf(b: Pick<Booking, 'kind' | 'start' | 'end'>): string[] {
  if (b.kind !== 'flight') return [];
  const codes = [b.start.place, b.end?.place].map((p) => (p ?? '').trim().toUpperCase());
  return [...new Set(codes.filter((c) => BUS_AIRPORTS.includes(c)))];
}

const squash = (s: string) => s.toLowerCase().replace(/[\s·.,()-]/g, '');

/** 글자로 찾기: 띄어 쓴 말마다 번호·종류·타는 곳·지나는 곳 어딘가에 있어야 */
export function filterBusRoutes(routes: readonly BusRoute[], q: string): BusRoute[] {
  const words = q.split(/\s+/).map(squash).filter(Boolean);
  if (words.length === 0) return [...routes];
  return routes.filter((r) => {
    const hay = squash(`${r.no} ${r.kind} ${r.stop ?? ''} ${r.route ?? ''}`);
    return words.every((w) => hay.includes(w));
  });
}

/** 요금 숫자 → "17,000" (숫자가 아니면 원문) */
export function fareText(fare: string): string {
  const n = Number(fare.replace(/,/g, ''));
  return Number.isFinite(n) && n > 0 ? n.toLocaleString('ko-KR') : fare;
}
