import type { FerrySailing, TrainRun, TrainStop } from '@trippocket/shared';
import { guardApi, trackApi, type ApiId } from './apiUsage';
import { dataGoKrOk } from './nationalAlerts';

/**
 * 국내 교통 운행 상태 (실험실 "열차 운행 정보"·"여객선 운항 상태", 2026-12-12) — 공공데이터포털 `DATA_GO_KR_KEY`.
 * 받은 값을 그대로 옮긴다 (지연·위험 같은 자체 판단 문구 없음).
 * - 한국철도공사 열차운행정보(15125762): 계획(travelerTrainRunPlan2)과 운행 기록(travelerTrainRunInfo2).
 *   외부로는 날짜와 열차 번호만 보낸다. 운행 기록은 실시간이 아니라 하루 늦게 올라온다(2026-12-12 확인)
 * - 한국해양교통안전공단 여객선 운항상태(15142304): 하루 100회라 날짜마다 30분에 한 번만 받아
 *   모든 사용자가 나눠 쓰고, 예약 글과 맞추기는 서버에서 한다 (외부로는 날짜만)
 */

const MIN = 60_000;
interface Entry<T> {
  at: number;
  value: T;
}
const cache = new Map<string, Entry<unknown>>();
const failedAt = new Map<string, number>();
const MAX_ENTRIES = 300;

/** 같은 키는 ttl 동안 다시 부르지 않는다. 실패하면 하루 안의 지난 값, 없으면 throw. 실패한 키는 5분 쉰다 */
async function cached<T>(key: string, ttl: number, get: () => Promise<T>): Promise<T> {
  const hit = cache.get(key) as Entry<T> | undefined;
  const fresh = (ms: number) => hit && Date.now() - hit.at < ms;
  if (hit && fresh(ttl)) return hit.value;
  if (Date.now() - (failedAt.get(key) ?? 0) < 5 * MIN) {
    if (hit && fresh(1440 * MIN)) return hit.value;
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
    if (hit && fresh(1440 * MIN)) return hit.value;
    throw e;
  }
}

/** 테스트용 */
export function resetTransportCache(): void {
  cache.clear();
  failedAt.clear();
}

async function getJson(api: ApiId, url: URL): Promise<unknown> {
  guardApi(api);
  trackApi(api);
  const res = await fetch(url, { signal: AbortSignal.timeout(15_000) });
  if (!res.ok) throw new Error(`${api} ${res.status}`);
  return (await res.json()) as unknown;
}

const str = (v: unknown) => (typeof v === 'string' && v.trim() ? v.trim() : undefined);
/** "2026-12-10 08:15:00.0" · "2026-12-12T10:31:57" → "08:15" */
const hm = (v: unknown) =>
  typeof v === 'string' && /^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}/.test(v)
    ? v.slice(11, 16)
    : undefined;

function itemsOf(raw: unknown): { code?: string; items: Record<string, unknown>[] } {
  const res = (
    raw as {
      response?: {
        header?: { resultCode?: string };
        body?: { items?: { item?: unknown } };
      };
    }
  ).response;
  const item = res?.body?.items?.item;
  const list = Array.isArray(item) ? item : item ? [item] : [];
  return {
    ...(res?.header?.resultCode !== undefined ? { code: res.header.resultCode } : {}),
    items: list.filter((x): x is Record<string, unknown> => !!x && typeof x === 'object'),
  };
}

// ── 한국철도공사 ──
export function parseTrainPlan(raw: unknown): TrainRun['plan'] {
  const { code, items } = itemsOf(raw);
  dataGoKrOk(code);
  const p = items[0];
  const from = str(p?.dptre_stn_nm);
  const to = str(p?.arvl_stn_nm);
  if (!p || !from || !to) return undefined;
  const dep = hm(p.trn_plan_dptre_dt);
  const arr = hm(p.trn_plan_arvl_dt);
  return { from, to, ...(dep ? { dep } : {}), ...(arr ? { arr } : {}) };
}

export function parseTrainStops(raw: unknown): TrainStop[] {
  const { code, items } = itemsOf(raw);
  dataGoKrOk(code);
  return items
    .map((x) => ({
      sn: Number(x.trn_run_sn),
      station: str(x.stn_nm),
      arr: hm(x.trn_arvl_dt),
      dep: hm(x.trn_dptre_dt),
    }))
    .filter((x) => x.station && (x.arr || x.dep))
    .sort((a, b) => (a.sn || 0) - (b.sn || 0))
    .map((x) => ({
      station: x.station!,
      ...(x.arr ? { arr: x.arr } : {}),
      ...(x.dep ? { dep: x.dep } : {}),
    }));
}

function korailUrl(op: string, key: string, ymd: string, no: string, rows: number): URL {
  const url = new URL(`https://apis.data.go.kr/B551457/run/v2/${op}`);
  url.searchParams.set('serviceKey', key);
  url.searchParams.set('returnType', 'json');
  url.searchParams.set('numOfRows', String(rows));
  url.searchParams.set('pageNo', '1');
  url.searchParams.set('cond[run_ymd::EQ]', ymd);
  // 열차 번호는 5자리 ("00101")
  url.searchParams.set('cond[trn_no::EQ]', no.padStart(5, '0'));
  return url;
}

