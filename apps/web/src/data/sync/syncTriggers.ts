import { liveQuery } from 'dexie';
import { finishLogout, refreshMe, useAuth } from '../authStore';
import { needsAccountChoice, pendingCount, syncNow, useSync } from './syncEngine';
import { isResting, periodicDelay } from './syncSchedule';

/**
 * 동기화 시점 (docs/09 §6.3): 앱 시작, 온라인 복귀, 화면 복귀, 고친 뒤 3초, 그리고 앱을 쓰는 동안 주기적으로.
 * 주기는 실패하면 늘어나고(최대 10분), 화면이 가려졌거나 3분 동안 만지지 않으면 쉰다 — 다시 만지면 바로 한 번 (docs/35 A4).
 * 로그인하지 않았으면 아무것도 하지 않는다
 */
export function startSync(): void {
  let debounce: number | undefined;
  const soon = (ms: number) => {
    window.clearTimeout(debounce);
    debounce = window.setTimeout(() => void run(), ms);
  };
  // 오프라인(또는 서버가 꺼진 채)으로 열었으면 로그인 상태부터 다시 확인 — "로그인됨"이 되면 아래 구독이 동기화한다.
  // 없으면 다시 연결돼도 그 실행 동안 동기화가 돌아오지 않는다 (2026-12-16 점검 F01)
  let checking: Promise<void> | null = null;
  const run = (): Promise<void> => {
    const { status } = useAuth.getState();
    // 오프라인에서 한 로그아웃은 다시 로그인하기 전에 마저 보낸다 — 늦으면 새 로그인을 끊는다
    if (status === 'anon') return finishLogout().then(() => undefined);
    if (status !== 'offline') return syncNow();
    checking ??= refreshMe()
      .catch(() => undefined)
      .finally(() => (checking = null));
    return checking;
  };

  // 로그인 상태가 "로그인됨"이 되면: 첫 로그인이면 묻고, 아니면 바로 동기화
  useAuth.subscribe((s, prev) => {
    if (s.status === 'user' && s.me && prev.status !== 'user') {
      const userId = s.me.id;
      void needsAccountChoice(userId)
        .then((ask) => {
          if (ask) useSync.setState({ choiceFor: userId });
          else void syncNow();
        })
        // 기기 DB를 못 읽으면 이번에는 넘어간다 (다음 시점에 다시)
        .catch(() => undefined);
    }
  });
  void refreshMe();

  // 주기 동기화: 연속 실패 횟수만큼 간격을 늘리고, 쓰지 않는 동안은 멈춘다
  let failures = 0;
  let lastActiveAt = Date.now();
  let resting = false;
  let periodic: number | undefined;
  const visible = () => document.visibilityState === 'visible';
  const schedule = () => {
    window.clearTimeout(periodic);
    periodic = window.setTimeout(tick, periodicDelay(failures));
  };
  const tick = () => {
    if (isResting(visible(), lastActiveAt, Date.now())) {
      resting = true; // 다시 만질 때까지 쉰다
      return;
    }
    void run().finally(schedule);
  };
  const wake = () => {
    lastActiveAt = Date.now();
    if (!resting) return;
    resting = false;
    soon(500);
    schedule();
  };
  useSync.subscribe((s, prev) => {
    if (prev.state !== 'syncing' || s.state === 'syncing') return;
    failures = s.state === 'idle' ? 0 : failures + 1;
  });
  for (const type of ['pointerdown', 'keydown', 'wheel', 'touchstart'] as const)
    window.addEventListener(type, wake, { passive: true, capture: true });
  window.addEventListener('scroll', wake, { passive: true, capture: true });

  window.addEventListener('online', () => {
    failures = 0;
    soon(500);
    wake();
  });
  // 푸시 알림이 오면 서비스 워커가 알려 준다 → 바로 한 번 (참여 요청 창, 2026-12-16)
  navigator.serviceWorker?.addEventListener('message', (e: MessageEvent) => {
    if (e.data !== 'SYNC_NOW') return;
    soon(300);
    wake();
  });
  document.addEventListener('visibilitychange', () => {
    if (!visible()) return;
    soon(500);
    wake();
  });
  schedule();

  // 기기에서 고친 것이 생기면 3초 뒤 올림
  liveQuery(pendingCount).subscribe({
    next: (n) => {
      useSync.setState({ pending: n });
      if (n > 0 && !useSync.getState().choiceFor) soon(3000);
    },
    // 세기 실패(기기 DB 오류)는 조용히 넘어간다 — 동기화는 30초 주기·화면 복귀로 계속 돈다
    error: () => undefined,
  });
}
