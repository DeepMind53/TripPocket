/**
 * "소리가 안 들려요" 안내를 어느 기기·브라우저 기준으로 보여 줄지 (2026-11-30 사용자 요청).
 * 갤럭시 크롬에서 사이트 소리가 차단돼 있어 재생은 되는데 들리지 않았다 — 웹은 그 설정을 읽거나 풀 수 없어서 안내만 한다
 */
export type SoundHelpKind =
  | 'ios' // 아이폰·아이패드 (사파리·크롬 등 모두 같은 엔진)
  | 'androidChrome'
  | 'samsung' // 삼성 인터넷
  | 'androidOther'
  | 'inApp' // 카카오톡·네이버·인스타그램 등 앱 안 브라우저
  | 'desktopChrome' // PC 크롬·엣지·웨일 (크롬 계열)
  | 'desktopOther';

/** 안내 단계 수 (i18n `phrases.soundHelp.<kind>.s1..sN`) */
export const SOUND_HELP_STEPS: Record<SoundHelpKind, number> = {
  ios: 3,
  androidChrome: 5,
  samsung: 4,
  androidOther: 3,
  inApp: 3,
  desktopChrome: 2,
  desktopOther: 2,
};

const IN_APP = /KAKAOTALK|NAVER\(inapp|Instagram|FBAN|FBAV|Line\/|DaumApps|everytimeApp|; wv\)/i;

export function soundHelpKind(ua: string, maxTouchPoints = 0): SoundHelpKind {
  // 아이패드는 데스크톱 맥으로 알리기도 한다 — 터치가 되면 아이패드
  const ios = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && maxTouchPoints > 1);
  if (IN_APP.test(ua)) return 'inApp';
  if (ios) return 'ios';
  if (/Android/i.test(ua)) {
    if (/SamsungBrowser/.test(ua)) return 'samsung';
    // 크롬 계열이지만 크롬이 아닌 것(엣지·웨일·오페라·파이어폭스 등)은 일반 안내
    if (/Chrome\//.test(ua) && !/EdgA|Whale|OPR|Firefox|YaBrowser|DuckDuckGo/.test(ua))
      return 'androidChrome';
    return 'androidOther';
  }
  if (/Chrome\//.test(ua) && !/Firefox/.test(ua)) return 'desktopChrome';
  return 'desktopOther';
}