/** date = YYYY-MM-DD, today = 한국 오늘. 오늘·어제는 5분, 그 밖은 6시간 보관 */
export function lookupTrainRun(
  key: string,
  date: string,
  trainNo: string,
  today: string,
): Promise<TrainRun | null> {
  const no = String(Number(trainNo));
  const ymd = date.replace(/-/g, '');
  const recent = Math.abs(Date.parse(date) - Date.parse(today)) <= 86_400_000;
  return cached(`train|${date}|${no}`, recent ? 5 * MIN : 360 * MIN, async () => {
    const plan = parseTrainPlan(
      await getJson('korail_train', korailUrl('travelerTrainRunPlan2', key, ymd, no, 5)),
    );
    // 운행 기록은 지난 운행만 있다 — 앞으로의 날짜는 부르지 않는다
    const stops =
      date <= today
        ? parseTrainStops(
            await getJson('korail_train', korailUrl('travelerTrainRunInfo2', key, ymd, no, 80)),
          )
        : [];
    if (!plan && !stops.length) return null;
    return { trainNo: no, ...(plan ? { plan } : {}), stops };
  });
}

// ── 한국해양교통안전공단 여객선 ──
/** "830" → "08:30" */
const sailHm = (v: unknown) => {
  const s = typeof v === 'number' ? String(v) : typeof v === 'string' ? v.trim() : '';
  if (!/^\d{1,4}$/.test(s)) return undefined;
  const p = s.padStart(4, '0');
  return `${p.slice(0, 2)}:${p.slice(2)}`;
};

/** 상태가 바뀔 때마다 한 줄 → 운항(배·출항 시각·방향·항로)마다 마지막 줄 하나 */
export function parseFerry(raw: unknown): FerrySailing[] {
  const { code, items } = itemsOf(raw);
  // 이 API는 정상이 "200"
  if (code !== '200') dataGoKrOk(code);
  const groups = new Map<string, Record<string, unknown>[]>();
  for (const x of items) {
    const k = [x.psnshp_cd, x.psnshp_nm, x.sail_tm, x.nvg_drc_cd, x.nvg_seawy_cd].join('|');
    groups.set(k, [...(groups.get(k) ?? []), x]);
  }
  const out: FerrySailing[] = [];
  for (const rows of groups.values()) {
    rows.sort((a, b) =>
      String(a.nvg_stts_chg_dt ?? '').localeCompare(String(b.nvg_stts_chg_dt ?? '')),
    );
    const last = rows[rows.length - 1]!;
    const ship = str(last.psnshp_nm);
    const route = str(last.lcns_seawy_nm);
    const sailTm = sailHm(last.sail_tm);
    const status = str(last.nvg_stts_nm);
    if (!ship || !route || !sailTm || !status) continue;
    const ends = route.split('-').map((s) => s.trim());
    const reverse = String(last.nvg_drc_cd) === '2';
    const [from, to] =
      ends.length === 2 && ends[0] && ends[1] ? (reverse ? [ends[1], ends[0]] : ends) : [];
    const port = str(last.portcl_nm);
    const at = hm(last.nvg_stts_chg_dt);
    out.push({
      ship,
      route,
      ...(from && to ? { from, to } : {}),
      sailTm,
      status,
      ...(at ? { at } : {}),
      ...(port ? { port } : {}),
    });
  }
  return out.sort((a, b) => a.sailTm.localeCompare(b.sailTm) || a.ship.localeCompare(b.ship));
}

const toMin = (hhmm: string) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5));

/**
 * 예약·일정 글(제목·출발지·도착지)과 운항 맞추기 — 화면 없는 함수.
 * 배 이름이 글에 있으면 3점(긴 이름 우선), 항로 양쪽 항구가 다 있으면 2점(글 순서가 운항 방향과 같으면 +0.5), 한쪽만 있으면 1점.
 * 가장 높은 점수만 남기고, 시각을 주면 그 앞뒤 1시간 안의 출항이 있을 때 그것만. 출항 시각순 3개까지
 */
export function matchFerry(list: FerrySailing[], text: string, time?: string): FerrySailing[] {
  const t = text.replace(/\s+/g, '');
  if (!t) return [];
  const has = (name: string | undefined) => {
    const n = (name ?? '').replace(/\(.*?\)/g, '').replace(/\s+/g, '');
    return n.length >= 2 && t.includes(n) ? t.indexOf(n) : -1;
  };
  const scored = list.map((s) => {
    const f = has(s.from);
    const to = has(s.to);
    // 배 이름은 긴 것이 먼저 ("퀸제누비아2"가 "퀸제누비아"보다)
    const score =
      has(s.ship) >= 0
        ? 3 + s.ship.length / 100
        : f >= 0 && to >= 0
          ? 2 + (f < to ? 0.5 : 0)
          : f >= 0 || to >= 0
            ? 1
            : 0;
    return { s, score };
  });
  const best = Math.max(0, ...scored.map((x) => x.score));
  if (!best) return [];
  let hits = scored.filter((x) => x.score === best).map((x) => x.s);
  if (time && /^\d{2}:\d{2}$/.test(time)) {
    const near = hits.filter((s) => Math.abs(toMin(s.sailTm) - toMin(time)) <= 60);
    if (near.length) hits = near;
  }
  return hits.slice(0, 3);
}

/** 그날 모든 운항 — 30분에 한 번만 부른다 (하루 100회) */
export function ferryDay(key: string, date: string): Promise<FerrySailing[]> {
  return cached(`ferry|${date}`, 30 * MIN, async () => {
    const url = new URL(
      'https://apis.data.go.kr/B554035/ferry-route-info-v4/get-ferry-route-info-v4',
    );
    url.searchParams.set('serviceKey', key);
    url.searchParams.set('dataType', 'JSON');
    url.searchParams.set('pageNo', '1');
    url.searchParams.set('numOfRows', '10000');
    url.searchParams.set('rlvtYmd', date.replace(/-/g, ''));
    return parseFerry(await getJson('ferry_status', url));
  });
}
