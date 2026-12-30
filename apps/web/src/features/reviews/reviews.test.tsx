import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { routes } from '../../app/router';
import { useAuth } from '../../data/authStore';
import { resetLocalDb } from '../../data/dev';
import { db } from '../../data/db';
import { itemRepo } from '../../data/repositories/itemRepo';
import { tripRepo } from '../../data/repositories/tripRepo';
import { setTripRoles } from '../../data/tripRoles';
import { Toaster } from '../../shared/ui';

let tripId = '';
let itemId = '';
let saved: Record<string, unknown>[] = [];
let uploads: { url: string; review: string | null }[] = [];
vi.mock('../../shared/lib/shrinkImage', () => ({
  shrinkImage: async () => new Blob(['small'], { type: 'image/jpeg' }),
}));

beforeEach(async () => {
  await resetLocalDb();
  // 이 계정으로 이미 동기화하던 기기
  await db.syncState.put({ key: 'userId', value: 'u' });
  saved = [];
  uploads = [];
  URL.createObjectURL ??= () => '';
  URL.revokeObjectURL ??= () => undefined;
  vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:x');
  tripId = (
    await tripRepo.create({
      title: '서울',
      destinations: [
        { name: '서울', kind: 'city', countryCode: 'KR', coords: { lat: 37.5, lng: 127 } },
      ],
      startDate: '2020-01-01',
      endDate: '2020-01-02',
      timezone: 'Asia/Seoul',
      cover: {},
    })
  ).id;
  // 검색 없이 직접 적은 일정
  itemId = (await itemRepo.create({ tripId, date: '2020-01-01', kind: 'food', title: '동네 국밥' }))
    .id;
  useAuth.setState({
    status: 'user',
    me: { id: 'u', nickname: '하늘', createdAt: '', providers: [], publicNo: 7, points: 0 },
  });
  vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
    if (url.startsWith('/api/reviews?'))
      return Response.json({
        reviews: [
          {
            id: 'r0',
            author: 'User#3',
            mine: false,
            kind: 'food',
            placeKey: 'k:123',
            placeName: '동네 국밥',
            ratings: { overall: 4, taste: 5 },
            note: '국물이 진해요',
            visitedOn: '2019-12-01',
            createdAt: '2019-12-02T00:00:00Z',
            updatedAt: '2019-12-02T00:00:00Z',
          },
        ],
        summary: { count: 1, averages: { overall: 4, taste: 5 } },
        mine: null,
      });
    if (url === '/api/reviews' && init?.method === 'PUT') {
      const body = JSON.parse(String(init.body)) as Record<string, unknown>;
      saved.push(body);
      return Response.json({
        review: {
          id: 'r1',
          ...body,
          author: '하늘',
          mine: true,
          visitedOn: null,
          createdAt: '',
          updatedAt: '',
        },
        pointsAwarded: body.placeKey ? 100 : 0,
        balance: body.placeKey ? 100 : 0,
      });
    }
    if (url.startsWith('/api/review-photos/') && init?.method === 'PUT') {
      uploads.push({ url, review: new Headers(init.headers).get('x-review-id') });
      return Response.json({ id: 'p' });
    }
    if (url === '/api/reviews/places')
      return Response.json({ places: { 'k:123': { count: 3, overall: 4.5 } } });
    if (url === '/api/reviews/place?key=k%3A123')
      return Response.json({
        reviews: [
          {
            id: 'r9',
            author: '바다',
            mine: false,
            kind: 'food',
            placeKey: 'k:123',
            placeName: '동네 국밥',
            ratings: { overall: 5 },
            note: '사진처럼 푸짐해요',
            photos: ['p1', 'p2'],
            visitedOn: null,
            createdAt: '2026-12-02T00:00:00Z',
            updatedAt: '2026-12-02T00:00:00Z',
          },
        ],
        summary: { count: 1, averages: { overall: 5 } },
      });
    if (url === '/api/places/search')
      return Response.json({
        places: [
          {
            source: 'kakao',
            id: '123',
            name: '동네 국밥',
            address: '서울 마포구',
            coords: { lat: 37.55, lng: 126.9 },
            url: 'http://place.map.kakao.com/123',
          },
        ],
      });
    return Response.json({}, { status: 404 });
  });
});
afterEach(() => {
  vi.unstubAllGlobals();
  setTripRoles({});
  useAuth.setState({ status: 'unknown', me: null });
});

const renderAt = (path: string) =>
  render(
    <>
      <RouterProvider router={createMemoryRouter(routes, { initialEntries: [path] })} />
      <Toaster />
    </>,
  );

