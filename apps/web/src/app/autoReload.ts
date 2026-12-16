/** 마지막 자동 새로고침 시각 (이 탭 안에서만) */
const RELOAD_KEY = 'tp-error-reload';
const RELOAD_GAP_MS = 60_000;

/**
 * 한 번만 저절로 새로고침해도 되는지 — 새 배포 뒤 옛 화면 조각을 못 받는 경우가 대부분이라
 * 한 번 다시 열면 풀린다. 1분 안에 또 나면 멈추고 화면을 보여 준다 (무한 새로고침 방지)
 */
export function shouldAutoReload(now: number, storage: Pick<Storage, 'getItem' | 'setItem'>) {
  try {
    const last = Number(storage.getItem(RELOAD_KEY) ?? 0);
    if (now - last < RELOAD_GAP_MS) return false;
    storage.setItem(RELOAD_KEY, String(now));
    return true;
  } catch {
    return false;
  }
}
