import { create } from 'zustand';

/** 설치 상태·기기 판별 (app/pwa.ts에서 옮김 — 기능 화면이 app을 import 하지 않게, 2026-12-16 점검 M3) */

/** 설치 프롬프트(안드로이드 크롬)를 잡아 두었다가 설치 안내에서 쓴다 */
export interface InstallPromptEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

export const useInstall = create<{ prompt: InstallPromptEvent | null; installed: boolean }>(() => ({
  prompt: null,
  installed: isStandalone(),
}));

export function isStandalone(): boolean {
  return (
    window.matchMedia?.('(display-mode: standalone)').matches ||
    (navigator as { standalone?: boolean }).standalone === true
  );
}

export type Platform = 'ios' | 'android' | 'other';
export function platform(ua = navigator.userAgent): Platform {
  if (/iPhone|iPad|iPod/i.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1))
    return 'ios';
  if (/Android/i.test(ua)) return 'android';
  return 'other';
}

/** 카톡·인스타·네이버 앱 등 앱 안 브라우저 — 저장 공간이 따로라 데이터가 사라질 수 있다 (docs/06 §2) */
export function inAppBrowser(ua = navigator.userAgent): 'kakao' | 'other' | null {
  if (/KAKAOTALK/i.test(ua)) return 'kakao';
  if (/Instagram|FBAN|FBAV|Line\/|NAVER\(inapp|DaumApps|Whale\/.*inapp|everytimeApp/i.test(ua))
    return 'other';
  return null;
}

export async function promptInstall(): Promise<boolean> {
  const e = useInstall.getState().prompt;
  if (!e) return false;
  await e.prompt();
  const { outcome } = await e.userChoice;
  useInstall.setState({ prompt: null, installed: outcome === 'accepted' });
  return outcome === 'accepted';
}
