import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { routes } from '../../app/router';
import { resetLocalDb, seedSampleTrip } from '../../data/dev';
import { bookingRepo } from '../../data/repositories/bookingRepo';
import { checklistRepo } from '../../data/repositories/checklistRepo';
import { settingsRepo } from '../../data/repositories/settingsRepo';

beforeEach(async () => {
  await resetLocalDb();
});

it('여행 전 홈: 준비 현황 4장(준비물·예약·날씨 정보·환율) + AI 추천, 숙소 없으면 확인 표시', async () => {
  const tripId = await seedSampleTrip(); // 3일 뒤 출발
  await checklistRepo.add(tripId, 'packing', { text: '여권' });
  render(<RouterProvider router={createMemoryRouter(routes, { initialEntries: ['/'] })} />);
  const prep = await screen.findByRole('region', { name: '준비 현황' });
  // 출발 7일 안 + 할 일(숙소 없음)이 남아 처음부터 펼침 (docs/31 E1)
  const summary = within(prep).getByRole('button', { name: /준비 현황/ });
  await waitFor(() => expect(summary).toHaveTextContent('0/1'));
  // 확인할 것은 점 대신 글자로 (2026-11-23)
  expect(summary).toHaveTextContent('숙소 없음');
  await waitFor(() => expect(summary).toHaveAttribute('aria-expanded', 'true'));
  for (const name of ['준비물', '예약', '날씨 정보', '환율'])
    expect(within(prep).getByRole('link', { name: new RegExp(name) })).toBeInTheDocument();
  expect(within(prep).getByRole('link', { name: /예약/ })).toHaveAttribute(
    'href',
    `/trips/${tripId}/bookings`,
  );
  expect(within(prep).getByRole('link', { name: /날씨 정보/ })).toHaveAttribute(
    'href',
    `/trips/${tripId}/weather`,
  );
  expect(within(prep).getByText('숙소 예약이 없어요')).toBeInTheDocument();
  expect(within(prep).getAllByRole('img', { name: '확인이 필요해요' }).length).toBeGreaterThan(0);
  expect(within(prep).getByRole('link', { name: /AI 추천 받기/ })).toHaveAttribute(
    'href',
    `/ai?trip=${tripId}`,
  );
  // 접으면 그 여행은 접힌 채 기억
  fireEvent.click(summary);
  expect(summary).toHaveAttribute('aria-expanded', 'false');
  expect(localStorage.getItem('tp-prep-closed')).toContain(tripId);
});

it('홈 예약은 종류마다 개수, 환율은 기준 날짜·2주 최고·최저 (2026-12-17 사용자 요청)', async () => {
  const tripId = await seedSampleTrip(); // 도쿄, 3일 뒤 출발
  const start = { date: '2099-01-01' };
  await bookingRepo.create({ tripId, kind: 'car', title: '아쿠아', start });
  await bookingRepo.create({ tripId, kind: 'ticket', title: '팀랩', start });
  await bookingRepo.create({ tripId, kind: 'ticket', title: '디즈니', start });
  await settingsRepo.set('fxCache', {
    source: 'currency-api',
    date: '2026-12-10',
    fetchedAt: new Date().toISOString(),
    rates: { JPY: 9.4 },
  });
  vi.stubGlobal('fetch', async (url: string) =>
    String(url).includes('/api/labs/fx-trend/JPY')
      ? Response.json({
          days: [
            { date: '2026-12-08', rate: 9.5 },
            { date: '2026-12-09', rate: 9.3 },
            { date: '2026-12-10', rate: 9.4 },
          ],
        })
      : Response.json({}),
  );
  render(<RouterProvider router={createMemoryRouter(routes, { initialEntries: ['/'] })} />);
  const prep = await screen.findByRole('region', { name: '준비 현황' });
  const bookings = await within(prep).findByRole('link', { name: /^예약/ });
  await waitFor(() => expect(bookings).toHaveTextContent('항공 0 · 숙소 0 · 렌터카 1 · 티켓 2'));
  const fx = within(prep).getByRole('link', { name: /^환율/ });
  await waitFor(() => expect(fx).toHaveTextContent('(26.12.10)'));
  expect(fx).toHaveTextContent('100 JPY = 940원');
  await waitFor(() => expect(fx).toHaveTextContent('2주 최고대비-10원'));
  expect(fx).toHaveTextContent('2주 최저대비+10원');
  vi.unstubAllGlobals();
});

