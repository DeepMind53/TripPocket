import type { Db } from '../db/database';
import { cdnDay, KNOWN } from './labMore';

/**
 * 날짜별 보조 환율 기록 (2026-12-15 사용자 요청): "1년 중 지금 환율"을 유럽중앙은행에 없는 통화
 * (대만 달러·베트남 동 등)에도. 출처는 무료 currency-api(jsDelivr, 날짜별 파일, 키 없음).
 * 처음에는 지난 1년치를 한 번 받고, 이후 날마다 쌓는다. 서버가 멈춰 빠진 날은 다음 확인 때 찾아 채운다.
 * 사용자 정보는 보내지 않는다 (날짜만). 400일 넘은 값은 지운다
 */
export const HISTORY_DAYS = 365;
const KEEP_DAYS = 400;

const iso = (t: number) => new Date(t).toISOString().slice(0, 10);

/** 지난 1년(어제까지 + 오늘) 중 기록이 없는 날짜, 오래된 날부터 */
export function missingFxDates(db: Db, now = new Date()): string[] {
  const today = now.getTime();
  const from = iso(today - HISTORY_DAYS * 86_400_000);
  const have = new Set(
    (
      db.prepare('SELECT DISTINCT date FROM fx_history WHERE date >= ?').all(from) as {
        date: string;
      }[]
    ).map((r) => r.date),
  );
  const out: string[] = [];
  for (let i = HISTORY_DAYS; i >= 0; i--) {
    const d = iso(today - i * 86_400_000);
    if (!have.has(d)) out.push(d);
  }
  return out;
}

/** 빠진 날짜를 받아 채운다 (동시에 4개씩). 채운 날 수. 그날 파일이 아직 없으면 다음에 다시 */
export async function fillFxHistory(db: Db, now = new Date()): Promise<number> {
  const missing = missingFxDates(db, now);
  const put = db.prepare(
    'INSERT INTO fx_history (date, currency, rate) VALUES (?, ?, ?) ON CONFLICT (date, currency) DO UPDATE SET rate = excluded.rate',
  );
  let filled = 0;
  for (let i = 0; i < missing.length; i += 4) {
    const batch = missing.slice(i, i + 4);
    const days = await Promise.all(batch.map((d) => cdnDay(d).catch(() => null)));
    batch.forEach((date, j) => {
      const rates = days[j];
      if (!rates) return;
      const rows = Object.entries(rates).filter(([c]) => KNOWN.has(c));
      if (!rows.length) return;
      db.exec('BEGIN');
      try {
        for (const [c, r] of rows) put.run(date, c, r);
        db.exec('COMMIT');
      } catch (e) {
        db.exec('ROLLBACK');
        throw e;
      }
      filled++;
    });
  }
  db.prepare('DELETE FROM fx_history WHERE date < ?').run(
    iso(now.getTime() - KEEP_DAYS * 86_400_000),
  );
  return filled;
}

/** 한 통화의 기록 (오래된 날부터, 최근 days일) — 1단위당 원화 */
export function fxHistory(
  db: Db,
  currency: string,
  days = HISTORY_DAYS + 1,
): { date: string; rate: number }[] {
  const rows = db
    .prepare('SELECT date, rate FROM fx_history WHERE currency = ? ORDER BY date DESC LIMIT ?')
    .all(currency, days) as { date: string; rate: number }[];
  return rows.reverse();
}

/** 시작할 때와 6시간마다 빠진 날 채우기 (한 번에 하나만 돈다) */
export function scheduleFxHistory(db: Db, log: (msg: string) => void): () => void {
  let running = false;
  const tick = async () => {
    if (running) return;
    running = true;
    try {
      const n = await fillFxHistory(db);
      if (n) log(`보조 환율 기록 ${n}일 채움`);
    } catch (e) {
      log(`보조 환율 기록 실패: ${String(e)}`);
    } finally {
      running = false;
    }
  };
  void tick();
  const id = setInterval(() => void tick(), 6 * 3_600_000);
  return () => clearInterval(id);
}
