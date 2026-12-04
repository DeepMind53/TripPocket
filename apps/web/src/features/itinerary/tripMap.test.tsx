import type { ItineraryItem, Trip } from '@trippocket/shared';
import { resetUsageFlags } from '../../data/api/usage';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import type * as Maps from '../../shared/maps';
import type { MapHandle, MapMarker } from '../../shared/maps';

// 실제 지도 SDK 대신 흉내 낸 지도
const calls: {
  markers: MapMarker[];
  paths: number;
  click?: (id: string) => void;
  panned?: { lat: number; lng: number };
  mounts: number;
} = {
  markers: [],
  paths: 0,
  mounts: 0,
};
vi.mock('../../shared/maps', async (orig) => {
  const real = await orig<typeof Maps>();
  return {
    ...real,
    MAP_KEYS: { google: 'g-key', naver: undefined, kakao: undefined },
    chooseProvider: (d: boolean, pref?: 'naver' | 'kakao') =>
      real.chooseProvider(d, pref, { google: 'g-key', naver: undefined, kakao: undefined }),
    mountMap: async (): Promise<MapHandle> => (
      calls.mounts++,
      {
        setMarkers: (m) => void (calls.markers = [...m]),
        drawPaths: (p) => void (calls.paths = p.filter((x) => x.points.length > 1).length),
        fitBounds: () => {},
        panTo: (p) => void (calls.panned = p),
        resize: () => {},
        onMarkerClick: (cb) => void (calls.click = cb),
        destroy: () => {},
      }
    ),
  };
});
const { TripMap } = await import('./TripMap');

const T = '2026-10-23T00:00:00.000Z';
const trip = {
  id: 't',
  title: '도쿄',
  destinations: [
    { name: '도쿄', kind: 'city', countryCode: 'JP', coords: { lat: 35.68, lng: 139.69 } },
  ],
  startDate: '2026-11-01',
  endDate: '2026-11-02',
  timezone: 'Asia/Tokyo',
  cover: {},
  createdAt: T,
  updatedAt: T,
} as Trip;
const item = (
  id: string,
  date: string | null,
  order: string,
  coords?: { lat: number; lng: number },
) =>
  ({
    id,
    tripId: 't',
    date,
    order,
    kind: 'place',
    title: id,
    place: coords ? { coords } : undefined,
    createdAt: T,
    updatedAt: T,
  }) as ItineraryItem;

