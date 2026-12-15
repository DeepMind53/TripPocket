import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { openDb, type Db } from '../src/db/database';
import { fillFxHistory, fxHistory, missingFxDates } from '../src/services/fxHistory';

/** 날짜별 보조 환율 기록 (2026-12-15): 처음 1년치 → 날마다 → 빠진 날 다시 채움 */
describe('보조 환율 기록', () => {
  let db: Db;
  let urls: string[];
  // 다른 테스트의 메모리 묶음과 겹치지 않게 지난 해 날짜로
  const now = new Date('2024-09-30T12:00:00Z');
  beforeEach(() => {
    db = openDb(':memory:');
    urls = [];
    vi.stubGlobal('fetch', async (u: string) => {
      urls.push(String(u));
      const date = /currency-api@([\d-]+)\//.exec(String(u))?.[1] ?? '';
      if (date === '2024-05-05') return new Response('', { status: 404 });
      return Response.json({ date, krw: { twd: 1 / 42, usd: 1 / 1350, zzz: 1 } });
    });
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    db.close();
  });

  it('처음엔 1년치를 받고, 받은 날은 다시 묻지 않는다', async () => {
    expect(missingFxDates(db, now)).toHaveLength(366);
    expect(await fillFxHistory(db, now)).toBe(365);
    expect(urls).toHaveLength(366);
    const twd = fxHistory(db, 'TWD');
    expect(twd).toHaveLength(365);
    expect(twd[0]).toEqual({ date: '2023-10-01', rate: 42 });
    expect(twd.at(-1)?.date).toBe('2024-09-30');
    // 모르는 통화는 저장하지 않는다
    expect(fxHistory(db, 'ZZZ')).toEqual([]);
    // 파일이 없던 하루만 남는다
    expect(missingFxDates(db, now)).toEqual(['2024-05-05']);
  });

  it('서버가 멈춰 빠진 날은 다음 확인 때 채운다', async () => {
    await fillFxHistory(db, now);
    db.prepare("DELETE FROM fx_history WHERE date IN ('2024-09-10', '2024-09-11')").run();
    urls = [];
    const later = new Date('2024-10-02T12:00:00Z');
    expect(await fillFxHistory(db, later)).toBe(4); // 빠진 이틀 + 새 이틀
    const dates = fxHistory(db, 'TWD').map((d) => d.date);
    expect(dates).toContain('2024-09-10');
    expect(dates).toContain('2024-09-11');
    expect(dates.at(-1)).toBe('2024-10-02');
    expect(missingFxDates(db, later)).toEqual(['2024-05-05']);
  });

  it('400일 넘은 값은 지운다', async () => {
    db.prepare(
      "INSERT INTO fx_history (date, currency, rate) VALUES ('2023-01-01', 'TWD', 40)",
    ).run();
    await fillFxHistory(db, now);
    expect(fxHistory(db, 'TWD')[0]?.date).toBe('2023-10-01');
  });
});
