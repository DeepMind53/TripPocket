import { addDays } from '@trippocket/shared';
import { FRANKFURTER_CODES, parseFxSeries, type FxYearPoint } from '../../domain/fxYearRange';
import { api } from '../api/client';
import { externalAllowed, reportExternal } from '../api/usage';
import { settingsRepo } from '../repositories/settingsRepo';

/**
 * 실험실 "1년 중 지금 환율" (fxYearRange, 2026-12-15): 지난 1년 원화 환율
 * (Frankfurter = 유럽중앙은행 기준, 무료·키 없음). 하루 한 번만 받아 기기에 저장한다.
 * 보내는 것은 통화 코드와 날짜뿐. Frankfurter에 없는 통화(대만달러·베트남 동 등)는 홈 서버가
 * 날마다 쌓는 보조 환율 기록 (2026-12-15 사용자 요청, server services/fxHistory.ts)
 */
const TTL = 86_400_000;

interface Cached {
  fetchedAt: number;
  value: FxYearPoint[];
}

export async function getFxYear(code: string, unit: number): Promise<FxYearPoint[] | null> {
  const ecb = FRANKFURTER_CODES.has(code);
  const key = `fxYear1:${code}:${unit}`;
  const hit = await settingsRepo.get<Cached | null>(key, null);
  if (hit && Date.now() - hit.fetchedAt < TTL) return hit.value;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return hit?.value ?? null;
  try {
    let value: FxYearPoint[];
    if (ecb) {
      if (!(await externalAllowed('frankfurter'))) return hit?.value ?? null;
      reportExternal('frankfurter');
      const start = addDays(new Date().toISOString().slice(0, 10), -365);
      const res = await fetch(
        `https://api.frankfurter.dev/v1/${start}..?base=KRW&symbols=${encodeURIComponent(code)}`,
      );
      if (!res.ok) return hit?.value ?? null;
      value = parseFxSeries(await res.json(), code, unit);
    } else {
      const r = await api<{ days: FxYearPoint[] }>(`/api/labs/fx-year/${encodeURIComponent(code)}`);
      if (!r.ok) return hit?.value ?? null;
      value = (r.data.days ?? []).map((d) => ({ date: d.date, rate: d.rate * unit }));
    }
    if (value.length === 0) return hit?.value ?? null;
    await settingsRepo.set(key, { fetchedAt: Date.now(), value } satisfies Cached);
    return value;
  } catch {
    return hit?.value ?? null;
  }
}
