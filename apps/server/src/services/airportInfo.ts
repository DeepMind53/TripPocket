import { guardApi, trackApi } from './apiUsage';

/**
 * 국내 공항의 편명별 터미널·체크인 카운터·게이트·수하물 수취대 (공공데이터포털, 무료).
 * - 인천: 인천국제공항공사 "항공기 운항 현황 상세 조회" — 조회일 기준 3일 전 ~ 6일 후만
 * - 김포·김해·제주 등 14곳: 한국공항공사 "실시간 항공기 운항정보 검색" — 오늘 운항만, 게이트까지 (체크인 카운터·터미널 없음)
 *   + 한국공항공사 "실시간 항공기 운항정보 조회"(flight-status, 2026-12-14) — 3일 전 ~ 6일 후 시각·상태(depart·arrival),
 *     어제~내일은 게이트·수하물 수취대(detail: 거르기 없이 예정 시각 순 100개씩이라 시각으로 쪽을 찾아 간다)
 * 값은 바뀔 수 있어 저장하지 않고, 앱이 확인 시각과 함께 보여 준다 (사용자 요청 2026-11-02)
 */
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

export const KAC_AIRPORTS = new Set([
  'GMP',
  'PUS',
  'CJU',
  'TAE',
  'CJJ',
  'KWJ',
  'RSU',
  'USN',
  'KPO',
  'WJU',
  'YNY',
  'MWX',
  'HIN',
  'KUV',
]);
/** 인천·한국공항공사 조회 범위 (조회일 기준) */
export const ICN_DAYS_BEFORE = 3;
export const ICN_DAYS_AFTER = 6;

const ICN_TERMINAL: Record<string, string> = { P01: 'T1', P02: 'T1 탑승동', P03: 'T2' };
const hm = (v: unknown) => {
  const s = String(v ?? '');
  return /^\d{12}$/.test(s)
    ? `${s.slice(8, 10)}:${s.slice(10, 12)}`
    : /^\d{4}$/.test(s)
      ? `${s.slice(0, 2)}:${s.slice(2)}`
      : undefined;
};
const text = (v: unknown) => {
  const s = String(v ?? '').trim();
  return s && s !== 'null' ? s : undefined;
};
/** 빈 칸은 빼고 (exactOptionalPropertyTypes) */
const clean = (o: { [K in keyof AirportSide]: AirportSide[K] | undefined }): AirportSide =>
  Object.fromEntries(
    Object.entries(o).filter(([, v]) => v !== undefined),
  ) as unknown as AirportSide;

/** 인천: 그날(YYYY-MM-DD) 그 편명. io = dep(인천 출발) / arr(인천 도착) */
export async function icnSide(
  key: string,
  flightNo: string,
  date: string,
  io: 'dep' | 'arr',
): Promise<AirportSide | null> {
  guardApi('icn_flights');
  trackApi('icn_flights');
  const op = io === 'dep' ? 'getFltDeparturesDeOdp' : 'getFltArrivalsDeOdp';
  const url = new URL(`https://apis.data.go.kr/B551177/statusOfAllFltDeOdp/${op}`);
  url.searchParams.set('serviceKey', key);
  url.searchParams.set('pageNo', '1');
  url.searchParams.set('numOfRows', '20');
  url.searchParams.set('type', 'json');
  url.searchParams.set('searchdtCode', 'S');
  url.searchParams.set('searchDate', date.replace(/-/g, ''));
  url.searchParams.set('flightId', flightNo);
  const res = await fetch(url, { signal: AbortSignal.timeout(10_000) });
  if (!res.ok) throw new Error(`icn ${res.status}`);
  const body = (await res.json()) as {
    response?: {
      body?: { items?: Record<string, unknown>[] | { item?: Record<string, unknown>[] } };
    };
  };
  const raw = body.response?.body?.items;
  const items = Array.isArray(raw) ? raw : (raw?.item ?? []);
  const day = date.replace(/-/g, '');
  const it = items.find((x) => String(x.scheduleDatetime ?? '').startsWith(day)) ?? items[0];
  if (!it) return null;
  return clean({
    airport: 'ICN',
    terminal: ICN_TERMINAL[String(it.terminalId)] ?? text(it.terminalId),
    counter: text(it.chkinRange),
    gate: text(it.gateNumber),
    carousel: text(it.carousel),
    exit: text(it.exitNumber),
    scheduled: hm(it.scheduleDatetime),
    estimated: hm(it.estimatedDatetime),
    status: text(it.remark),
  });
}

/** 한국공항공사 공항(김포 등): 오늘 운항 중 그 편명. io = dep(그 공항 출발) / arr(그 공항 도착) */
export async function kacSide(
  key: string,
  flightNo: string,
  airport: string,
  io: 'dep' | 'arr',
): Promise<AirportSide | null> {
  guardApi('kac_flights');
  trackApi('kac_flights');
  const url = new URL('https://apis.data.go.kr/B551178/flight-search/info');
  url.searchParams.set('serviceKey', key);
  url.searchParams.set('schFln', flightNo);
  url.searchParams.set('schAirCode', airport);
  url.searchParams.set('schIOType', io === 'dep' ? 'O' : 'I');
  url.searchParams.set('type', 'json');
  const res = await fetch(url, { signal: AbortSignal.timeout(10_000) });
  if (!res.ok) throw new Error(`kac ${res.status}`);
  const body = (await res.json()) as {
    response?: {
      body?: { items?: { item?: Record<string, unknown>[] | Record<string, unknown> } };
    };
  };
  const raw = body.response?.body?.items?.item;
  const it = Array.isArray(raw) ? raw[0] : raw;
  if (!it) return null;
  return clean({
    airport,
    terminal: text(it.line) ? `${text(it.line)}선` : undefined,
    gate: text(it.gate),
    scheduled: hm(it.std),
    estimated: hm(it.etd),
    status: text(it.rmkKor),
  });
}

