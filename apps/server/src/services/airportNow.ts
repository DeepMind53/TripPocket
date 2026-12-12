import type {
  AirportNow,
  Congestion,
  CongestionLevel,
  DepartureGateQueue,
  FlightDesk,
  ProcessTime,
  TerminalQueue,
} from '@trippocket/shared';
import { AIRPORT_NOW_KAC } from '@trippocket/shared';
import { guardApi, trackApi, type ApiId } from './apiUsage';
import { dataGoKrOk } from './nationalAlerts';

/**
 * 출발 날 공항 지금 정보 (docs/33 §2.1 K1, 실험실 airportNow, 2026-12-12) — 공공데이터포털, 무료.
 * - 인천 T1·T2 출국장 대기 시간·인원 (15148225·15161098, 1분 갱신) — 2분 보관
 * - 인천 편명별 체크인 카운터·탑승구 (수하물 적재대 15128793, 편명만 보냄) — 10분 보관
 * - 한국공항공사 김포·김해·제주·대구·청주 국내선 구간 소요시간(15158950)·혼잡도(15159598) — 5분 보관
 * 받은 값만 정리한다. 승객예고(15095066) 예상 인원은 쓰지 않는다 (대민 문구는 공사와 협의 필요)
 * 사용자 위치는 받지 않는다. 키는 URL에만 넣고 기록하지 않는다
 */

const MIN = 60_000;
const BASE = 'https://apis.data.go.kr';
type Item = Record<string, unknown>;

interface Entry<T> {
  at: number;
  value: T;
}
const cache = new Map<string, Entry<unknown>>();
const failedAt = new Map<string, number>();
const MAX_ENTRIES = 300;
/** 실패한 키는 1분 동안 다시 부르지 않는다 (장애 때 요청마다 외부 호출이 몰리지 않게) */
const FAIL_COOLDOWN_MS = MIN;

/** 같은 키는 ttl 동안 다시 부르지 않는다. 실패하면 30분 안의 지난 값, 없으면 throw */
async function cached<T>(key: string, ttl: number, get: () => Promise<T>): Promise<T> {
  const hit = cache.get(key) as Entry<T> | undefined;
  if (hit && Date.now() - hit.at < ttl) return hit.value;
  const stale = () => {
    if (hit && Date.now() - hit.at < 30 * MIN) return hit.value;
    return undefined;
  };
  if (Date.now() - (failedAt.get(key) ?? 0) < FAIL_COOLDOWN_MS) {
    const s = stale();
    if (s !== undefined) return s;
    throw new Error(`${key} cooling down`);
  }
  try {
    const value = await get();
    if (cache.size >= MAX_ENTRIES) cache.delete(cache.keys().next().value!);
    cache.set(key, { at: Date.now(), value });
    failedAt.delete(key);
    return value;
  } catch (e) {
    if (failedAt.size >= MAX_ENTRIES) failedAt.clear();
    failedAt.set(key, Date.now());
    const s = stale();
    if (s !== undefined) return s;
    throw e;
  }
}

/** 시험용 */
export function resetAirportNowCache(): void {
  cache.clear();
  failedAt.clear();
}

async function getJson(api: ApiId, path: string, key: string, q: Record<string, string>) {
  guardApi(api);
  trackApi(api);
  const url = new URL(BASE + path);
  url.searchParams.set('serviceKey', key);
  url.searchParams.set('type', 'json');
  url.searchParams.set('pageNo', '1');
  for (const [k, v] of Object.entries(q)) url.searchParams.set(k, v);
  const res = await fetch(url, { signal: AbortSignal.timeout(10_000) });
  if (!res.ok) throw new Error(`${api} ${res.status}`);
  return (await res.json()) as unknown;
}

/** 인천(items: [...])·한국공항공사(items: {item: [...]}) 두 모양 모두 */
function itemsOf(raw: unknown): Item[] {
  const res = (
    raw as {
      response?: {
        header?: { resultCode?: string };
        body?: { items?: Item[] | { item?: Item[] | Item } | '' };
      };
    }
  ).response;
  dataGoKrOk(res?.header?.resultCode);
  const items = res?.body?.items;
  if (Array.isArray(items)) return items;
  const inner = items && typeof items === 'object' ? items.item : undefined;
  return Array.isArray(inner) ? inner : inner ? [inner] : [];
}

