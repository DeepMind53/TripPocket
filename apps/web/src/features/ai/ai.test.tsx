import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { routes } from '../../app/router';
import { useAuth } from '../../data/authStore';
import { resetLocalDb, seedSampleTrip } from '../../data/dev';
import { bookingRepo } from '../../data/repositories/bookingRepo';
import { itemRepo } from '../../data/repositories/itemRepo';
import { tripRepo } from '../../data/repositories/tripRepo';
import { Toaster } from '../../shared/ui';
import { setLab } from '../../data/labsStore';

afterEach(() => {
  vi.unstubAllGlobals();
  useAuth.setState({ status: 'unknown', me: null });
});

it('AI 추천: 직접 입력 → 근거(언급 수·원문 링크·기간)와 함께 결과, 가고 싶은 곳에 담기', async () => {
  await resetLocalDb();
  const tripId = await seedSampleTrip();
  useAuth.setState({
    status: 'user',
    me: { id: 'u', nickname: 'n', createdAt: '', providers: [] },
  });
  const bodies: string[] = [];
  vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
    if (url === '/api/v1/ai/recommend') {
      bodies.push(String(init?.body));
      return Response.json({
        anchor: '신주쿠역',
        createdAt: '',
        categories: {
          food: {
            months: 3,
            enough: true,
            engine: 'basic',
            places: [
              {
                name: '이치란 신주쿠',
                category: 'food',
                mentions: 7,
                lastMentioned: '20261020',
                score: 6.1,
                adSuspect: false,
                summary: '줄 서도 먹는 돈코츠 라멘',
                sources: [
                  {
                    id: 'p0',
                    title: '신주쿠 라멘 후기',
                    link: 'https://blog.naver.com/a/1',
                    postdate: '20261020',
                  },
                ],
              },
            ],
          },
        },
      });
    }
    return Response.json({}, { status: 404 });
  });
  const user = userEvent.setup();
  render(
    <>
      <RouterProvider
        router={createMemoryRouter(routes, { initialEntries: [`/ai?trip=${tripId}`] })}
      />
      <Toaster />
    </>,
  );
  await user.type(await screen.findByLabelText('역·지역 이름'), '신주쿠역');
  await user.click(screen.getByRole('button', { name: '카페·핫플' })); // 맛집만 남기기
  await user.click(screen.getByRole('button', { name: /추천 받기/ }));
  expect(JSON.parse(bodies[0]!)).toEqual({
    anchor: { type: 'text', name: '신주쿠역' },
    categories: ['food'],
    domestic: false,
    quality: true, // 실험실 "추천 정확도 높이기"는 기본 켜짐
  });

  const results = await screen.findByRole('region', { name: '추천 결과' });
  expect(within(results).getByText('정보가 적어 최근 3개월로 넓혔어요')).toBeInTheDocument();
  expect(within(results).getByText(/AI 요약 없이/)).toBeInTheDocument(); // 무료 AI 한도 → 기본 집계
  expect(within(results).getByText(/블로그 7회 언급 · 최근 10.20/)).toBeInTheDocument();
  await user.click(within(results).getByRole('button', { name: /근거 글 1개/ }));
  expect(within(results).getByRole('link', { name: '신주쿠 라멘 후기' })).toHaveAttribute(
    'href',
    'https://blog.naver.com/a/1',
  );
  await user.click(
    within(results).getByRole('button', { name: '이치란 신주쿠 가고 싶은 곳에 담기' }),
  );
  expect(await screen.findByText('가고 싶은 곳에 담았어요')).toBeInTheDocument();
  expect(
    (await itemRepo.listByTrip(tripId)).some((i) => i.title === '이치란 신주쿠' && i.date === null),
  ).toBe(true);
});