describe('일정 지도', () => {
  it('국내 지도 매번 묻기: 고르기 전에는 지도를 안 불러오고, 고르면 이번 접속 동안 다시 묻지 않는다', async () => {
    const { updateSettings } = await import('../../data/settingsStore');
    const { resetDomesticMapChoice } = await import('../../data/mapChoice');
    resetDomesticMapChoice();
    updateSettings({ domesticMap: 'ask' });
    const seoul = {
      ...trip,
      timezone: 'Asia/Seoul',
      destinations: [{ name: '서울', kind: 'city', countryCode: 'KR' }],
    } as Trip;
    const props = {
      trip: seoul,
      items: [item('A', '2026-11-01', 'a', { lat: 37.5, lng: 127 })],
      dayIndexOf: () => 0,
      onSelect: () => {},
    };
    calls.markers = [];
    const first = render(<TripMap {...props} />);
    fireEvent.click(await screen.findByRole('button', { name: '카카오맵' }));
    await waitFor(() => expect(calls.markers).toHaveLength(1));
    first.unmount();
    render(<TripMap {...props} />);
    await waitFor(() => expect(calls.markers).toHaveLength(1));
    expect(screen.queryByRole('button', { name: '카카오맵' })).not.toBeInTheDocument();
    resetDomesticMapChoice();
    updateSettings({ domesticMap: 'naver' });
  });

  it('키 선택: 해외=구글, 국내=설정(네이버·카카오), 키 없으면 다른 국내 → 구글, 다 없으면 없음', async () => {
    const { chooseProvider } = await vi.importActual<typeof Maps>('../../shared/maps');
    const all = { google: 'g', naver: 'n', kakao: 'k' };
    expect(chooseProvider(true, 'naver', all)).toBe('naver');
    expect(chooseProvider(true, 'kakao', all)).toBe('kakao');
    expect(chooseProvider(false, 'kakao', all)).toBe('google');
    expect(chooseProvider(true, 'kakao', { ...all, kakao: undefined })).toBe('naver');
    expect(chooseProvider(true, 'naver', { google: 'g', naver: undefined, kakao: undefined })).toBe(
      'google',
    );
    expect(
      chooseProvider(false, 'naver', { google: undefined, naver: undefined, kakao: undefined }),
    ).toBeNull();
  });

  it('좌표 있는 일정만 일차별 번호 핀 + 순서선, 핀을 누르면 그 일정', async () => {
    const onSelect = vi.fn();
    render(
      <TripMap
        trip={trip}
        items={[
          item('B', '2026-11-01', 'b', { lat: 35.7, lng: 139.7 }),
          item('A', '2026-11-01', 'a', { lat: 35.71, lng: 139.79 }),
          item('C', '2026-11-02', 'a', { lat: 35.66, lng: 139.7 }),
          item('주소 없음', '2026-11-02', 'b'),
          item('가고 싶은 곳', null, 'a', { lat: 1, lng: 1 }),
        ]}
        dayIndexOf={(d) => (d === '2026-11-01' ? 0 : 1)}
        onSelect={onSelect}
      />,
    );
    await waitFor(() => expect(calls.markers).toHaveLength(3));
    expect(calls.markers.map((m) => [m.id, m.label])).toEqual([
      ['A', '1'],
      ['B', '2'],
      ['C', '1'],
    ]);
    expect(calls.paths).toBe(1); // 1일차만 2곳 이상
    calls.click?.('B');
    expect(onSelect).toHaveBeenCalledWith(expect.objectContaining({ id: 'B' }));
    expect(screen.queryByText(/키를 아직/)).not.toBeInTheDocument();
  });

  it('예약한 숙소는 번호 없는 숙소 핀으로 따로 (2026-11-25)', async () => {
    // 국내 여행: 숙소 좌표가 Google이 아니어서 어느 지도에나 보인다 (해외는 Google 지도에서만)
    const seoul = {
      ...trip,
      timezone: 'Asia/Seoul',
      destinations: [{ name: '서울', kind: 'city', countryCode: 'KR' }],
    } as Trip;
    render(
      <TripMap
        trip={seoul}
        items={[item('A', '2026-11-01', 'a', { lat: 35.7, lng: 139.7 })]}
        lodgings={[{ id: 'h1', title: '신주쿠 호텔', position: { lat: 35.69, lng: 139.7 } }]}
        dayIndexOf={() => 0}
        onSelect={() => {}}
      />,
    );
    await waitFor(() => expect(calls.markers).toHaveLength(2));
    expect(calls.markers[1]).toMatchObject({
      id: 'lodging:h1',
      label: '',
      shape: 'lodging',
      title: '신주쿠 호텔',
    });
  });

  it('핀 번호 = 일정 목록 번호: 좌표 없는 4번(예약 액티비티)은 건너뛰고 5번은 5번 (2026-11-25 제보)', async () => {
    const d = '2026-11-01';
    render(
      <TripMap
        trip={trip}
        items={[
          item('1', d, 'a', { lat: 35.7, lng: 139.7 }),
          item('2', d, 'b', { lat: 35.71, lng: 139.71 }),
          item('3', d, 'c', { lat: 35.72, lng: 139.72 }),
          item('4 액티비티 예약', d, 'd'),
          item('5', d, 'e', { lat: 35.73, lng: 139.73 }),
        ]}
        dayIndexOf={() => 0}
        onSelect={() => {}}
      />,
    );
    await waitFor(() => expect(calls.markers).toHaveLength(4));
    expect(calls.markers.map((m) => m.label)).toEqual(['1', '2', '3', '5']);
  });
});

