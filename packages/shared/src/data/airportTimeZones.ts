import { findAirport } from './airports';

/**
 * 공항 → IANA 시간대 (2026-12-28 점검). 예약에는 시간대가 없어서 서울 시각으로 계산하던 것을 고친다.
 * 저장하지 않고 계산할 때 구하므로 이미 적은 예약도 바로 맞는다. 외부 호출 없음
 */
const BY_COUNTRY: Readonly<Record<string, string>> = {
  KR: 'Asia/Seoul',
  JP: 'Asia/Tokyo',
  CN: 'Asia/Shanghai',
  TW: 'Asia/Taipei',
  HK: 'Asia/Hong_Kong',
  MO: 'Asia/Macau',
  MN: 'Asia/Ulaanbaatar',
  VN: 'Asia/Ho_Chi_Minh',
  TH: 'Asia/Bangkok',
  KH: 'Asia/Phnom_Penh',
  LA: 'Asia/Vientiane',
  MM: 'Asia/Yangon',
  SG: 'Asia/Singapore',
  MY: 'Asia/Kuala_Lumpur',
  BN: 'Asia/Brunei',
  PH: 'Asia/Manila',
  ID: 'Asia/Jakarta',
  IN: 'Asia/Kolkata',
  NP: 'Asia/Kathmandu',
  LK: 'Asia/Colombo',
  MV: 'Indian/Maldives',
  KZ: 'Asia/Almaty',
  UZ: 'Asia/Tashkent',
  RU: 'Asia/Vladivostok',
  AE: 'Asia/Dubai',
  QA: 'Asia/Qatar',
  IL: 'Asia/Jerusalem',
  TR: 'Europe/Istanbul',
  EG: 'Africa/Cairo',
  GU: 'Pacific/Guam',
  MP: 'Pacific/Saipan',
  PW: 'Pacific/Palau',
  FJ: 'Pacific/Fiji',
  NZ: 'Pacific/Auckland',
  GB: 'Europe/London',
  IE: 'Europe/Dublin',
  PT: 'Europe/Lisbon',
  IS: 'Atlantic/Reykjavik',
  FR: 'Europe/Paris',
  DE: 'Europe/Berlin',
  NL: 'Europe/Amsterdam',
  BE: 'Europe/Brussels',
  CH: 'Europe/Zurich',
  AT: 'Europe/Vienna',
  IT: 'Europe/Rome',
  ES: 'Europe/Madrid',
  CZ: 'Europe/Prague',
  HU: 'Europe/Budapest',
  PL: 'Europe/Warsaw',
  HR: 'Europe/Zagreb',
  DK: 'Europe/Copenhagen',
  SE: 'Europe/Stockholm',
  NO: 'Europe/Oslo',
  FI: 'Europe/Helsinki',
  GR: 'Europe/Athens',
};

/** 한 나라에 시간대가 여럿인 곳은 공항마다 */
const BY_AIRPORT: Readonly<Record<string, string>> = {
  DPS: 'Asia/Makassar',
  HNL: 'Pacific/Honolulu',
  ANC: 'America/Anchorage',
  LAX: 'America/Los_Angeles',
  SFO: 'America/Los_Angeles',
  SEA: 'America/Los_Angeles',
  LAS: 'America/Los_Angeles',
  DEN: 'America/Denver',
  ORD: 'America/Chicago',
  DFW: 'America/Chicago',
  IAH: 'America/Chicago',
  JFK: 'America/New_York',
  EWR: 'America/New_York',
  LGA: 'America/New_York',
  ATL: 'America/New_York',
  IAD: 'America/New_York',
  BOS: 'America/New_York',
  MIA: 'America/New_York',
  MCO: 'America/New_York',
  YVR: 'America/Vancouver',
  YYC: 'America/Edmonton',
  YYZ: 'America/Toronto',
  YUL: 'America/Toronto',
  MEX: 'America/Mexico_City',
  CUN: 'America/Cancun',
  SYD: 'Australia/Sydney',
  MEL: 'Australia/Melbourne',
  BNE: 'Australia/Brisbane',
  OOL: 'Australia/Brisbane',
  CNS: 'Australia/Brisbane',
  PER: 'Australia/Perth',
};

/** 예약에 적은 공항("CDG", "ICN T2") → 시간대. 목록에 없으면 undefined */
export function airportTimeZone(place: string | undefined): string | undefined {
  const code = /^\s*([a-z]{3})(?![a-z])/i.exec(place ?? '')?.[1]?.toUpperCase();
  const a = code ? findAirport(code) : undefined;
  return a && (BY_AIRPORT[a.iata] ?? BY_COUNTRY[a.countryCode]);
}

/** 항공편 출발·도착 지점의 시간대: 적어 둔 값 → 공항 → fallback */
export function flightPointTimeZone(
  p: { place?: string | undefined; timezone?: string | undefined },
  fallback: string,
): string {
  return p.timezone ?? airportTimeZone(p.place) ?? fallback;
}
