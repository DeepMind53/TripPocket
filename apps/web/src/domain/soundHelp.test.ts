import ko from '../i18n/ko.json';
import { SOUND_HELP_STEPS, soundHelpKind, type SoundHelpKind } from './soundHelp';

const UA = {
  galaxyChrome:
    'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Mobile Safari/537.36',
  samsung:
    'Mozilla/5.0 (Linux; Android 14; SM-S921N) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/26.0 Chrome/122.0.0.0 Mobile Safari/537.36',
  edgeAndroid:
    'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Mobile Safari/537.36 EdgA/130.0.0.0',
  iphoneSafari:
    'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1',
  iphoneChrome:
    'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/130.0.0.0 Mobile/15E148 Safari/604.1',
  ipad: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15',
  kakao:
    'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 KAKAOTALK 10.9.0',
  pcChrome:
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36',
  pcFirefox: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:132.0) Gecko/20100101 Firefox/132.0',
};

describe('소리 안내 기기·브라우저 고르기 (2026-11-30)', () => {
  it.each<[keyof typeof UA, SoundHelpKind, number?]>([
    ['galaxyChrome', 'androidChrome'],
    ['samsung', 'samsung'],
    ['edgeAndroid', 'androidOther'],
    ['iphoneSafari', 'ios'],
    ['iphoneChrome', 'ios'],
    ['ipad', 'ios', 5],
    ['kakao', 'inApp'],
    ['pcChrome', 'desktopChrome'],
    ['pcFirefox', 'desktopOther'],
  ])('%s → %s', (ua, want, touch) => {
    expect(soundHelpKind(UA[ua], touch ?? 0)).toBe(want);
  });

  it('터치 없는 맥은 PC', () => {
    expect(soundHelpKind(UA.ipad, 0)).toBe('desktopOther');
  });

  it('모든 안내 단계 문구가 있다', () => {
    const help = ko.phrases.soundHelp as unknown as Record<string, Record<string, string>>;
    for (const [kind, n] of Object.entries(SOUND_HELP_STEPS)) {
      expect(help[kind]?.name, kind).toBeTruthy();
      for (let i = 1; i <= n; i++) expect(help[kind]?.[`s${i}`], `${kind} s${i}`).toBeTruthy();
      expect(help[kind]?.[`s${n + 1}`], `${kind} 남는 단계`).toBeUndefined();
    }
  });
});