const num = (v: unknown): number | undefined => {
  const n = Number(String(v ?? '').trim());
  return String(v ?? '').trim() !== '' && Number.isFinite(n) ? n : undefined;
};
const text = (v: unknown) => {
  const s = String(v ?? '').trim();
  return s && s !== 'null' ? s : undefined;
};
/** "20261212204700" → "20:47", "20:45" 그대로 */
const hm = (v: unknown) => {
  const s = String(v ?? '').trim();
  if (/^\d{12,14}$/.test(s)) return `${s.slice(8, 10)}:${s.slice(10, 12)}`;
  return /^\d{2}:\d{2}$/.test(s) ? s : undefined;
};
const toMin = (hhmm: string) => {
  const [h, m] = hhmm.split(':').map(Number);
  return (h ?? 0) * 60 + (m ?? 0);
};
/** "06:00~19:00" 안에 지금(분)이 드는지. 운영 시간이 없으면 공사 설명대로 미운영 */
export function isOperating(range: string, nowMin: number): boolean {
  const m = /^(\d{2}:\d{2})\s*~\s*(\d{2}:\d{2})$/.exec(range.trim());
  if (!m) return false;
  const from = toMin(m[1]!);
  const to = toMin(m[2]!);
  return from <= to ? nowMin >= from && nowMin < to : nowMin >= from || nowMin < to;
}
/** 한국 시각 지금 (분) */
const kstNowMin = (now = Date.now()) => {
  const d = new Date(now + 9 * 3_600_000);
  return d.getUTCHours() * 60 + d.getUTCMinutes();
};
/** 한국 오늘 YYYYMMDD */
const kstDay = (now = Date.now()) =>
  new Date(now + 9 * 3_600_000).toISOString().slice(0, 10).replace(/-/g, '');

// ── 인천 출국장 혼잡 ──
/** gateId "DG3_E" → 출국장 3 · E. 운영 시간 밖(또는 없음)은 뺀다 */
export function parseIcnQueue(
  raw: unknown,
  terminal: 'T1' | 'T2',
  nowMin = kstNowMin(),
): TerminalQueue | null {
  const items = itemsOf(raw);
  const gates: DepartureGateQueue[] = [];
  let at: string | undefined;
  for (const it of items) {
    const m = /^DG(\d+)_([A-Z])$/.exec(String(it.gateId ?? ''));
    const waitMin = num(it.waitTime);
    const waitPeople = num(it.waitLength);
    if (!m || waitMin === undefined || waitPeople === undefined) continue;
    if (!isOperating(String(it.operatingTime ?? ''), nowMin)) continue;
    at ??= hm(it.occurtime);
    gates.push({ gate: m[1]!, side: m[2]!, waitMin, waitPeople });
  }
  if (gates.length === 0) return null;
  gates.sort((a, b) => Number(a.gate) - Number(b.gate) || a.side.localeCompare(b.side));
  return { terminal, gates, ...(at ? { at } : {}) };
}

const icnQueue = (key: string, terminal: 'T1' | 'T2') =>
  cached(`icn-queue-${terminal}`, 2 * MIN, async () =>
    parseIcnQueue(
      terminal === 'T1'
        ? await getJson(
            'icn_departure_t1',
            '/B551177/statusOfDepartureCongestion/getDepartureCongestion',
            key,
            { numOfRows: '30' },
          )
        : await getJson(
            'icn_departure_t2',
            '/B551177/statusOfDepartureCongestionT2/getDepartureCongestionT2',
            key,
            { numOfRows: '30' },
          ),
      terminal,
    ),
  );

// ── 인천 편명별 체크인 카운터·탑승구 ──
const ICN_TERMINAL: Record<string, string> = { P01: 'T1', P02: 'T1', P03: 'T2' };
/** 오늘 출발(scheduleDatetime이 오늘) 그 편. 없으면 null */
export function parseIcnDesk(raw: unknown, day = kstDay()): FlightDesk | null {
  const items = itemsOf(raw);
  const it = items.find((x) => String(x.scheduleDatetime ?? '').startsWith(day));
  if (!it) return null;
  const terminal = ICN_TERMINAL[String(it.terminalId ?? '')];
  const counter = text(it.chkinRange);
  const gate = text(it.gateNumber);
  if (!terminal && !counter && !gate) return null;
  return {
    ...(terminal ? { terminal } : {}),
    ...(counter ? { counter } : {}),
    ...(gate ? { gate } : {}),
  };
}

const icnDesk = (key: string, flight: string) =>
  cached(`icn-desk-${flight}-${kstDay()}`, 10 * MIN, async () =>
    parseIcnDesk(
      await getJson('icn_baggage', '/B551177/StatusOfBaggageLateral/getDeparturesBaggage', key, {
        numOfRows: '10',
        flightId: flight,
        searchDay: '1',
      }),
    ),
  );

