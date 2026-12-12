import { api } from '../api/client';
import { settingsRepo } from '../repositories/settingsRepo';

/**
 * 질병관리청 검역감염병 지정 나라 (실험실 "quarantineRegion", 2026-12-12).
 * 나라 코드만 서버로 보낸다. 받은 목록은 기기에 저장해 오프라인에서도 보여 준다 (하루 지나면 다시 받음)
 */
export interface QuarantineDisease {
  name: string;
  since: string;
}

const DAY = 86_400_000;

interface Cached {
  fetchedAt: number;
  value: QuarantineDisease[];
}

const isDisease = (v: unknown): v is QuarantineDisease =>
  typeof v === 'object' &&
  v !== null &&
  typeof (v as { name?: unknown }).name === 'string' &&
  typeof (v as { since?: unknown }).since === 'string';

/** 한 나라의 검역감염병. 서버 실패·오프라인이면 저장해 둔 값, 그것도 없으면 빈 목록 */
export async function getQuarantine(cc: string): Promise<QuarantineDisease[]> {
  const key = `quarantine1:${cc}`;
  const hit = await settingsRepo.get<Cached | null>(key, null);
  if (hit && Date.now() - hit.fetchedAt < DAY) return hit.value;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return hit?.value ?? [];
  const r = await api<{ diseases?: unknown }>(`/api/info/quarantine/${cc}`);
  if (!r.ok || !Array.isArray(r.data.diseases)) return hit?.value ?? [];
  const value = r.data.diseases.filter(isDisease);
  await settingsRepo.set(key, { fetchedAt: Date.now(), value } satisfies Cached);
  return value;
}
