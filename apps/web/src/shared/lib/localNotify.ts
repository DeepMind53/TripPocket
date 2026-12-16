/**
 * 앱이 열려 있을 때 보내는 기기 알림 (2026-12-16 점검 F07).
 * 안드로이드 크롬은 `new Notification` 이 예외를 던져서 서비스 워커의 `showNotification` 을 먼저 쓴다.
 * 같은 tag 는 한 번만 — 다시 계산된 타이머가 같은 알림을 두 번 울리지 않게. 진동은 알림 성공과 상관없이
 */
const sent = new Set<string>();

export async function notifyLocal(title: string, body: string, tag: string): Promise<void> {
  if (sent.has(tag)) return;
  sent.add(tag);
  try {
    navigator.vibrate?.(200);
  } catch {
    // 진동을 못 하는 기기
  }
  if (typeof Notification === 'undefined' || Notification.permission !== 'granted') return;
  try {
    const reg = await navigator.serviceWorker?.getRegistration();
    if (reg) {
      await reg.showNotification(title, { body, tag });
      return;
    }
  } catch {
    // 서비스 워커가 없거나 실패 → 아래 페이지 알림
  }
  try {
    new Notification(title, { body, tag });
  } catch {
    // 알림을 띄울 수 없는 브라우저 — 진동만
  }
}

/** 테스트용 */
export function resetNotifySent(): void {
  sent.clear();
}
