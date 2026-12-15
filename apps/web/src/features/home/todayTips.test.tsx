import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ItineraryItem, Trip } from '@trippocket/shared';
import { updateSettings } from '../../data/settingsStore';
import { ShorterOrderHint } from '../itinerary/ShorterOrderHint';
import { SpeakButton } from '../phrases/SpeakButton';
import { phraseAudioUrl } from '../../domain/phraseAudio';
import { TodayTips } from './TodayTips';
import { useToastStore } from '../../shared/ui/toastStore';

const OFF = { bestWalkTime: false, daylightLeft: false, shorterOrder: false };
// 아래 기기 읽기 시험은 음성 파일을 못 튼 경우 (jsdom은 소리를 틀지 못한다)
beforeEach(() => {
  vi.spyOn(HTMLMediaElement.prototype, 'play').mockImplementation(() =>
    Promise.reject(new Error('no audio')),
  );
  vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {});
});
afterEach(() => {
  updateSettings(OFF);
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

it('소리로 듣기: 안 받았으면 누른 그 순간 바로 틀고 그 말 소리를 뒤에서 받아 저장, 다음부터는 저장본으로 (2026-11-26)', async () => {
  const url = phraseAudioUrl('ja', 'こんにちは、テスト');
  const file = url.slice('/phrases/'.length);
  const played: string[] = [];
  vi.spyOn(HTMLMediaElement.prototype, 'play').mockImplementation(function (
    this: HTMLMediaElement,
  ) {
    played.push(new URL(this.src).pathname);
    return Promise.resolve();
  });
  const fetched: string[] = [];
  vi.stubGlobal('fetch', async (u: string) => {
    fetched.push(u);
    if (u.endsWith('manifest.json'))
      return Response.json({ langs: { ja: [[file, 3]], fr: [['fr-x.mp3', 9]] } });
    return new Response(new Uint8Array([1, 2, 3]), { headers: { 'Content-Type': 'audio/mpeg' } });
  });
  const store = new Map<string, Response>();
  vi.stubGlobal('caches', {
    open: async () => ({
      keys: async () => [...store.keys()].map((k) => new Request(`http://x${k}`)),
      match: async (k: string) => store.get(k),
      put: async (k: string, r: Response) => void store.set(k, r),
    }),
  });
  const speak = vi.fn();
  vi.stubGlobal('speechSynthesis', {
    speaking: false,
    getVoices: () => [],
    cancel: () => {},
    speak,
  });
  render(<SpeakButton text="こんにちは、テスト" lang="ja" />);
  const user = userEvent.setup();
  await user.click(screen.getByRole('button', { name: '소리로 듣기' }));
  await vi.waitFor(() => expect(played).toEqual([url]));
  // 그 말(일본어)만 받았다 — 프랑스어는 받지 않는다
  expect(fetched.filter((u) => u.endsWith('.mp3'))).toEqual([url]);
  expect(store.has(url)).toBe(true);
  await user.click(screen.getByRole('button', { name: '소리로 듣기' }));
  expect(played).toEqual([url, url]);
  expect(fetched.filter((u) => u.endsWith('.mp3'))).toHaveLength(1);
  expect(speak).not.toHaveBeenCalled();
});

it('회화 소리로 듣기 (정식, 늘 켜짐): 그 말 목소리로 읽고 목소리가 없으면 안내', async () => {
  const spoken: { text: string; lang: string }[] = [];
  vi.stubGlobal(
    'SpeechSynthesisUtterance',
    class {
      lang = '';
      voice: unknown = null;
      rate = 1;
      constructor(public text: string) {}
    },
  );
  vi.stubGlobal('speechSynthesis', {
    getVoices: () => [{ lang: 'ja-JP' }, { lang: 'en-US' }],
    cancel: () => {},
    speak: (u: { text: string; lang: string }) => spoken.push({ text: u.text, lang: u.lang }),
  });
  const { rerender } = render(<SpeakButton text="ありがとう" lang="ja" />);
  const user = userEvent.setup();
  await user.click(screen.getByRole('button', { name: '소리로 듣기' }));
  expect(spoken).toEqual([{ text: 'ありがとう', lang: 'ja-JP' }]);
  // 광둥어(zh-HK) 목소리가 없으면 표준 중국어로 잘못 읽지 않고 안내만
  rerender(<SpeakButton text="唔該" lang="zh-HK" />);
  await user.click(screen.getByRole('button', { name: '소리로 듣기' }));
  expect(spoken).toHaveLength(1);
});

it('소리로 듣기: 아이폰 무음 모드에서도 들리게, 읽는 중에 다시 누르면 멈췄다가 새로 읽는다 (사용자 제보 2026-11-23)', async () => {
  const log: string[] = [];
  const session = { type: 'auto' };
  Object.defineProperty(navigator, 'audioSession', { value: session, configurable: true });
  vi.stubGlobal(
    'SpeechSynthesisUtterance',
    class {
      lang = '';
      voice: unknown = null;
      rate = 1;
      constructor(public text: string) {}
    },
  );
  let speaking = false;
  vi.stubGlobal('speechSynthesis', {
    get speaking() {
      return speaking;
    },
    pending: false,
    getVoices: () => [
      { lang: 'ja-JP', name: 'Bells', localService: true, default: false },
      { lang: 'ja-JP', name: 'Kyoko', localService: true, default: true },
    ],
    cancel: () => log.push('cancel'),
    resume: () => log.push('resume'),
    speak: (u: { voice: { name: string } }) => {
      log.push(`speak ${u.voice.name}`);
      speaking = true;
    },
  });
  render(<SpeakButton text="ありがとう" lang="ja" />);
  const user = userEvent.setup();
  await user.click(screen.getByRole('button', { name: '소리로 듣기' }));
  expect(session.type).toBe('playback');
  // 기기 기본 목소리, 누른 그 순간 바로 (멈춤 상태가 아니면 resume을 부르지 않는다 — 2026-11-24 안드로이드 제보)
  expect(log).toEqual(['speak Kyoko']);
  await user.click(screen.getByRole('button', { name: '소리로 듣기' }));
  expect(log.slice(1)).toEqual(['cancel', 'speak Kyoko']);
  delete (navigator as Navigator & { audioSession?: unknown }).audioSession;
});

it('소리로 듣기: 안드로이드 중국어 목소리 이름(cmn-TW), 고른 목소리가 실패하면 언어만으로 한 번 더 (2026-11-24)', async () => {
  type U = {
    text: string;
    lang: string;
    voice: { name: string } | null;
    onerror?: (e: { error: string }) => void;
  };
  const spoken: U[] = [];
  vi.stubGlobal(
    'SpeechSynthesisUtterance',
    class {
      lang = '';
      voice: unknown = null;
      rate = 1;
      constructor(public text: string) {}
    },
  );
  vi.stubGlobal('speechSynthesis', {
    speaking: false,
    pending: false,
    paused: false,
    getVoices: () => [{ lang: 'cmn_TW', name: 'Google 國語', localService: true, default: false }],
    cancel: () => {},
    resume: () => {},
    speak: (u: U) => spoken.push(u),
  });
  render(<SpeakButton text="謝謝" lang="zh-TW" />);
  const user = userEvent.setup();
  await user.click(screen.getByRole('button', { name: '소리로 듣기' }));
  expect(spoken[0]).toMatchObject({ lang: 'cmn-TW', voice: { name: 'Google 國語' } });
  spoken[0]!.onerror?.({ error: 'synthesis-failed' });
  expect(spoken[1]).toMatchObject({ lang: 'zh-TW', voice: null });
  spoken[1]!.onerror?.({ error: 'synthesis-failed' });
  expect(useToastStore.getState().items.at(-1)?.message).toMatch(/그 말 목소리가 없어요/);
});

const osaka = {
  id: 't1',
  title: '오사카',
  timezone: 'Asia/Tokyo',
  startDate: '2026-11-03',
  endDate: '2026-11-05',
  destinations: [{ name: '오사카', kind: 'city', countryCode: 'JP' }],
} as unknown as Trip;

it('여행 중 오늘 (설정 "일정"): 켠 것만 — 오늘의 한마디·걷기 좋은 시간·해 지기까지', () => {
  const code = Array<number>(24).fill(0);
  const temp = Array<number>(24).fill(18);
  const props = {
    trip: osaka,
    today: '2026-11-03',
    now: '15:30',
    weather: { code: 0, min: 12, max: 20, hours: { code, temp } },
    coords: { lat: 34.67, lng: 135.5 },
  };
  const { rerender, container } = render(<TodayTips {...props} />);
  expect(container).toBeEmptyDOMElement();
  updateSettings({ bestWalkTime: true, daylightLeft: true });
  rerender(<TodayTips {...props} />);
  expect(screen.getByText(/걷기 좋은 시간 15~22시/)).toBeInTheDocument();
  // 오사카 11월 일몰 약 16:55 → 1시간 남짓
  expect(screen.getByText(/해 지기까지 1시간 \d+분/)).toBeInTheDocument();
});

it('더 짧은 순서 (설정 "일정"): 바꾸지 않고 알려만', () => {
  const at = (id: string, lng: number) =>
    ({
      id,
      tripId: 't1',
      kind: 'place',
      title: id,
      date: '2026-11-03',
      place: { name: id, coords: { lat: 35, lng } },
    }) as ItineraryItem;
  const items = [at('A', 135), at('C', 135.2), at('B', 135.1)];
  const { rerender, container } = render(<ShorterOrderHint items={items} />);
  expect(container).toBeEmptyDOMElement();
  updateSettings({ shorterOrder: true });
  rerender(<ShorterOrderHint items={items} />);
  expect(screen.getByText(/순서를 바꾸면 약 [\d.]+km 짧아요/)).toHaveTextContent('A → B → C');
  // 닫으면 같은 일정에서는 다시 안 보이고, 일정이 바뀌면 다시 (2026-12-15)
  fireEvent.click(screen.getByRole('button', { name: '닫기' }));
  expect(container).toBeEmptyDOMElement();
  rerender(<ShorterOrderHint items={[...items]} />);
  expect(container).toBeEmptyDOMElement();
  const moved = [...items, at('D', 135.05)];
  rerender(<ShorterOrderHint items={moved} />);
  expect(screen.getByText(/순서를 바꾸면/)).toBeInTheDocument();
});

it('소리로 듣기: 빨리 다시 눌러 앞 재생이 끊겨도(AbortError) 앞 문장을 기기 목소리로 읽지 않는다', async () => {
  vi.spyOn(HTMLMediaElement.prototype, 'play').mockImplementation(() =>
    Promise.reject(new DOMException('interrupted', 'AbortError')),
  );
  const speak = vi.fn();
  vi.stubGlobal('speechSynthesis', {
    speaking: false,
    getVoices: () => [],
    cancel: () => {},
    speak,
  });
  render(<SpeakButton text="ありがとう、またね" lang="ja" />);
  await userEvent.setup().click(screen.getByRole('button', { name: '소리로 듣기' }));
  await new Promise((r) => setTimeout(r, 50));
  expect(speak).not.toHaveBeenCalled();
});

it('소리로 듣기: 재생이 막히면(NotAllowedError) 아무 반응 없이 끝나지 않고 기기 읽기로 (갤럭시 제보 2026-11-26)', async () => {
  vi.spyOn(HTMLMediaElement.prototype, 'play').mockImplementation(() =>
    Promise.reject(new DOMException('blocked', 'NotAllowedError')),
  );
  const spoken: string[] = [];
  vi.stubGlobal(
    'SpeechSynthesisUtterance',
    class {
      lang = '';
      voice: unknown = null;
      rate = 1;
      constructor(public text: string) {}
    },
  );
  vi.stubGlobal('speechSynthesis', {
    speaking: false,
    pending: false,
    paused: false,
    getVoices: () => [{ lang: 'ja-JP', name: 'Kyoko', localService: true, default: true }],
    cancel: () => {},
    speak: (u: { text: string }) => spoken.push(u.text),
  });
  render(<SpeakButton text="ありがとう、どうも" lang="ja" />);
  await userEvent.setup().click(screen.getByRole('button', { name: '소리로 듣기' }));
  await vi.waitFor(() => expect(spoken).toEqual(['ありがとう、どうも']));
});
