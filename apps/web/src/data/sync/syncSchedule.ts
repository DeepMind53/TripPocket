/**
 * 주기 동기화 간격 (docs/35 A4, 2026-12-04 사용자 결정)
 * - 연속으로 실패하면 30초 → 1분 → 2분 → 4분 → 8분 → 최대 10분 (홈 PC가 꺼져 있을 때 배터리·요청 아끼기). 한 번 성공하면 다시 30초
 * - 쓰지 않을 때는 멈춘다: 화면이 가려졌거나 3분 동안 만지지 않으면 주기 동기화를 쉬고, 다시 만지면 바로 한 번
 * - 고친 직후·온라인 복귀·화면 복귀 동기화는 이 간격과 상관없이 바로 (syncTriggers)
 */
export const BASE_MS = 30_000;
export const MAX_MS = 10 * 60_000;
export const IDLE_MS = 3 * 60_000;

/** 연속 실패 횟수에 따른 다음 주기 */
export function periodicDelay(failures: number): number {
  return Math.min(BASE_MS * 2 ** Math.max(0, Math.min(failures, 10)), MAX_MS);
}

/** 쉬는 중인가 (화면이 가려졌거나 마지막으로 만진 지 3분이 넘음) */
export function isResting(visible: boolean, lastActiveAt: number, now: number): boolean {
  return !visible || now - lastActiveAt > IDLE_MS;
}