describe('후기 (docs/17)', () => {
  it('일정 상세: 다른 사람 후기 보기 → [후기 입력] → 직접 적은 일정은 장소를 연결해야 +100P', async () => {
    const user = userEvent.setup();
    renderAt(`/trips/${tripId}/plan?day=1`);
    await user.click(await screen.findByRole('button', { name: /동네 국밥/ }));
    const detail = await screen.findByRole('dialog', { name: '동네 국밥' });
    const list = await within(detail).findByRole('region', { name: '후기' });
    expect(list).toHaveTextContent('User#3');
    expect(list).toHaveTextContent('국물이 진해요');
    expect(list).toHaveTextContent('맛 5.0');

    await user.click(within(detail).getByRole('button', { name: '후기 입력' }));
    const sheet = await screen.findByRole('dialog', { name: '동네 국밥 후기' });
    // 아직 연결 전 — 연결 안내
    const link = within(sheet).getByRole('region', { name: '장소 연결' });
    expect(link).toHaveTextContent('100P를 받아요');
    await user.click(within(sheet).getByRole('button', { name: '종합 5점' }));
    await user.click(within(sheet).getByRole('button', { name: '맛 4점' }));
    await user.type(within(sheet).getByLabelText('기타'), '또 갈래요');
    await user.click(
      await within(link).findByRole('option', { name: /동네 국밥/ }, { timeout: 3000 }),
    );
    expect(link).toHaveTextContent('연결됨');
    await user.click(within(sheet).getByRole('button', { name: '후기 올리기 · +100P' }));

    await waitFor(() => expect(saved).toHaveLength(1));
    expect(saved[0]).toMatchObject({
      tripId,
      itemId,
      kind: 'food',
      placeKey: 'k:123',
      ratings: { overall: 5, taste: 4 },
      note: '또 갈래요',
    });
    expect(await screen.findByText('후기를 올렸어요 · +100P')).toBeInTheDocument();
    expect(useAuth.getState().me?.points).toBe(100);
    // 일정에도 장소가 붙었다
    expect((await itemRepo.get(itemId))?.place?.externalUrl).toBe('http://place.map.kakao.com/123');
  });

  it('후기에 사진을 붙이면 후기를 올린 뒤 그 후기에 올린다, 5장까지 (2026-12-28)', async () => {
    const user = userEvent.setup();
    renderAt(`/trips/${tripId}/plan?day=1`);
    await user.click(await screen.findByRole('button', { name: /동네 국밥/ }));
    const detail = await screen.findByRole('dialog', { name: '동네 국밥' });
    await user.click(await within(detail).findByRole('button', { name: '후기 입력' }));
    const sheet = await screen.findByRole('dialog', { name: '동네 국밥 후기' });
    await user.click(within(sheet).getByRole('button', { name: '종합 5점' }));
    const file = sheet.querySelector<HTMLInputElement>('input[type=file]')!;
    await user.upload(
      file,
      [1, 2, 3, 4, 5, 6].map((n) => new File(['x'], `${n}.jpg`, { type: 'image/jpeg' })),
    );
    await user.click(await within(sheet).findByRole('button', { name: '후기 사진 5 빼기' }));
    expect(within(sheet).getByRole('button', { name: '후기 사진 붙이기' })).toBeEnabled();
    await user.click(within(sheet).getByRole('button', { name: '후기 올리기' }));
    expect(await screen.findByText('후기를 올렸어요')).toBeInTheDocument();
    expect(uploads).toHaveLength(4);
    expect(uploads.every((u) => u.review === 'r1')).toBe(true);
  });

  it('장소 찾기: 결과에 후기 수·별점이 보이고 누르면 후기와 사진 (2026-12-28)', async () => {
    const user = userEvent.setup();
    renderAt(`/trips/${tripId}/places`);
    await user.type(await screen.findByRole('searchbox'), '국밥{Enter}');
    const btn = await screen.findByRole('button', { name: '동네 국밥 후기 3개 보기' });
    expect(btn).toHaveTextContent('4.5 · 후기 3');
    await user.click(btn);
    const sheet = await screen.findByRole('dialog', { name: '동네 국밥 후기' });
    expect(await within(sheet).findByText('사진처럼 푸짐해요')).toBeInTheDocument();
    await user.click(within(sheet).getByRole('button', { name: '후기 사진 2 크게 보기' }));
    const big = await screen.findByRole('dialog', { name: '후기 사진' });
    expect(big.querySelector('img')).toHaveAttribute('src', '/api/review-photos/p2');
  });

  it('숙소 후기: 세부 항목을 있음·없음으로 적고, 모음과 묵은 달이 보인다 (2026-12-28)', async () => {
    const real = fetch;
    vi.stubGlobal('fetch', (url: string, init?: RequestInit) =>
      url.startsWith('/api/reviews?')
        ? Promise.resolve(
            Response.json({
              reviews: [
                {
                  id: 'h1',
                  author: '바다',
                  mine: false,
                  kind: 'lodging',
                  placeKey: 'k:9',
                  placeName: '호텔',
                  ratings: { overall: 5 },
                  facts: { usbC: true, bidet: false },
                  visitedOn: '2019-12-30',
                  createdAt: '2020-01-03T00:00:00Z',
                  updatedAt: '',
                },
              ],
              summary: {
                count: 1,
                averages: { overall: 5 },
                facts: [{ id: 'usbC', yes: 4, no: 1, lastOn: '2019-12-30' }],
              },
              mine: null,
            }),
          )
        : real(url, init),
    );
    await itemRepo.create({ tripId, date: '2020-01-01', kind: 'lodging', title: '바다 호텔' });
    const user = userEvent.setup();
    renderAt(`/trips/${tripId}/plan?day=1`);
    await user.click(await screen.findByRole('button', { name: /바다 호텔/ }));
    const detail = await screen.findByRole('dialog', { name: '바다 호텔' });
    const facts = await within(detail).findByRole('region', { name: '세부 항목' });
    expect(facts).toHaveTextContent('USB-C있음 4명 · 없음 1명');
    expect(facts).toHaveTextContent('2019.12');
    expect(detail).toHaveTextContent('2019.12 숙박 · 2020.01.03 작성');
    expect(detail).toHaveTextContent('없음 비데');

    await user.click(within(detail).getByRole('button', { name: '후기 입력' }));
    const sheet = await screen.findByRole('dialog', { name: '바다 호텔 후기' });
    await user.click(within(sheet).getByRole('button', { name: '종합 5점' }));
    await user.click(within(sheet).getByRole('button', { name: 'USB-C 모름' }));
    await user.click(within(sheet).getByRole('button', { name: '생수 모름' }));
    await user.click(within(sheet).getByRole('button', { name: '생수 있음' }));
    expect(within(sheet).getByRole('button', { name: '생수 없음' })).toBeInTheDocument();
    // 국내 숙소는 한국 플러그를 묻지 않는다
    expect(within(sheet).queryByRole('button', { name: /한국 플러그/ })).toBeNull();
    await user.click(within(sheet).getByRole('button', { name: '후기 올리기' }));
    await waitFor(() => expect(saved).toHaveLength(1));
    expect(saved[0]).toMatchObject({ kind: 'lodging', facts: { usbC: true, water: false } });
  });

  it('상세는 후기를 받은 뒤 열린다 — 열렸을 때 후기 칸이 이미 있다 (2026-12-23)', async () => {
    const real = fetch;
    vi.stubGlobal('fetch', (url: string, init?: RequestInit) =>
      url.startsWith('/api/reviews?')
        ? new Promise<Response>((r) => setTimeout(() => r(real(url, init)), 300))
        : real(url, init),
    );
    const user = userEvent.setup();
    renderAt(`/trips/${tripId}/plan?day=1`);
    await user.click(await screen.findByRole('button', { name: /동네 국밥/ }));
    const detail = await screen.findByRole('dialog', { name: '동네 국밥' });
    expect(within(detail).getByRole('region', { name: '후기' })).toHaveTextContent('User#3');
  });

  it('후기가 1초 넘게 안 오면 기다리지 않고 연다', async () => {
    const real = fetch;
    vi.stubGlobal('fetch', (url: string, init?: RequestInit) =>
      url.startsWith('/api/reviews?') ? new Promise<Response>(() => undefined) : real(url, init),
    );
    const user = userEvent.setup();
    renderAt(`/trips/${tripId}/plan?day=1`);
    await user.click(await screen.findByRole('button', { name: /동네 국밥/ }));
    expect(
      await screen.findByRole('dialog', { name: '동네 국밥' }, { timeout: 3000 }),
    ).toBeInTheDocument();
  });

  it('보기 전용으로 공유받은 여행은 [후기 입력]이 없다', async () => {
    setTripRoles({ [tripId]: 'viewer' });
    const user = userEvent.setup();
    renderAt(`/trips/${tripId}/plan?day=1`);
    await user.click(await screen.findByRole('button', { name: /동네 국밥/ }));
    const detail = await screen.findByRole('dialog', { name: '동네 국밥' });
    await within(detail).findByRole('region', { name: '후기' });
    expect(within(detail).queryByRole('button', { name: '후기 입력' })).not.toBeInTheDocument();
  });
});
