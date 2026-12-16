import i18n from '../i18n';
import { useInstall, type InstallPromptEvent } from '../shared/lib/pwaEnv';
import { useToastStore } from '../shared/ui/toastStore';

/** 서비스 워커 등록 (배포 빌드에서만) + 새 버전 알림 */
export function setupPwa(): void {
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    useInstall.setState({ prompt: e as InstallPromptEvent });
  });
  window.addEventListener('appinstalled', () =>
    useInstall.setState({ installed: true, prompt: null }),
  );

  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return;
  // 업데이트를 적용할 때만 새로고침 (처음 설치 때 서비스 워커가 화면을 맡는 것은 무시)
  const hadController = navigator.serviceWorker.controller !== null;
  let reloading = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (reloading || !hadController) return;
    reloading = true;
    window.location.reload();
  });
  // 오프라인·저장 공간 부족 등으로 등록·확인이 실패해도 처리 안 된 거절로 남기지 않는다 (다음 실행에서 다시)
  void navigator.serviceWorker
    .register('/sw.js')
    .then((reg) => {
      const offer = (worker: ServiceWorker) => {
        // 처음 설치(이전 버전 없음)면 알릴 필요 없음
        if (!navigator.serviceWorker.controller) return;
        useToastStore.getState().show({
          message: i18n.t('pwa.updateReady'),
          action: {
            label: i18n.t('pwa.update'),
            onAction: () => worker.postMessage('SKIP_WAITING'),
          },
          duration: 10 * 60_000,
          // 하단 탭 바로 위에 고정 (2026-11-26 사용자 요청 — 처음 뜬 높이에 남아 엉뚱한 자리에 보였다)
          pinned: true,
        });
      };
      if (reg.waiting) offer(reg.waiting);
      reg.addEventListener('updatefound', () => {
        const worker = reg.installing;
        worker?.addEventListener('statechange', () => {
          if (worker.state === 'installed') offer(worker);
        });
      });
      // 앱을 오래 켜 두어도 새 버전을 확인 (1시간마다)
      setInterval(() => void reg.update().catch(() => {}), 3_600_000);
    })
    .catch(() => {});
}