it('지역 입력 드롭다운에서 고르면 그 장소 위치로, 키워드로도 추천 · 결과에 반경·출처 표시', async () => {
  await resetLocalDb();
  const tripId = await seedSampleTrip(); // 도쿄 여행 → 해외(Google)
  useAuth.setState({
    status: 'user',
    me: { id: 'u', nickname: 'n', createdAt: '', providers: [] },
  });
  const bodies: string[] = [];
  const searches: string[] = [];
  vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
    if (url === '/api/places/search') {
      searches.push(String(init?.body));
      return Response.json({
        places: [
          {
            source: 'google',
            id: 'g-st',
            name: '신주쿠역',
            address: '일본 도쿄도 신주쿠구',
            coords: { lat: 35.6896, lng: 139.7006 },
          },
        ],
      });
    }
    if (url === '/api/v1/ai/recommend') {
      bodies.push(String(init?.body));
      return Response.json({
        anchor: '신주쿠역',
        createdAt: '',
        keyword: '라멘',
        categories: {
          custom: {
            months: 1,
            enough: true,
            radiusKm: 5,
            places: [
              {
                name: '츠루톤탄',
                category: 'custom',
                mentions: 0,
                lastMentioned: '',
                score: 0,
                adSuspect: false,
                summary: '',
                sources: [],
                origin: 'google',
                place: { source: 'google', id: 'g1', name: '츠루톤탄', address: '신주쿠' },
              },
            ],
          },
        },
      });
    }
    return Response.json({}, { status: 404 });
  });
  const user = userEvent.setup();
  render(
    <RouterProvider
      router={createMemoryRouter(routes, { initialEntries: [`/ai?trip=${tripId}`] })}
    />,
  );
  await user.type(await screen.findByLabelText('역·지역 이름'), '신주쿠');
  // 해외는 [검색]을 눌렀을 때만
  await user.click(await screen.findByRole('button', { name: '"신주쿠" 장소 검색' }));
  await user.click(await screen.findByRole('option', { name: /신주쿠역/ }));
  expect(JSON.parse(searches[0]!)).toMatchObject({ scope: 'overseas' });
  // 맛집·카페는 끄고 키워드만
  await user.click(screen.getByRole('button', { name: '맛집' }));
  await user.click(screen.getByRole('button', { name: '카페·핫플' }));
  await user.click(screen.getByRole('button', { name: '키워드' }));
  await user.type(screen.getByLabelText('추천받을 키워드'), '라멘');
  await user.click(screen.getByRole('button', { name: /추천 받기/ }));
  expect(JSON.parse(bodies[0]!)).toEqual({
    anchor: { type: 'place', name: '신주쿠역', lat: 35.6896, lng: 139.7006 },
    domestic: false,
    categories: [],
    keyword: '라멘',
    quality: true,
  });
  const results = await screen.findByRole('region', { name: '추천 결과' });
  expect(within(results).getByText('"라멘" 추천')).toBeInTheDocument();
  expect(within(results).getByText(/5km 안/)).toBeInTheDocument();
  expect(within(results).getByText(/Google 장소 검색/)).toBeInTheDocument();
});

