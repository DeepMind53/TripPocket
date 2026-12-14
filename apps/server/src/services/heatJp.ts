import { distanceKm, type LatLng } from '@trippocket/shared';
import { guardApi, trackApi, type ApiId } from './apiUsage';
import { memo } from './dataGoKr';

/**
 * 일본 더위 지수 (실험실 "heatJp", 2026-12-14): 환경성 열사병 예방 정보 사이트의 더위 지수(WBGT) 예측.
 * - 전국 지점 예측 CSV 한 파일(yohou_all.csv, 3시간 간격·값은 ×10)을 1시간에 한 번 받는다
 * - 지점 번호는 기상청 아메다스 번호와 같아서 아메다스 지점표(좌표)로 여행지에서 가장 가까운 지점을 고른다
 * 보내는 것 없음(파일 두 개를 받기만). 여행지 좌표는 서버 안에서 거리 계산에만 쓰고 남기지 않는다.
 * 예측은 4월 하순~10월에만 나온다 — 그 밖에는 지난 값만 남아 있어 빈 목록
 */
const CSV_URL = 'https://www.wbgt.env.go.jp/prev15WG/dl/yohou_all.csv';
const TABLE_URL = 'https://www.jma.go.jp/bosai/amedas/const/amedastable.json';
/** 이보다 먼 지점은 여행지 날씨로 보지 않는다 */
const MAX_KM = 40;

async function get(api: ApiId, url: string): Promise<Response> {
  guardApi(api);
  trackApi(api);
  const res = await fetch(url, { signal: AbortSignal.timeout(10_000) });
  if (!res.ok) throw new Error(`${api} ${res.status}`);
  return res;
}

export interface HeatDay {
  /** YYYY-MM-DD (일본 시각) */
  date: string;
  /** 그날 가장 높은 더위 지수 (°C, 소수 한 자리) */
  max: number;
}

export interface HeatJp {
  /** 지점 이름 (기상청 한자 이름) */
  station: string;
  days: HeatDay[];
}

interface Station {
  name: string;
  at: LatLng;
}

/** 아메다스 지점표 → 번호별 이름·좌표 ([도, 분] → 도) */
export function parseStations(raw: unknown): Map<string, Station> {
  const out = new Map<string, Station>();
  if (!raw || typeof raw !== 'object') return out;
  const deg = (v: unknown) =>
    Array.isArray(v) && typeof v[0] === 'number' && typeof v[1] === 'number'
      ? v[0] + v[1] / 60
      : null;
  for (const [code, s] of Object.entries(raw as Record<string, Record<string, unknown>>)) {
    const lat = deg(s?.lat);
    const lng = deg(s?.lon);
    if (lat === null || lng === null || !/^\d{5}$/.test(code)) continue;
    out.set(code, { name: typeof s.kjName === 'string' ? s.kjName : code, at: { lat, lng } });
  }
  return out;
}

/** 예측 CSV → 지점 번호별 날짜마다 최고값. 24시는 그날 끝으로 본다 */
export function parseWbgtCsv(text: string): Map<string, HeatDay[]> {
  const lines = text.split(/\r?\n/).filter((l) => l.trim());
  const out = new Map<string, HeatDay[]>();
  if (lines.length < 2) return out;
  const times = lines[0]!.split(',').slice(2);
  for (const line of lines.slice(1)) {
    const cols = line.split(',');
    const code = cols[0]?.trim() ?? '';
    if (!/^\d{5}$/.test(code)) continue;
    const byDate = new Map<string, number>();
    const vals = cols.slice(2);
    for (let i = 0; i < vals.length; i++) {
      const v = vals[i]!.trim();
      const t = times[i]?.trim() ?? '';
      const n = Number(v);
      if (!/^\d{10}$/.test(t) || !v || !Number.isFinite(n)) continue;
      const date = `${t.slice(0, 4)}-${t.slice(4, 6)}-${t.slice(6, 8)}`;
      byDate.set(date, Math.max(byDate.get(date) ?? -Infinity, n / 10));
    }
    out.set(
      code,
      [...byDate].sort(([a], [b]) => a.localeCompare(b)).map(([date, max]) => ({ date, max })),
    );
  }
  return out;
}

const stations = () =>
  memo('jma-amedas-table', 7 * 1440, async () =>
    parseStations(await (await get('jma', TABLE_URL)).json()),
  );
const forecast = () =>
  memo('env-wbgt-all', 60, async () => parseWbgtCsv(await (await get('env_wbgt', CSV_URL)).text()));

/** 여행지(좌표)에서 가장 가까운 예측 지점의 오늘(일본 날짜)부터의 날마다 최고 더위 지수. 가까운 지점이 없으면 null */
export async function heatJp(at: LatLng, today: string): Promise<HeatJp | null> {
  const [table, all] = await Promise.all([stations(), forecast()]);
  let best: { code: string; km: number } | null = null;
  for (const code of all.keys()) {
    const s = table.get(code);
    if (!s) continue;
    const km = distanceKm(at, s.at);
    if (km <= MAX_KM && (!best || km < best.km)) best = { code, km };
  }
  if (!best) return null;
  return {
    station: table.get(best.code)!.name,
    days: (all.get(best.code) ?? []).filter((d) => d.date >= today),
  };
}
