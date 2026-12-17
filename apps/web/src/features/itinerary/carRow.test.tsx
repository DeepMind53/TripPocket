import { render, screen } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { routes } from '../../app/router';
import { resetLocalDb } from '../../data/dev';
import { bookingRepo } from '../../data/repositories/bookingRepo';
import { tripRepo } from '../../data/repositories/tripRepo';

afterEach(() => vi.unstubAllGlobals());

it('렌터카 대여·반납 일정 줄에 지점 이름이 보인다 (2026-12-17 사용자 제보)', async () => {
  await resetLocalDb();
  vi.stubGlobal('fetch', async () => Response.json({}));
  const trip = await tripRepo.create({
    title: '제주',
    destinations: [{ name: '제주', kind: 'city', countryCode: 'KR' }],
    startDate: '2027-05-07',
    endDate: '2027-05-08',
    timezone: 'Asia/Seoul',
    cover: {},
  });
  // 주소 없이 지점 이름만 있는 예전 예약도
  await bookingRepo.create({
    tripId: trip.id,
    kind: 'car',
    title: 'EV9',
    start: { date: '2027-05-07', time: '11:00', place: 'SK렌터카 제주지점' },
    end: { date: '2027-05-08', time: '15:00', place: '제주공항점', address: '제주시 공항로 2' },
  });
  render(
    <RouterProvider
      router={createMemoryRouter(routes, { initialEntries: [`/trips/${trip.id}/plan?day=all`] })}
    />,
  );
  expect(await screen.findByText('렌터카 대여')).toBeInTheDocument();
  expect(await screen.findByText(/SK렌터카 제주지점/)).toBeInTheDocument();
  expect(await screen.findByText('렌터카 반납')).toBeInTheDocument();
  expect(await screen.findByText(/제주공항점/)).toBeInTheDocument();
});