interface KacRows {
  response?: {
    body?: {
      totalCount?: number;
      items?: { item?: Record<string, unknown>[] | Record<string, unknown> };
    };
  };
}
const rowsOf = (b: KacRows) => {
  const raw = b.response?.body?.items?.item;
  return Array.isArray(raw) ? raw : raw ? [raw] : [];
};
async function kacStatus(
  key: string,
  op: string,
  params: Record<string, string>,
): Promise<KacRows> {
  guardApi('kac_flight_status');
  trackApi('kac_flight_status');
  const url = new URL(`https://apis.data.go.kr/B551178/flight-status/${op}`);
  url.searchParams.set('serviceKey', key);
  url.searchParams.set('type', 'json');
  url.searchParams.set('pageNo', '1');
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
  const res = await fetch(url, { signal: AbortSignal.timeout(10_000) });
  if (!res.ok) throw new Error(`kac status ${res.status}`);
  return (await res.json()) as KacRows;
}

/** 한국공항공사 공항: 그날(3일 전~6일 후) 그 편명의 예정·변경 시각·상태. 게이트는 없다 */
export async function kacScheduleSide(
  key: string,
  flightNo: string,
  airport: string,
  date: string,
  io: 'dep' | 'arr',
): Promise<AirportSide | null> {
  const body = await kacStatus(key, io === 'dep' ? 'depart' : 'arrival', {
    numOfRows: '10',
    searchday: date.replace(/-/g, ''),
    flight_id: flightNo,
    airport_code: airport,
  });
  const it = rowsOf(body).find(
    (x) =>
      text(x.flightid)?.toUpperCase() === flightNo &&
      (io === 'dep' ? x.depAirportCode : x.arrAirportCode) === airport,
  );
  if (!it) return null;
  const line = text(it.line);
  return clean({
    airport,
    terminal: line ? `${line}선` : undefined,
    scheduled: hm(it.scheduledatetime),
    estimated: hm(it.estimateddatetime),
    status: text(it.rmkKor),
  });
}

/** detail 한 쪽(100개)은 예정 시각(STD) 순 — 어제·오늘·내일이 섞여 있다 */
const DETAIL_ROWS = 100;
/**
 * 어제~내일 그 편의 게이트·수하물 수취대. std = 예정 시각 "HH:mm" (그 공항 기준).
 * 예정 시각으로 쪽을 반씩 좁혀 찾는다 (51쪽 안팎 → 7번 안팎)
 */
export async function kacGateCarousel(
  key: string,
  flightNo: string,
  airport: string,
  date: string,
  io: 'dep' | 'arr',
  std: string,
): Promise<{ gate?: string; carousel?: string } | null> {
  const want = std.replace(':', '');
  const day = date.replace(/-/g, '');
  const page = async (n: number) =>
    kacStatus(key, 'detail', { numOfRows: String(DETAIL_ROWS), pageNo: String(n) });
  const match = (rows: Record<string, unknown>[]) => {
    const it = rows.find(
      (x) =>
        text(x.AIR_FLN)?.toUpperCase() === flightNo &&
        x.AIRPORT === airport &&
        x.IO === (io === 'dep' ? 'O' : 'I') &&
        String(x.FLIGHT_DATE) === day,
    );
    if (!it) return undefined;
    const gate = text(it.GATE);
    const carousel = text(it.BAGGAGE_CLAIM);
    return { ...(gate ? { gate } : {}), ...(carousel ? { carousel } : {}) };
  };
  const first = await page(1);
  const pages = Math.max(1, Math.ceil((first.response?.body?.totalCount ?? 0) / DETAIL_ROWS));
  const seen = new Map<number, Record<string, unknown>[]>([[1, rowsOf(first)]]);
  const rows = async (n: number) => {
    if (!seen.has(n)) seen.set(n, rowsOf(await page(n)));
    return seen.get(n)!;
  };
  const stdOf = (x: Record<string, unknown> | undefined) => String(x?.STD ?? '');
  let lo = 1;
  let hi = pages;
  for (let guard = 0; lo <= hi && guard < 10; guard++) {
    const mid = Math.floor((lo + hi) / 2);
    const r = await rows(mid);
    if (!r.length) return null;
    const a = stdOf(r[0]);
    const b = stdOf(r[r.length - 1]);
    if (want < a) hi = mid - 1;
    else if (want > b) lo = mid + 1;
    else {
      // 같은 시각이 앞뒤 쪽에 걸칠 수 있다
      const near = [
        mid,
        ...(want === a && mid > 1 ? [mid - 1] : []),
        ...(want === b && mid < pages ? [mid + 1] : []),
      ];
      for (const n of near) {
        const m = match(await rows(n));
        if (m) return m;
      }
      return null;
    }
  }
  return null;
}
