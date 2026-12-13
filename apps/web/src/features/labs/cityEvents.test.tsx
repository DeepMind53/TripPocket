import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { routes } from '../../app/router';
import { resetLocalDb } from '../../data/dev';
import { setLab } from '../../data/labsStore';
import { tripRepo } from '../../data/repositories/tripRepo';

const renderAt = (path: string) =>
  render(<RouterProvider router={createMemoryRouter(routes, { initialEntries: [path] })} />);

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-12-13T01:00:00Z'));
  await resetLocalDb();
  localStorage.removeItem('tp-labs');
});
afterEach(() => {
  cleanup();
  setLab('cityEvents', false, { silent: true });
  vi.useRealTimers();
});

const kyoto = {
  title: '교토 여름',
  destinations: [
    {
      name: '교토',
      kind: 'city' as const,
      countryCode: 'JP',
      coords: { lat: 35.011, lng: 135.768 },
    },
  ],
  timezone: 'Asia/Tokyo',
  cover: { emoji: '⛩️' },
  startDate: '2027-07-15',
  endDate: '2027-07-18',
};

it('해외 도시 축제·행사: 켜면 여행 카드에 도시·날짜가 맞는 행사만, 끄면 안 보인다', async () => {
  await tripRepo.create(kyoto);
  renderAt('/trips');
  const card = (await screen.findByText('교토 여름')).closest('li')!;
  expect(within(card).queryByText(/기온 마쓰리/)).not.toBeInTheDocument();
  cleanup();
  setLab('cityEvents', true, { silent: true });
  renderAt('/trips');
  const on = (await screen.findByText('교토 여름')).closest('li')!;
  expect(await within(on).findByText('기온 마쓰리')).toBeInTheDocument();
  // 같은 도시라도 날짜가 안 맞는 행사는 없다
  expect(within(on).queryByText(/아오이/)).not.toBeInTheDocument();
});

it('도시별 목록: 마이에서 들어가 도시를 고르면 남은 행사를 달마다', async () => {
  setLab('cityEvents', true, { silent: true });
  const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
  renderAt('/me');
  await user.click(await screen.findByRole('link', { name: '해외 도시 축제·행사' }));
  await user.type(await screen.findByRole('searchbox', { name: '도시 이름으로 찾기' }), '뮌');
  await user.click(screen.getByRole('button', { name: /뮌헨/ }));
  expect(await screen.findByRole('heading', { name: '2027년 9월' })).toBeInTheDocument();
  expect(screen.getByText('옥토버페스트')).toBeInTheDocument();
  expect(screen.getByRole('link', { name: '공식 안내' })).toHaveAttribute(
    'href',
    'https://www.oktoberfest.de/',
  );
});

it('국내 여행은 관광공사 축제를 여행 카드에, 도시 목록의 국내 도시도 같은 자료로', async () => {
  const bodies: string[] = [];
  vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
    if (url === '/api/info/festivals') {
      bodies.push(String(init?.body));
      return Response.json({
        festivals: [
          {
            id: '1',
            title: '진주남강유등축제',
            address: '경남 진주시 남강로',
            start: '2027-01-02',
            end: '2027-01-20',
            coords: { lat: 35.18, lng: 128.1 },
          },
        ],
      });
    }
    return Response.json({}, { status: 404 });
  });
  setLab('cityEvents', true, { silent: true });
  await tripRepo.create({
    ...kyoto,
    title: '진주 겨울',
    timezone: 'Asia/Seoul',
    destinations: [
      { name: '진주', kind: 'city', countryCode: 'KR', coords: { lat: 35.18, lng: 128.108 } },
    ],
    startDate: '2027-01-05',
    endDate: '2027-01-06',
  });
  renderAt('/trips');
  const card = (await screen.findByText('진주 겨울')).closest('li')!;
  expect(await within(card).findByText('진주남강유등축제')).toBeInTheDocument();
  expect(JSON.parse(bodies[0]!)).toMatchObject({ from: '2027-01-05', to: '2027-01-06' });
  cleanup();
  const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
  renderAt('/city-events');
  await user.click(await screen.findByRole('button', { name: /진주/ }));
  expect(await screen.findByText('경남 진주시 남강로')).toBeInTheDocument();
  expect(screen.getByText('한국관광공사 자료')).toBeInTheDocument();
  vi.unstubAllGlobals();
});

it('여행 만들기 이모지: 도시 특색 이모지 줄이 맨 위 (나가사키 → 짬뽕·카스텔라)', async () => {
  const { EmojiPicker } = await import('../trips/EmojiPicker');
  render(
    <EmojiPicker
      countryCodes={['JP']}
      value="🇯🇵"
      onChange={() => {}}
      destinations={[{ name: '나가사키', kind: 'city', countryCode: 'JP' }]}
    />,
  );
  const row = screen.getByRole('group', { name: '여행 도시 이모지' });
  expect(
    within(row)
      .getAllByRole('button')
      .map((b) => b.textContent),
  ).toEqual(['🍜', '🍰', '🌃', '⛪']);
});