describe('일정 지도 — 다시 그리기 (2026-12-04 점검)', () => {
  beforeEach(() => {
    resetUsageFlags();
    calls.mounts = 0;
    vi.stubGlobal('fetch', async () => Response.json({ maps: true }));
  });
  afterEach(() => vi.unstubAllGlobals());

  it('여행 정보가 다시 읽혀 목적지 배열만 새로 와도 지도를 다시 만들지 않는다', async () => {
    const props = { items: [], dayIndexOf: () => 0, onSelect: () => {} };
    const { rerender } = render(<TripMap trip={trip} {...props} />);
    await waitFor(() => expect(calls.mounts).toBe(1));
    rerender(<TripMap trip={{ ...trip, destinations: [...trip.destinations] }} {...props} />);
    await new Promise((r) => setTimeout(r, 0));
    expect(calls.mounts).toBe(1);
  });

  it('핀을 누르면 지금 넘겨받은 onSelect로 (크기만 바뀌면 핀은 그대로라도)', async () => {
    const a = item('A', '2026-11-01', 'a', { lat: 35.7, lng: 139.7 });
    const first = vi.fn();
    const second = vi.fn();
    const { rerender } = render(
      <TripMap trip={trip} items={[a]} dayIndexOf={() => 0} onSelect={first} />,
    );
    await waitFor(() => expect(calls.markers).toHaveLength(1));
    rerender(
      <TripMap trip={trip} items={[a]} dayIndexOf={() => 0} onSelect={second} size="large" />,
    );
    await waitFor(() => expect(screen.getByRole('region')).toBeInTheDocument());
    calls.click?.('A');
    expect(first).not.toHaveBeenCalled();
    expect(second).toHaveBeenCalledWith(expect.objectContaining({ id: 'A' }));
  });
});

describe('일정 지도 — 크게·전체 화면', () => {
  beforeEach(() => {
    resetUsageFlags();
    vi.stubGlobal('fetch', async () => Response.json({ maps: true }));
  });
  afterEach(() => vi.unstubAllGlobals());

  it('작은 지도를 누르면 크게, 크게 볼 때는 [작게]와 고른 일정 핀으로 이동', async () => {
    const onSizeChange = vi.fn();
    const { rerender } = render(
      <TripMap
        trip={trip}
        items={[]}
        dayIndexOf={() => 0}
        onSelect={() => {}}
        onSizeChange={onSizeChange}
      />,
    );
    fireEvent.click(await screen.findByRole('button', { name: '지도 크게 보기' }));
    expect(onSizeChange).toHaveBeenLastCalledWith('large');
    const focus = item('A', '2026-11-01', 'a', { lat: 35.7, lng: 139.7 });
    rerender(
      <TripMap
        trip={trip}
        items={[focus]}
        dayIndexOf={() => 0}
        onSelect={() => {}}
        size="large"
        focus={focus}
        onSizeChange={onSizeChange}
      />,
    );
    await waitFor(() => expect(calls.panned).toEqual({ lat: 35.7, lng: 139.7 }));
    fireEvent.click(screen.getByRole('button', { name: '작게' }));
    expect(onSizeChange).toHaveBeenLastCalledWith('small');
  });

  it('꾹 누르면 전체 화면(그 뒤 click은 무시), 끌면 취소, 전체 화면은 X로 닫는다', async () => {
    const onSizeChange = vi.fn();
    const { rerender } = render(
      <TripMap
        trip={trip}
        items={[]}
        dayIndexOf={() => 0}
        onSelect={() => {}}
        onSizeChange={onSizeChange}
      />,
    );
    const area = await screen.findByRole('button', { name: '지도 크게 보기' });
    vi.useFakeTimers();
    // 끌면(10px 넘게 움직이면) 취소
    fireEvent.pointerDown(area, { clientX: 10, clientY: 10 });
    fireEvent.pointerMove(area, { clientX: 40, clientY: 10 });
    vi.advanceTimersByTime(600);
    expect(onSizeChange).not.toHaveBeenCalled();
    fireEvent.pointerUp(area);
    // 꾹 누르기
    fireEvent.pointerDown(area, { clientX: 10, clientY: 10 });
    vi.advanceTimersByTime(600);
    vi.useRealTimers();
    expect(onSizeChange).toHaveBeenLastCalledWith('full');
    fireEvent.pointerUp(area);
    fireEvent.click(area);
    expect(onSizeChange).toHaveBeenCalledTimes(1);

    rerender(
      <TripMap
        trip={trip}
        items={[]}
        dayIndexOf={() => 0}
        onSelect={() => {}}
        size="full"
        onSizeChange={onSizeChange}
      />,
    );
    expect(screen.getByRole('dialog', { name: '전체 화면 지도' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: '전체 화면 지도 닫기' }));
    expect(onSizeChange).toHaveBeenLastCalledWith('large');
  });
});

