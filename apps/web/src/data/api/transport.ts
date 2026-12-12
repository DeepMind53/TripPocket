import type { FerrySailing, TrainRun } from '@trippocket/shared';
import { api } from './client';

/**
 * 국내 교통 운행 상태 (실험실 "열차 운행 정보"·"여객선 운항 상태") — 홈 서버 routes/transport.ts.
 * 같은 질문은 5분 동안 기기 메모리 값을 쓴다 (서버도 따로 보관). 저장하지 않는다
 */
const TTL = 5 * 60_000;
const memo = new Map<string, { at: number; value: Promise<unknown> }>();

function once<T>(key: string, get: () => Promise<T>): Promise<T> {
  const hit = memo.get(key);
  if (hit && Date.now() - hit.at < TTL) return hit.value as Promise<T>;
  const value = get();
  if (memo.size > 100) memo.clear();
  memo.set(key, { at: Date.now(), value });
  return value;
}

/** 열차 번호 + 날짜만 보낸다. 실패·없음은 null */
export const getTrainRun = (no: string, date: string): Promise<TrainRun | null> =>
  once(`train|${no}|${date}`, async () => {
    const r = await api<{ run: TrainRun | null }>(
      `/api/transport/train/${encodeURIComponent(no)}?date=${date}`,
    );
    if (!r.ok) memo.delete(`train|${no}|${date}`);
    return r.ok ? r.data.run : null;
  });

/** 예약·일정 글(제목·출발지·도착지)과 시각 — 홈 서버에서만 맞추고 밖으로는 날짜만 나간다 */
export const getFerry = (date: string, text: string, time?: string): Promise<FerrySailing[]> => {
  const key = `ferry|${date}|${text}|${time ?? ''}`;
  return once(key, async () => {
    const q = new URLSearchParams({ date, q: text, ...(time ? { time } : {}) });
    const r = await api<{ sailings: FerrySailing[] }>(`/api/transport/ferry?${q}`);
    if (!r.ok) memo.delete(key);
    return r.ok ? r.data.sailings : [];
  });
};

/** 테스트용 */
export const resetTransportMemo = (): void => memo.clear();
