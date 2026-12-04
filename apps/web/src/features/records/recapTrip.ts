import { diffDays, todayIn, type Trip } from '@trippocket/shared';

/** 회고 카드를 닫은 여행 (이 기기에만) */
const CLOSED = 'tp-recap-closed';
const closedIds = (): string[] => {
  try {
    const v: unknown = JSON.parse(localStorage.getItem(CLOSED) ?? '[]');
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
};

/** 귀국 다음 날부터 3일 안이면 회고 카드를 보여 줄 여행 (닫은 것 빼고) */
export function recapTrip(trips: readonly Trip[], now = new Date()): Trip | undefined {
  const closed = new Set(closedIds());
  return trips.find((tr) => {
    const since = diffDays(tr.endDate, todayIn(tr.timezone, now));
    return since >= 1 && since <= 3 && !closed.has(tr.id);
  });
}

/** 닫으면 그 여행은 다시 보이지 않는다 */
export function closeRecap(tripId: string): void {
  try {
    localStorage.setItem(CLOSED, JSON.stringify([...closedIds(), tripId].slice(-50)));
  } catch {
    // 못 적으면 이번 화면에서만 닫힘
  }
}