describe('일정 지도 — 안내 문구', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('"장소를 검색해 고른 일정만" 안내는 이 기기에서 처음 한 번만', async () => {
    localStorage.removeItem('tp-map-hint-seen');
    resetUsageFlags();
    vi.stubGlobal('fetch', async () => Response.json({ maps: true }));
    const first = render(
      <TripMap trip={trip} items={[]} dayIndexOf={() => 0} onSelect={() => {}} />,
    );
    expect(await screen.findByText(/장소를 검색해 고른 일정만/)).toBeInTheDocument();
    first.unmount();
    render(<TripMap trip={trip} items={[]} dayIndexOf={() => 0} onSelect={() => {}} />);
    await waitFor(() => expect(calls.markers).toEqual([]));
    await new Promise((r) => setTimeout(r, 50));
    expect(screen.queryByText(/장소를 검색해 고른 일정만/)).not.toBeInTheDocument();
  });
});

describe('일정 지도 — 사용량 관리', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('Google 지도가 멈추면 무료 지도(OpenFreeMap)로 · Google에서 찾은 장소는 그 지도에 안 올린다, 무료 지도까지 멈추면 안내 (docs/23 §4)', async () => {
    resetUsageFlags();
    const posts: string[] = [];
    let apis: Record<string, boolean> = { google_maps_js: false, openfreemap: false };
    vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
      if (init?.method === 'POST') posts.push(String(init.body));
      return Response.json(
        url === '/api/usage/flags' ? { maps: apis.google_maps_js, apis } : { ok: true },
      );
    });
    const r1 = render(<TripMap trip={trip} items={[]} dayIndexOf={() => 0} onSelect={() => {}} />);
    expect(await screen.findByText(/지도를 잠시 멈췄어요/)).toBeInTheDocument();
    expect(posts).toEqual([]);
    r1.unmount();

    apis = { google_maps_js: false, openfreemap: true };
    resetUsageFlags();
    const fromGoogle = { ...item('g', '2026-11-01', 'a0', { lat: 35.69, lng: 139.7 }) };
    fromGoogle.place = { ...fromGoogle.place!, coordsSource: 'google' };
    const r2 = render(
      <TripMap
        trip={trip}
        items={[fromGoogle, item('u', '2026-11-01', 'a1', { lat: 35.7, lng: 139.71 })]}
        dayIndexOf={() => 0}
        onSelect={() => {}}
      />,
    );
    expect(
      await screen.findByText(/Google에서 찾은 장소는 이 지도에 안 보여요/),
    ).toBeInTheDocument();
    await waitFor(() => expect(calls.markers.map((m) => m.id)).toEqual(['u']));
    expect(posts).toEqual([JSON.stringify({ api: 'openfreemap' })]);
    r2.unmount();
    posts.length = 0;
    const maps = true;
    apis = { google_maps_js: maps, openfreemap: true };
    resetUsageFlags(); // 허용 여부는 5분 동안 저장해 두므로 시험에서는 비운다
    render(<TripMap trip={trip} items={[]} dayIndexOf={() => 0} onSelect={() => {}} />);
    await waitFor(() => expect(posts).toEqual([JSON.stringify({ api: 'google_maps_js' })]));
  });
});