it('AI 추천: 숙소가 여러 곳이면 하나를 골라 그 숙소 기준으로 (2026-10-27)', async () => {
  await resetLocalDb();
  const trip = await tripRepo.create({
    title: '도쿄',
    destinations: [{ name: '도쿄', kind: 'city', countryCode: 'JP' }],
    startDate: '2099-01-01',
    endDate: '2099-01-04',
    timezone: 'Asia/Tokyo',
    cover: {},
  });
  for (const [title, s, e] of [
    ['신주쿠 호텔', '2099-01-01', '2099-01-03'],
    ['아사쿠사 료칸', '2099-01-03', '2099-01-04'],
  ] as const)
    await bookingRepo.create({
      tripId: trip.id,
      kind: 'lodging',
      title,
      start: { date: s },
      end: { date: e },
    });
  useAuth.setState({
    status: 'user',
    me: { id: 'u', nickname: 'n', createdAt: '', providers: [] },
  });
  const bodies: string[] = [];
  vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
    if (url === '/api/v1/ai/recommend') bodies.push(String(init?.body));
    return Response.json({}, { status: 500 });
  });
  const user = userEvent.setup();
  render(
    <RouterProvider
      router={createMemoryRouter(routes, { initialEntries: [`/ai?trip=${trip.id}`] })}
    />,
  );
  await user.click(await screen.findByRole('radio', { name: '숙소' }));
  const group = screen.getByRole('group', { name: '기준 숙소 고르기' });
  expect(within(group).getAllByRole('button')).toHaveLength(2);
  await user.click(within(group).getByRole('button', { name: /아사쿠사 료칸/ }));
  expect(within(group).getByRole('button', { name: /아사쿠사 료칸/ })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await user.click(screen.getByRole('button', { name: /추천 받기|찾기/ }));
  expect(JSON.parse(bodies[0]!).anchor).toMatchObject({
    type: 'lodging',
    name: '아사쿠사 료칸',
    area: '도쿄',
  });
});

it('정확도 높이기: 블로거 수·다른 출처 표시, 실험실에서 끄면 보내지 않는다 (2026-12-17)', async () => {
  await resetLocalDb();
  useAuth.setState({
    status: 'user',
    me: { id: 'u', nickname: 'n', createdAt: '', providers: [] },
  });
  const bodies: string[] = [];
  vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
    if (url !== '/api/v1/ai/recommend') return Response.json({}, { status: 404 });
    bodies.push(String(init?.body));
    return Response.json({
      anchor: '성수역',
      createdAt: '',
      categories: {
        food: {
          months: 1,
          enough: true,
          byBlogger: true,
          places: [
            {
              name: '어니언 성수',
              category: 'food',
              mentions: 3,
              lastMentioned: '20261214',
              score: 3,
              adSuspect: false,
              summary: '빵이 맛있어요',
              cons: '웨이팅이 길어요',
              rising: true,
              sources: [
                {
                  id: 'p0',
                  title: '어니언 후기',
                  link: 'https://blog.naver.com/a/1',
                  postdate: '20261214',
                },
              ],
              also: ['cafe', 'tour'],
              place: { source: 'kakao', id: '9', name: '어니언 성수', address: '', coords: null },
              origin: 'blog',
            },
          ],
        },
      },
    });
  });
  const user = userEvent.setup();
  render(<RouterProvider router={createMemoryRouter(routes, { initialEntries: ['/ai'] })} />);
  await user.type(await screen.findByLabelText('역·지역 이름'), '성수역');
  await user.click(screen.getByRole('button', { name: /추천 받기/ }));
  const results = await screen.findByRole('region', { name: '추천 결과' });
  expect(
    within(results).getByText(
      /블로거 3명 · 최근 12.14 · 요즘 뜨는 곳 · 카페 글에도 나옴 · 관광공사 소개/,
    ),
  ).toBeInTheDocument();
  expect(within(results).getByText('좋은 점').parentElement).toHaveTextContent(
    '좋은 점 빵이 맛있어요',
  );
  expect(within(results).getByText('아쉬운 점').parentElement).toHaveTextContent(
    '아쉬운 점 웨이팅이 길어요',
  );
  await user.click(within(results).getByRole('button', { name: /근거 글 1개/ }));
  expect(within(results).getByText(/Wikivoyage \(CC BY-SA\)/)).toBeInTheDocument();
  expect(JSON.parse(bodies[0]!)).toMatchObject({ quality: true });

  setLab('aiQuality', false, { silent: true });
  await user.click(screen.getByRole('button', { name: /추천 받기/ }));
  await vi.waitFor(() => expect(bodies).toHaveLength(2));
  expect(JSON.parse(bodies[1]!)).not.toHaveProperty('quality');
  setLab('aiQuality', true, { silent: true });
});
