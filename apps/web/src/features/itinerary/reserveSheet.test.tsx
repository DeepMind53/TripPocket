import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { routes } from '../../app/router';
import { resetLocalDb } from '../../data/dev';
import { setLab } from '../../data/labsStore';
import { bookingRepo } from '../../data/repositories/bookingRepo';
import { tripRepo } from '../../data/repositories/tripRepo';
import { Toaster } from '../../shared/ui';

beforeEach(async () => {
  await resetLocalDb();
  vi.stubGlobal('fetch', async () => Response.json({}, { status: 404 }));
});
afterEach(() => {
  setLab('restaurantReserve', false, { silent: true });
  vi.unstubAllGlobals();
});

const base = { timezone: 'Asia/Seoul', cover: {}, destinations: [] as never[] };

it('음식점 예약 앱 (실험실, 2026-12-04): 실험실을 켜야 보이고, 링크를 붙이면 그 앱만 바로 열기', async () => {
  const trip = await tripRepo.create({
    ...base,
    title: '서울',
    startDate: '2099-01-01',
    endDate: '2099-01-02',
  });
  const b = await bookingRepo.create({
    tripId: trip.id,
    kind: 'restaurant',
    title: '을지면옥',
    start: { date: '2099-01-01', time: '12:00' },
  });
  const show = () =>
    render(
      <>
        <RouterProvider
          router={createMemoryRouter(routes, { initialEntries: [`/trips/${trip.id}/bookings`] })}
        />
        <Toaster />
      </>,
    );
  const first = show();
  await screen.findByRole('button', { name: /을지면옥/ });
  expect(screen.queryByRole('button', { name: '예약하기' })).not.toBeInTheDocument();
  first.unmount();

  setLab('restaurantReserve', true, { silent: true });
  show();
  const user = userEvent.setup();
  await user.click(await screen.findByRole('button', { name: '예약하기' }));
  const sheet = await screen.findByRole('dialog', { name: '예약 앱 고르기' });
  expect(
    within(sheet).getByRole('button', { name: '네이버, 가게 이름으로 찾기' }),
  ).toBeInTheDocument();
  expect(
    within(sheet).getByRole('button', { name: '테이블링, 가게 이름으로 찾기' }),
  ).toBeInTheDocument();

  // 모르는 주소는 거절
  const input = within(sheet).getByLabelText('가게 링크 붙이기');
  await user.type(input, 'https://example.com/a');
  await user.click(within(sheet).getByRole('button', { name: '저장' }));
  expect(await screen.findByText(/링크만 붙일 수 있어요/)).toBeInTheDocument();

  await user.clear(input);
  await user.type(input, '을지면옥 https://app.catchtable.co.kr/ct/shop/abc');
  await user.click(within(sheet).getByRole('button', { name: '저장' }));
  await waitFor(async () =>
    expect((await bookingRepo.get(b.id))?.reserveLinks).toEqual({
      catchtable: 'https://app.catchtable.co.kr/ct/shop/abc',
    }),
  );
  expect(
    await within(sheet).findByRole('button', { name: '캐치테이블, 예약 화면 바로 열기' }),
  ).toBeInTheDocument();
  expect(within(sheet).getByText('캐치테이블 링크를 붙여 뒀어요')).toBeInTheDocument();
  await user.click(within(sheet).getByRole('button', { name: '캐치테이블 링크 빼기' }));
  await waitFor(async () => expect((await bookingRepo.get(b.id))?.reserveLinks).toBeUndefined());
});
