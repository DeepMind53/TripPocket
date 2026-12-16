import { CACHE_MAX_AGE_MS, isStaleCache, pruneOldCaches } from './cacheKeys';
import { db } from './db';
import { resetLocalDb } from './dev';

const NOW = Date.UTC(2026, 11, 16);
const old = NOW - CACHE_MAX_AGE_MS - 1;

describe('오래된 캐시 정리 (2026-12-16 점검 Q5)', () => {
  it('접두어 캐시만, 받은 시각이 60일 넘은 것만', () => {
    expect(isStaleCache('weather6:1,2', { fetchedAt: old, value: {} }, NOW)).toBe(true);
    expect(isStaleCache('closedDay:1,2:x', { at: old, value: {} }, NOW)).toBe(true);
    expect(isStaleCache('weather6:1,2', { fetchedAt: NOW - 1000, value: {} }, NOW)).toBe(false);
    // 시각을 모르는 값·이름 그대로인 캐시·설정은 남긴다
    expect(isStaleCache('missions:JP', [1, 2], NOW)).toBe(false);
    expect(isStaleCache('fxCache', { fetchedAt: old }, NOW)).toBe(false);
    expect(isStaleCache('settings', { fetchedAt: old }, NOW)).toBe(false);
  });

  it('기기에서 지운다', async () => {
    await resetLocalDb();
    await db.settings.bulkPut([
      { key: 'holidays:JP:2025', value: { fetchedAt: old, value: [] } },
      { key: 'holidays:JP:2026', value: { fetchedAt: NOW, value: [] } },
      { key: 'settings', value: { theme: 'dark' } },
    ]);
    expect(await pruneOldCaches(NOW)).toBe(1);
    expect((await db.settings.toArray()).map((r) => r.key).sort()).toEqual([
      'holidays:JP:2026',
      'settings',
    ]);
  });
});
