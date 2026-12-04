import { useState, useSyncExternalStore } from 'react';

// 앱 전체가 시계 하나를 함께 쓴다 (docs/35 A9: 여행 카드마다 타이머를 따로 돌리지 않게)
let current = new Date();
let timer = 0;
const listeners = new Set<() => void>();
const tick = () => {
  current = new Date();
  for (const l of listeners) l();
  window.clearTimeout(timer);
  // 다음 분 00초 조금 뒤에
  timer = window.setTimeout(tick, 60_000 - (current.getTime() % 60_000) + 50);
};
const back = () => {
  if (document.visibilityState === 'visible') tick();
};
function subscribe(listener: () => void): () => void {
  if (listeners.size === 0) {
    current = new Date();
    timer = window.setTimeout(tick, 60_000 - (Date.now() % 60_000) + 50);
    document.addEventListener('visibilitychange', back);
    window.addEventListener('focus', back);
    window.addEventListener('pageshow', back);
  }
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
    if (listeners.size > 0) return;
    window.clearTimeout(timer);
    document.removeEventListener('visibilitychange', back);
    window.removeEventListener('focus', back);
    window.removeEventListener('pageshow', back);
  };
}
const noSubscribe = () => () => {};

/**
 * 켜져 있으면 분이 바뀔 때마다 바뀌는 지금 시각 (여행 모드 현지 시각 등).
 * 2026-11-13 사용자 요청 "누른 시각에서 멈춰 있다": 연 시점부터 60초마다가 아니라 실제 분 경계(00초)에 맞춰 바꾸고,
 * 화면을 껐다 켜거나 다른 앱에서 돌아오면(백그라운드에서는 타이머가 멈춘다) 바로 다시 맞춘다.
 * 꺼져 있으면 처음 그린 시각에 멈춘다
 */
export function useMinuteClock(enabled: boolean): Date {
  const [frozen] = useState(() => new Date());
  return useSyncExternalStore(enabled ? subscribe : noSubscribe, () =>
    enabled ? current : frozen,
  );
}

/** 시간대별 시각 형식기 (만들기가 비싸 한 번만, 알 수 없는 시간대는 null) */
const formats = new Map<string, Intl.DateTimeFormat | null>();

/** 그 시간대의 지금 "HH:MM" (24시간). 알 수 없는 시간대면 null */
export function timeIn(timezone: string, now: Date): string | null {
  let f = formats.get(timezone);
  if (f === undefined) {
    try {
      f = new Intl.DateTimeFormat('en-GB', {
        hour: '2-digit',
        minute: '2-digit',
        hourCycle: 'h23',
        timeZone: timezone,
      });
    } catch {
      f = null;
    }
    formats.set(timezone, f);
  }
  return f ? f.format(now) : null;
}
