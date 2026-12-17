import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { routes } from '../../app/router';
import { resetLocalDb } from '../../data/dev';
import { useSettings } from '../../data/settingsStore';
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
  useSettings.setState({ cityEvents: false });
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

it('여행 카드에는 축제를 보여 주지 않는다 (2026-12-13 사용자 요청), 켜도 마찬가지', async () => {
  useSettings.setState({ cityEvents: true });
  await tripRepo.create(kyoto);
  renderAt('/trips');
  const card = (await screen.findByText('교토 여름')).closest('li')!;
  expect(within(card).queryByText(/기온 마쓰리/)).not.toBeInTheDocument();
});

it('도시별 목록: 저장 탭에서 들어가 도시를 검색하면 바로 아래 남은 행사를 달마다, 알약 목록은 없다', async () => {
  useSettings.setState({ cityEvents: true });
  const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
  renderAt('/saved');
  await user.click(await screen.findByRole('button', { name: '축제·행사' }));
  const box = await screen.findByRole('searchbox', { name: '도시 이름으로 찾기' });
  expect(screen.queryByRole('list', { name: '도시' })).toBeNull();
  await user.type(box, '뮌');
  expect(await screen.findByRole('heading', { name: /뮌헨/ })).toBeInTheDocument();
  expect(await screen.findByRole('heading', { name: '2027년 9월' })).toBeInTheDocument();
  expect(screen.getByText('옥토버페스트')).toBeInTheDocument();
  expect(screen.getByRole('link', { name: '공식 안내' })).toHaveAttribute(
    'href',
    'https://www.oktoberfest.de/',
  );
});

it('도시 목록의 국내 도시는 관광공사 축제 자료로', async () => {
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
  useSettings.setState({ cityEvents: true });
  const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
  renderAt('/city-events');
  await user.type(await screen.findByRole('searchbox', { name: '도시 이름으로 찾기' }), '진주');
  expect(await screen.findByText('경남 진주시 남강로')).toBeInTheDocument();
  expect(screen.getByText('한국관광공사 자료')).toBeInTheDocument();
  await user.clear(screen.getByRole('searchbox', { name: '도시 이름으로 찾기' }));
  await user.type(screen.getByRole('searchbox', { name: '도시 이름으로 찾기' }), '없는도시');
  expect(screen.getByText('찾는 도시가 없어요')).toBeInTheDocument();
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
  ).toEqual(['🍜', '🍰', '🌃', '⛪', '⚓', '🏮']);
});

it('도시 행사 [하트]는 저장 탭, [+]는 여행 고르기 — 그 나라 여행 먼저, 행사와 겹치는 날 (2026-12-17)', async () => {
  const { itemRepo } = await import('../../data/repositories/itemRepo');
  const { savedPlaceRepo } = await import('../../data/repositories/savedPlaceRepo');
  await tripRepo.create(kyoto);
  const munich = await tripRepo.create({
    ...kyoto,
    title: '뮌헨 가을',
    destinations: [{ name: '뮌헨', kind: 'city' as const, countryCode: 'DE' }],
    timezone: 'Europe/Berlin',
    startDate: '2027-09-20',
    endDate: '2027-09-22',
  });
  const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
  renderAt('/city-events?q=뮌');
  await screen.findByText('옥토버페스트');
  await user.click(screen.getByRole('button', { name: '옥토버페스트 저장' }));
  await vi.waitFor(async () =>
    expect((await savedPlaceRepo.listActive()).map((p) => p.name)).toContain('옥토버페스트'),
  );
  const [saved] = await savedPlaceRepo.listActive();
  expect(saved).toMatchObject({ kind: 'activity', countryCode: 'DE' });
  expect(saved!.memo).toContain('https://www.oktoberfest.de/');

  await user.click(screen.getByRole('button', { name: '옥토버페스트 일정에 넣기' }));
  const sheet = await screen.findByRole('dialog', { name: '어디에 넣을까요' });
  // 여행 목록은 시트가 열린 뒤 읽힌다
  const titles = (await within(sheet).findAllByText(/여름|가을/)).map((n) => n.textContent);
  expect(titles).toEqual(['뮌헨 가을', '교토 여름']);
  await user.click(within(sheet).getByRole('button', { name: /^1일차 09\.20/ }));
  await vi.waitFor(async () => {
    const [item] = await itemRepo.listByTrip(munich.id);
    expect(item).toMatchObject({
      date: '2027-09-20',
      kind: 'activity',
      title: '옥토버페스트',
      url: 'https://www.oktoberfest.de/',
    });
    expect(item!.memo).toContain('축제 기간');
  });
});