// ── 한국공항공사 소요시간·혼잡도 (공항 5곳을 한 번에 받는다) ──
/** 운영 중(OPR_STS_CD 1)인 공항만. 초 → 분 (반올림) */
export function parseKacProcess(raw: unknown): Record<string, ProcessTime> {
  const out: Record<string, ProcessTime> = {};
  for (const it of itemsOf(raw)) {
    const code = text(it.IATA_APCD);
    if (!code || String(it.OPR_STS_CD ?? '').trim() !== '1') continue;
    const all = num(it.STY_TCT_AVG_ALL);
    const seg = [num(it.STY_TCT_AVG_A), num(it.STY_TCT_AVG_B), num(it.STY_TCT_AVG_C)];
    if (all === undefined || seg.some((s) => s === undefined)) continue;
    const at = hm(it.PRC_HR);
    const m = (s: number) => Math.round(s / 60);
    out[code] = {
      totalMin: m(all),
      segmentsMin: [m(seg[0]!), m(seg[1]!), m(seg[2]!)],
      ...(at ? { at } : {}),
    };
  }
  return out;
}

const isLevel = (n: number | undefined): n is CongestionLevel =>
  n === 1 || n === 2 || n === 3 || n === 4;
/** 전체 구간 단계(CGDR_ALL_LVL)가 1~4일 때만 (0은 값 없음) */
export function parseKacCongestion(raw: unknown): Record<string, Congestion> {
  const out: Record<string, Congestion> = {};
  for (const it of itemsOf(raw)) {
    const code = text(it.IATA_APCD);
    const level = num(it.CGDR_ALL_LVL);
    if (!code || !isLevel(level)) continue;
    const at = hm(it.PRC_HR);
    out[code] = { level, ...(at ? { at } : {}) };
  }
  return out;
}

/** /v1 김포·제주, /v2 김해·대구·청주 (2026-12-12 확인: 지금은 두 주소 모두 5곳을 준다) → v1을 먼저, 그 공항이 없으면 v2 */
async function kacBoth<T>(
  api: ApiId,
  path: string,
  key: string,
  airport: string,
  parse: (raw: unknown) => Record<string, T>,
): Promise<T | undefined> {
  const v1 = await cached(`${api}-v1`, 5 * MIN, async () =>
    parse(await getJson(api, `${path}/v1`, key, { numOfRows: '20' })),
  );
  if (v1[airport]) return v1[airport];
  const v2 = await cached(`${api}-v2`, 5 * MIN, async () =>
    parse(await getJson(api, `${path}/v2`, key, { numOfRows: '20' })),
  );
  return v2[airport];
}

/** 한 부분이 실패해도 나머지는 보여 준다 */
const settle = async <T>(p: Promise<T>): Promise<T | undefined> => {
  try {
    return await p;
  } catch {
    return undefined;
  }
};

/**
 * 그 공항의 지금 정보. 인천은 편명이 있으면 그 편 터미널의 출국장만 (없으면 T1·T2 모두).
 * 모든 부분이 실패하면 throw (라우트가 503)
 */
export async function airportNow(
  key: string,
  airport: string,
  flight: string | undefined,
): Promise<AirportNow> {
  if (airport === 'ICN') {
    const desk = flight ? await settle(icnDesk(key, flight)) : undefined;
    const want: ('T1' | 'T2')[] =
      desk?.terminal === 'T1' ? ['T1'] : desk?.terminal === 'T2' ? ['T2'] : ['T1', 'T2'];
    const queues = await Promise.all(want.map((t) => settle(icnQueue(key, t))));
    const terminals = queues.filter((q): q is TerminalQueue => !!q);
    if (desk === undefined && queues.every((q) => q === undefined))
      throw new Error('airport-now icn failed');
    return {
      airport,
      ...(terminals.length ? { terminals } : {}),
      ...(desk ? { desk } : {}),
    };
  }
  if (!(AIRPORT_NOW_KAC as readonly string[]).includes(airport)) return { airport };
  const [proc, cong] = await Promise.all([
    settle(
      kacBoth('kac_process_time', '/B551178/airport-process-time', key, airport, parseKacProcess),
    ),
    settle(
      kacBoth('kac_congestion', '/B551178/airport-congestion', key, airport, parseKacCongestion),
    ),
  ]);
  return {
    airport,
    ...(proc ? { processTime: proc } : {}),
    ...(cong ? { congestion: cong } : {}),
  };
}
