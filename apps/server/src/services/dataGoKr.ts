import { guardApi, trackApi, type ApiId } from './apiUsage';
import { dataItems } from './publicInfo';

/**
 * 공공데이터포털 작은 도우미 (해수욕장 날씨·관광지 집중률·공항 버스, 2026-12-12).
 * - getDataGoKr: 사용량 기록(guardApi·trackApi) 뒤 부른다. 키는 주소에만 담고 기록·오류 글에는 넣지 않는다
 * - memo: 같은 키는 ttl 동안 다시 부르지 않는다. 실패하면 지난 값(stale 안), 없으면 throw.
 *   실패한 키는 1분 30초 쉰다 (장애 때 요청마다 외부 호출이 몰리지 않게, nationalAlerts와 같은 규칙)
 */
export const DATA_GO_KR = 'https://apis.data.go.kr';

export async function getDataGoKr(api: ApiId, url: string): Promise<unknown> {
  guardApi(api);
  trackApi(api);
  const res = await fetch(url, { signal: AbortSignal.timeout(10_000) });
  if (!res.ok) throw new Error(`${api} ${res.status}`);
  return res.json();
}

/** 목록 꺼내기: 03(자료 없음)은 빈 목록, 맨 위 resultCode 오류(관광공사 "11" 필수값 없음 …)는 실패 */
export function okItems(raw: unknown): Record<string, unknown>[] {
  const r = raw as { resultCode?: string; response?: { header?: { resultCode?: string } } };
  if (r.response?.header?.resultCode === '03') return [];
  if (!r.response && r.resultCode && !/^0+$/.test(r.resultCode))
    throw new Error(`data.go.kr ${r.resultCode}`);
  return dataItems(raw);
}

export const str = (v: unknown): string =>
  typeof v === 'string' ? v.trim() : typeof v === 'number' ? String(v) : '';

const MIN = 60_000;
const FAIL_COOLDOWN_MS = 90_000;
const MAX = 500;
const store = new Map<string, { at: number; value: unknown }>();
const failedAt = new Map<string, number>();

export async function memo<T>(
  key: string,
  ttlMin: number,
  load: () => Promise<T>,
  staleMin = 1440,
): Promise<T> {
  const hit = store.get(key) as { at: number; value: T } | undefined;
  const now = Date.now();
  if (hit && now - hit.at < ttlMin * MIN) return hit.value;
  const stale = hit && now - hit.at < staleMin * MIN ? hit : undefined;
  if (now - (failedAt.get(key) ?? 0) < FAIL_COOLDOWN_MS) {
    if (stale) return stale.value;
    throw new Error(`${key} cooling down`);
  }
  try {
    const value = await load();
    if (store.size >= MAX) store.delete(store.keys().next().value!);
    store.set(key, { at: Date.now(), value });
    failedAt.delete(key);
    return value;
  } catch (e) {
    if (failedAt.size >= MAX) failedAt.clear();
    failedAt.set(key, Date.now());
    if (stale) return stale.value;
    throw e;
  }
}

export const resetDataGoKrMemo = (): void => {
  store.clear();
  failedAt.clear();
};

/** 한국 시각 (YYYYMMDD, HHmm) — 서버 시간대와 상관없이 */
export function kstParts(at = Date.now()): { ymd: string; hm: string } {
  const iso = new Date(at + 9 * 3_600_000).toISOString();
  return { ymd: iso.slice(0, 10).replace(/-/g, ''), hm: iso.slice(11, 16).replace(':', '') };
}
