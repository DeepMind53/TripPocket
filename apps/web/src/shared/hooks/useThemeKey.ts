import { useSyncExternalStore } from 'react';

/**
 * 지금 화면 테마를 나타내는 글자 — 직접 고른 테마(<html data-theme>)와 시스템 다크 설정.
 * 색을 그림판에 한 번 풀어 두는 곳이 테마가 바뀌면 다시 그리도록 (2026-12-16 점검 F12)
 */
function subscribe(onChange: () => void): () => void {
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  const media = window.matchMedia?.('(prefers-color-scheme: dark)');
  media?.addEventListener?.('change', onChange);
  return () => {
    observer.disconnect();
    media?.removeEventListener?.('change', onChange);
  };
}

function snapshot(): string {
  const dark = window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false;
  return `${document.documentElement.dataset.theme ?? 'system'}|${dark ? 'dark' : 'light'}`;
}

export function useThemeKey(): string {
  return useSyncExternalStore(subscribe, snapshot, () => 'system|light');
}
