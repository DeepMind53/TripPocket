import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { updateSettings } from '../../data/settingsStore';
import { NearPicks } from '../itinerary/NearPicks';
import { wishesNear, withoutSelf } from '../../domain/nearPicks';
import { TourNearSample, WikiNearSample } from './samples/NearSamples';

/** 실험실 "근처 관광공사 추천"·"근처 명소 (위키백과)" (2026-12-14) */
let calls: { url: string; body: unknown }[] = [];
let reply: unknown = {};
beforeEach(() => {
  localStorage.clear();
  calls = [];
  vi.stubGlobal('fetch', async (u: string, init?: RequestInit) => {
    calls.push({ url: String(u), body: JSON.parse(String(init?.body ?? 'null')) as unknown });
    return Response.json(reply);
  });
});
afterEach(() => {
  updateSettings({ nearbyWish: false });
  vi.unstubAllGlobals();
});

const at = { lat: 37.57961, lng: 126.97702 };

it('그 장소 자신(같은 이름·30m 안)은 뺀다', () => {
  const p = (title: string, meters: number) =>
    ({ title, meters, kind: 'spot', lat: 0, lng: 0 }) as const;
  expect(
    withoutSelf(
      [p('경복궁', 400), p('경 복궁', 300), p('광화문', 10), p('민속박물관', 250)],
      '경복궁',
    ).map((x) => x.title),
  ).toEqual(['민속박물관']);
});

it('국내: 꺼져 있으면 없음, 켜면 누를 때만 좌표(약 100m)를 본문으로 보내고 종류마다, 누르면 지도', async () => {
  const user = userEvent.setup();
  const onOpen = vi.fn();
  reply = {
    picks: [
      { title: '경복궁', kind: 'spot', meters: 5, lat: 37.58, lng: 126.977 },
      {
        title: '국립민속박물관',
        kind: 'spot',
        meters: 251,
        lat: 37.5817,
        lng: 126.9789,
        address: '삼청로 37',
      },
      { title: '토속촌', kind: 'food', meters: 520, lat: 37.578, lng: 126.971 },
    ],
  };
  const props = { countryCode: 'KR', coords: at, placeName: '경복궁', onOpen };
  const { rerender } = render(<NearPicks {...props} />);
  expect(screen.queryByRole('button')).toBeNull();
  updateSettings({ nearbyWish: true });
  rerender(<NearPicks {...props} />);
  expect(calls).toEqual([]);
  await user.click(screen.getByRole('button', { name: '근처 추천 보기' }));
  expect(await screen.findByText('관광지')).toBeInTheDocument();
  expect(screen.getByText('맛집')).toBeInTheDocument();
  expect(screen.queryByText('경복궁')).toBeNull();
  expect(calls).toEqual([{ url: '/api/labs/tour-near', body: { lat: 37.58, lng: 126.977 } }]);
  await user.click(screen.getByRole('button', { name: /국립민속박물관/ }));
  expect(onOpen).toHaveBeenCalledWith(expect.objectContaining({ title: '국립민속박물관' }));
  expect(screen.getByText('한국관광공사 자료')).toBeInTheDocument();
});

it('해외: 위키백과 문서 링크', async () => {
  const user = userEvent.setup();
  updateSettings({ nearbyWish: true });
  const props = {
    countryCode: 'FR',
    coords: { lat: 48.8584, lng: 2.2945 },
    placeName: '에펠탑',
    onOpen: () => {},
  };
  render(<NearPicks {...props} />);
  reply = {
    picks: [
      {
        title: '이에나교',
        kind: 'wiki',
        meters: 279,
        lat: 48.86,
        lng: 2.29,
        url: 'https://ko.m.wikipedia.org/wiki/%EC%9D%B4%EC%97%90%EB%82%98%EA%B5%90',
      },
    ],
  };
  await user.click(screen.getByRole('button', { name: '근처 추천 보기' }));
  expect(await screen.findByRole('link', { name: /이에나교/ })).toHaveAttribute(
    'href',
    'https://ko.m.wikipedia.org/wiki/%EC%9D%B4%EC%97%90%EB%82%98%EA%B5%90',
  );
  expect(calls[0]!.url).toBe('/api/labs/wiki-near');
});

it('실패하면 다시 누르라고, 없으면 없다고', async () => {
  const user = userEvent.setup();
  updateSettings({ nearbyWish: true });
  vi.stubGlobal('fetch', async () => new Response('', { status: 503 }));
  render(<NearPicks countryCode="KR" coords={at} placeName="x" onOpen={() => {}} />);
  await user.click(screen.getByRole('button', { name: '근처 추천 보기' }));
  expect(await screen.findByText(/근처 정보를 받지 못했어요/)).toBeInTheDocument();
});

it('가고 싶은 곳: 1km 안, 날짜 없는 것만, 자기 자신 빼고 가까운 순', () => {
  const w = (id: string, lat: number, date: string | null = null) => ({
    id,
    title: id,
    date,
    place: { name: id, coords: { lat, lng: 126.977 } },
  });
  const list = wishesNear({ id: 'me' }, { lat: 37.58, lng: 126.977 }, [
    w('me', 37.58),
    w('far', 37.6),
    w('b', 37.585),
    w('a', 37.581),
    w('dated', 37.581, '2026-12-01'),
  ]);
  expect(list.map((x) => x.title)).toEqual(['a', 'b']);
});

it('가고 싶은 곳은 누르기 전에 바로, 누르면 지도', async () => {
  const user = userEvent.setup();
  updateSettings({ nearbyWish: true });
  const onOpen = vi.fn();
  const wish = { title: '통인시장', kind: 'wish', meters: 640, lat: 37.58, lng: 126.97 } as const;
  render(
    <NearPicks countryCode="KR" coords={at} placeName="경복궁" wishes={[wish]} onOpen={onOpen} />,
  );
  expect(screen.getByText('가고 싶은 곳')).toBeInTheDocument();
  await user.click(screen.getByRole('button', { name: /통인시장/ }));
  expect(onOpen).toHaveBeenCalledWith(wish);
  expect(calls).toEqual([]);
});

it('[샘플]: 경복궁 근처·에펠탑 근처', () => {
  render(
    <>
      <TourNearSample />
      <WikiNearSample />
    </>,
  );
  expect(screen.getByText('경복궁 근처')).toBeInTheDocument();
  expect(screen.getByText('에펠탑 근처')).toBeInTheDocument();
  expect(screen.getByText('이에나교')).toBeInTheDocument();
});
