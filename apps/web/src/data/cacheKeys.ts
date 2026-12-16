import { LAST_BACKUP_KEY } from './repositories/backupMeta';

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