it('여행 중 홈: 다음 일정 카드도 여행 모드처럼 [도보|대중교통|자동차]·[새로고침 n회 남음]·출발까지, [길찾기]·[일정 보기]는 그대로', async () => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-11-03T01:35:00Z')); // 오사카 10:35
  vi.stubGlobal('fetch', async () => Response.json({}));
  const { tripRepo } = await import('../../data/repositories/tripRepo');
  const { itemRepo } = await import('../../data/repositories/itemRepo');
  const trip = await tripRepo.create({
    title: '오사카',
    destinations: [{ name: '오사카', kind: 'city', countryCode: 'JP' }],
    startDate: '2026-11-03',
    endDate: '2026-11-04',
    timezone: 'Asia/Tokyo',
    cover: {},
  });
  for (const [title, startTime, lat] of [
    ['도톤보리', '09:00', 34.6687],
    ['오사카성', '11:00', 34.67],
  ] as const)
    await itemRepo.create({
      tripId: trip.id,
      date: '2026-11-03',
      kind: 'place',
      title,
      startTime,
      place: { name: title, coords: { lat, lng: 135.502 } },
    });
  render(<RouterProvider router={createMemoryRouter(routes, { initialEntries: ['/'] })} />);
  const legs = await screen.findByRole('radiogroup', { name: '이동 수단' });
  for (const name of ['도보', '대중교통', '자동차'])
    expect(within(legs).getByRole('radio', { name })).toBeInTheDocument();
  expect(screen.getByRole('button', { name: /새로고침/ })).toBeInTheDocument();
  expect(screen.getByText('후 출발')).toBeInTheDocument();
  expect(await screen.findByText(/^\(도보 직선거리 약 \d+분\)$/)).toBeInTheDocument();
  expect(screen.getByRole('button', { name: '길찾기' })).toBeInTheDocument();
  expect(screen.getByRole('link', { name: '일정 보기' })).toBeInTheDocument();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it('비행기 타는 동안: 도착 공항은 건너뛰고 그 뒤 일정이 다음 일정 (2026-12-29 사용자 요청)', async () => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-12-29T03:29:00Z')); // 타이베이 11:29
  vi.stubGlobal('fetch', async () => Response.json({}));
  const { tripRepo } = await import('../../data/repositories/tripRepo');
  const { itemRepo } = await import('../../data/repositories/itemRepo');
  const { planDraftsFromBooking } = await import('../../domain/bookingPlan');
  const trip = await tripRepo.create({
    title: '타이베이',
    destinations: [{ name: '타이베이', kind: 'city', countryCode: 'TW' }],
    startDate: '2026-12-29',
    endDate: '2027-01-01',
    timezone: 'Asia/Taipei',
    cover: {},
  });
  const date = '2026-12-29';
  const flight = await bookingRepo.create({
    tripId: trip.id,
    kind: 'flight',
    title: 'RF511',
    start: { date, time: '08:45', place: 'CJJ' },
    end: { date, time: '10:30', place: 'TPE' },
  });
  for (const d of planDraftsFromBooking(flight, (a) => `${a} 도착`))
    await itemRepo.create({ tripId: trip.id, ...d });
  await itemRepo.create({
    tripId: trip.id,
    date,
    kind: 'place',
    title: '숙소 가기',
    startTime: '15:00',
    place: { name: '숙소 가기', coords: { lat: 25.05, lng: 121.52 } },
  });
  render(<RouterProvider router={createMemoryRouter(routes, { initialEntries: ['/'] })} />);
  const card = await screen.findByRole('region', { name: '다음 일정' });
  await waitFor(() => expect(card).toHaveTextContent('숙소 가기'));
  expect(card).not.toHaveTextContent('도착');
  expect(card).not.toHaveTextContent('지금 나가요');
  // 오늘 일정표에는 그대로 있다
  expect(screen.getByText(/ 도착$/)).toBeInTheDocument();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});
