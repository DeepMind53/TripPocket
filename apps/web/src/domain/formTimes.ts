/**
 * 일정 입력 시트의 시각 도우미 (실험실 5차 2026-12-24): 시각 맞춰 끼워 넣기 · 머무는 시간 칩
 */

interface Placed {
  startTime?: string | undefined;
  planId?: string | undefined;
}

/**
 * 새 일정(시작 시각 있음)을 넣을 자리: 같은 플랜에서 시작 시각이 더 늦은 첫 일정 바로 앞.
 * 시각 없는 일정은 건너뛰고 제자리에 둔다. 더 늦은 일정이 없으면 undefined (맨 뒤)
 * @param day 그날 모든 일정 (정렬 키 순, 다른 플랜 포함 — 저장소의 자리 번호와 같게)
 */
export function timeInsertIndex(
  day: readonly Placed[],
  startTime: string,
  planId?: string | undefined,
): number | undefined {
  if (!startTime) return undefined;
  const at = day.findIndex(
    (i) => (i.planId ?? undefined) === planId && !!i.startTime && i.startTime > startTime,
  );
  return at < 0 ? undefined : at;
}

/** "HH:mm" + 분 — 24:00을 넘으면 23:59 */
export function plusMinutes(time: string, minutes: number): string {
  const m = Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5)) + minutes;
  const v = Math.min(23 * 60 + 59, Math.max(0, m));
  return `${String(Math.floor(v / 60)).padStart(2, '0')}:${String(v % 60).padStart(2, '0')}`;
}
