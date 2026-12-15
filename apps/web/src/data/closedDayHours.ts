import { placesApi, type OsmHoursResult } from './api/places';
import { settingsRepo } from './repositories/settingsRepo';

/**
 * 실험실 "쉬는 날 확인" (2026-12-15): 일정 장소의 OSM 영업시간 원문을 기기에 30일 둔다.
 * 서버(Overpass, 공용 한도 하루 100)를 아끼려고 같은 장소는 한 번만, 앱을 켠 동안 새 조회는 최대 BUDGET번.
 * 오프라인·실패면 저장해 둔 값, 그것도 없으면 null (표시 안 함)
 */
const TTL = 30 * 86_400_000;
const BUDGET = 20;
let used = 0;
const inflight = new Map<string, Promise<OsmHoursResult | null>>();

interface Cached {
  at: number;
  value: OsmHoursResult;
}

const keyOf = (c: { lat: number; lng: number }, name: string) =>
  `closedDay:${c.lat.toFixed(4)},${c.lng.toFixed(4)}:${name.trim().toLowerCase().slice(0, 60)}`;

export function closedDayHours(
  coords: { lat: number; lng: number },
  name: string,
): Promise<OsmHoursResult | null> {
  const key = keyOf(coords, name);
  const running = inflight.get(key);
  if (running) return running;
  const job = (async () => {
    const hit = await settingsRepo.get<Cached | null>(key, null);
    if (hit && Date.now() - hit.at < TTL) return hit.value;
    const offline = typeof navigator !== 'undefined' && navigator.onLine === false;
    if (offline || used >= BUDGET) return hit?.value ?? null;
    used++;
    const r = await placesApi.osmHours(coords, name).catch(() => null);
    if (!r?.ok) return hit?.value ?? null;
    await settingsRepo.set(key, { at: Date.now(), value: r.data } satisfies Cached);
    return r.data;
  })();
  inflight.set(key, job);
  void job.finally(() => inflight.delete(key));
  return job;
}

/** 테스트용: 이번 실행 조회 수를 처음으로 */
export const resetClosedDayBudget = () => {
  used = 0;
};
