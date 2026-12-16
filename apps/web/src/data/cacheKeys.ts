import { LAST_BACKUP_KEY } from './repositories/backupMeta';
import { settingsRepo } from './repositories/settingsRepo';

/**
 * 설정 표(settings)에 둔 다시 받을 수 있는 캐시 — 한 곳에 모은다 (2026-12-16 점검 F14).
 * 백업 파일에 넣지 않고(backupService), 오래되면 지운다. 새 캐시를 settingsRepo에 둘 때 여기에 접두어를 더한다
 */
const CACHE_PREFIXES = [
  'holidays:', // 공휴일 (travelInfo)
  'weather', // 날씨 — weather6:·weather-ly:·weather-past: 등 옛 이름까지
  'air1:', // 대기질
  'marine1:', // 해변 파도
  'missions:', // 재외공관
  'climate1:', // 지난해 날씨 (climateService)
  'fxYear1:', // 환율 1년 (fxYearService)
  'fxTrend2:', // 환율 흐름 (labInfo)
  'quarantine1:', // 검역 정보
  'closedDay:', // 쉬는 날 확인 (장소마다)
  'cityIntro:', // 도시 소개 (CityWiki)
] as const;

/** 접두어 없이 이름 그대로인 캐시 */
const CACHE_KEYS = new Set(['fxCache', 'fxFallbackCache', 'aiLast', LAST_BACKUP_KEY]);

export function isCacheKey(key: string): boolean {
  return CACHE_KEYS.has(key) || CACHE_PREFIXES.some((p) => key.startsWith(p));
}

/** 이보다 오래 안 쓴 캐시는 지운다 (2026-12-16 점검 Q5 — 지난 여행의 날씨·장소별 캐시가 계속 쌓임) */
export const CACHE_MAX_AGE_MS = 60 * 24 * 60 * 60 * 1000;

/**
 * 접두어 캐시 중 받은 시각(fetchedAt 또는 at)이 60일 넘은 것. 이름 그대로인 캐시(환율·마지막 백업 시각 등)와
 * 시각을 모르는 값은 남긴다
 */
export function isStaleCache(key: string, value: unknown, now: number): boolean {
  if (CACHE_KEYS.has(key) || !CACHE_PREFIXES.some((p) => key.startsWith(p))) return false;
  if (typeof value !== 'object' || value === null) return false;
  const v = value as { fetchedAt?: unknown; at?: unknown };
  const at = typeof v.fetchedAt === 'number' ? v.fetchedAt : v.at;
  return typeof at === 'number' && now - at > CACHE_MAX_AGE_MS;
}

/** 한가할 때 하루 한 번쯤 부른다 (app/App.tsx) */
export function pruneOldCaches(now: number = Date.now()): Promise<number> {
  return settingsRepo.deleteWhere((key, value) => isStaleCache(key, value, now));
}
