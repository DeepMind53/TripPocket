import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { Trip } from '@trippocket/shared';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { routes } from '../../app/router';
import { resetLocalDb } from '../../data/dev';
import { tripRepo } from '../../data/repositories/tripRepo';
import { FestivalPick } from './FestivalPick';

/** 일정 추가 [축제·행사] (2026-12-14 사용자 요청) */
const renderAt = (path: string) =>
  render(<RouterProvider router={createMemoryRouter(routes, { initialEntries: [path] })} />);

let opened: string[] = [];
beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-12-13T01:00:00Z'));
  await resetLocalDb();
  opened = [];
  vi.stubGlobal('open', (url: string) => {
    opened.push(url);
    return null;
  });
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it('국내: 그날 여행지 주변 축제를 팝업으로, + 를 누르면 이름·주소를 채우고 검색 창은 열지 않는다', async () => {
  vi.stubGlobal('fetch', async (url: string) =>
    url === '/api/info/festivals'
      ? Response.json({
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
        })
      : Response.json({}, { status: 404 }),
  );
  const trip = await tripRepo.create({
    title: '진주',
    destinations: [
      { name: '진주', kind: 'city', countryCode: 'KR', coords: { lat: 35.18, lng: 128.1 } },
    ],
    startDate: '2027-01-05',
    endDate: '2027-01-06',
    timezone: 'Asia/Seoul',
    cover: { emoji: '🏮' },
  });
  const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
  renderAt(`/trips/${trip.id}/plan?day=1`);
  await user.click(await screen.findByRole('button', { name: '일정 추가' }));
  const form = await screen.findByRole('dialog', { name: '일정 추가' });
  await user.click(within(form).getByRole('button', { name: '축제·행사' }));
  await user.click(await screen.findByRole('button', { name: '진주남강유등축제 일정에 넣기' }));
  expect(within(form).getByDisplayValue('진주남강유등축제')).toBeInTheDocument();
  expect(within(form).getByDisplayValue('경남 진주시 남강로')).toBeInTheDocument();
  expect(within(form).getByDisplayValue(/축제 기간/)).toBeInTheDocument();
  expect(opened).toEqual([]);
});

it('해외: 앱 안 도시 행사, + 를 누르면 기간·설명을 넘기고 장소는 구글 검색으로', async () => {
  const trip = {
    id: 't',
    title: '교토 여름',
    destinations: [
      { name: '교토', kind: 'city', countryCode: 'JP', coords: { lat: 35.011, lng: 135.768 } },
    ],
    startDate: '2027-07-15',
    endDate: '2027-07-18',
    timezone: 'Asia/Tokyo',
    cover: { emoji: '⛩️' },
  } as unknown as Trip;
  const onPick = vi.fn();
  const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
  render(<FestivalPick trip={trip} date="2027-07-17" onPick={onPick} />);
  await user.click(screen.getByRole('button', { name: '축제·행사' }));
  const add = await screen.findByRole('button', { name: /기온 마쓰리.*일정에 넣기/ });
  await user.click(add);
  expect(onPick).toHaveBeenCalledWith(
    expect.objectContaining({
      title: expect.stringMatching(/기온 마쓰리/),
      memo: expect.stringMatching(/^축제 기간/),
    }),
  );
  expect(onPick.mock.calls[0]![0]).not.toHaveProperty('coords');
  expect(opened[0]).toMatch(/^https:\/\/www\.google\.com\/search\?q=/);
  expect(decodeURIComponent(opened[0]!)).toContain('교토');
});

it('그날 행사가 없으면 검색 링크 (국내 네이버)', async () => {
  vi.stubGlobal('fetch', async () => Response.json({ festivals: [] }));
  const trip = {
    id: 't',
    title: '진주',
    destinations: [
      { name: '진주', kind: 'city', countryCode: 'KR', coords: { lat: 35.18, lng: 128.1 } },
    ],
    startDate: '2027-03-05',
    endDate: '2027-03-06',
    timezone: 'Asia/Seoul',
    cover: { emoji: '🏮' },
  } as unknown as Trip;
  const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
  render(<FestivalPick trip={trip} date="2027-03-05" onPick={() => {}} />);
  await user.click(screen.getByRole('button', { name: '축제·행사' }));
  expect(await screen.findByText('이날 여행지 주변 축제·행사가 없어요')).toBeInTheDocument();
  expect(screen.getByRole('link', { name: '네이버에서 찾아보기' }).getAttribute('href')).toMatch(
    /^https:\/\/search\.naver\.com/,
  );
});

it('가고 싶은 곳(날짜 없음): 여행 기간 전체로 찾는다 (2026-12-17 사용자 요청)', async () => {
  const asked: string[] = [];
  vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
    asked.push(String(init?.body ?? url));
    return Response.json({ festivals: [] });
  });
  const trip = {
    id: 't',
    title: '진주',
    destinations: [
      { name: '진주', kind: 'city', countryCode: 'KR', coords: { lat: 35.18, lng: 128.1 } },
    ],
    startDate: '2027-03-05',
    endDate: '2027-03-08',
    timezone: 'Asia/Seoul',
    cover: { emoji: '🏮' },
  } as unknown as Trip;
  const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
  render(<FestivalPick trip={trip} date={null} onPick={() => {}} />);
  await user.click(screen.getByRole('button', { name: '축제·행사' }));
  expect(await screen.findByText(/여행 기간에 여행지 주변/)).toBeInTheDocument();
  expect(screen.getByRole('dialog', { name: '여행 기간 축제·행사' })).toBeInTheDocument();
  expect(asked.join(' ')).toMatch(/2027-03-05.*2027-03-08|2027-03-08.*2027-03-05/);
});
