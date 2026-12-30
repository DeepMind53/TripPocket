import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { Booking, ItineraryItem, Trip } from '@trippocket/shared';
import { createMemoryRouter, MemoryRouter, RouterProvider } from 'react-router';
import { routes } from '../../app/router';
import { db } from '../../data/db';
import { resetLocalDb } from '../../data/dev';
import { bookingRepo } from '../../data/repositories/bookingRepo';
import { checklistRepo } from '../../data/repositories/checklistRepo';
import { itemRepo } from '../../data/repositories/itemRepo';
import { tripRepo } from '../../data/repositories/tripRepo';
import { Toaster } from '../../shared/ui';
import { BookingFormSheet } from '../bookings/BookingFormSheet';
import { CustomEssentials } from '../essentials/CustomEssentials';
import { DayNoteField } from './DayNoteField';
import { DayPlanSheet } from './DayPlanSheet';
import { ItemFormSheet } from './ItemFormSheet';

/** 2026-12-30 전수검사 묶음 1 — 폼을 연 사이 바뀐 것을 덮지 않고, 쓰던 글이 조용히 사라지지 않는지 */
let trip: Trip;
beforeEach(async () => {
  await resetLocalDb();
  trip = await tripRepo.create({
    title: '도쿄',
    destinations: [{ name: '도쿄', kind: 'city', countryCode: 'JP' }],
    startDate: '2099-01-01',
    endDate: '2099-01-03',
    timezone: 'Asia/Tokyo',
    cover: { emoji: '🗼' },
  });
});
afterEach(() => vi.restoreAllMocks());

const noop = () => {};
const itemForm = (item: ItineraryItem | undefined) => (
  <MemoryRouter>
    <ItemFormSheet open onOpenChange={noop} tripId={trip.id} date="2099-01-01" item={item} />
    <Toaster />
  </MemoryRouter>
);

it('일정: 고친 칸만 저장하고, 실행 취소도 그 칸만 되돌린다', async () => {
  const user = userEvent.setup();
  const item = await itemRepo.create({
    tripId: trip.id,
    date: '2099-01-01',
    kind: 'place',
    title: '센소지',
    memo: '처음',
  });
  render(itemForm(item));
  const name = await screen.findByDisplayValue('센소지');
  // 연 사이 다른 기기에서 메모가 바뀌었다
  await itemRepo.update(item.id, { memo: '다른 기기' });
  await user.clear(name);
  await user.type(name, '아사쿠사');
  await user.click(screen.getByRole('button', { name: '저장' }));
  await waitFor(async () =>
    expect(await itemRepo.get(item.id)).toMatchObject({ title: '아사쿠사', memo: '다른 기기' }),
  );
  await user.click(await screen.findByRole('button', { name: '실행 취소' }));
  await waitFor(async () =>
    expect(await itemRepo.get(item.id)).toMatchObject({ title: '센소지', memo: '다른 기기' }),
  );
});

it('일정: 고치는 사이 지워져도 쓰던 글이 남는다', async () => {
  const user = userEvent.setup();
  const item = await itemRepo.create({
    tripId: trip.id,
    date: '2099-01-01',
    kind: 'place',
    title: '센소지',
  });
  const { rerender } = render(itemForm(item));
  await user.type(await screen.findByDisplayValue('센소지'), ' 야경');
  rerender(itemForm(undefined));
  expect(screen.getByDisplayValue('센소지 야경')).toBeInTheDocument();
});

it('예약: 고친 칸만 저장한다', async () => {
  const user = userEvent.setup();
  const b: Booking = await bookingRepo.create({
    tripId: trip.id,
    kind: 'lodging',
    title: '그레이스리',
    start: { date: '2099-01-01', time: '15:00' },
    end: { date: '2099-01-03', time: '11:00' },
    memo: '처음',
  });
  render(
    <MemoryRouter>
      <BookingFormSheet open onOpenChange={noop} trip={trip} booking={b} />
    </MemoryRouter>,
  );
  const name = await screen.findByDisplayValue('그레이스리');
  await bookingRepo.update(b.id, { memo: '다른 기기', start: { date: '2099-01-02' } });
  await user.type(name, ' 호텔');
  await user.click(screen.getByRole('button', { name: '저장' }));
  await waitFor(async () =>
    expect(await bookingRepo.get(b.id)).toMatchObject({
      title: '그레이스리 호텔',
      memo: '다른 기기',
      start: { date: '2099-01-02' },
    }),
  );
});

it('여행 설정: 이름만 고치면 그사이 바뀐 기간은 그대로', async () => {
  const user = userEvent.setup();
  render(
    <RouterProvider
      router={createMemoryRouter(routes, { initialEntries: [`/trips/${trip.id}/settings`] })}
    />,
  );
  const name = await screen.findByDisplayValue('도쿄');
  await tripRepo.update(trip.id, { startDate: '2099-02-01', endDate: '2099-02-03' });
  await user.type(name, ' 겨울');
  await user.click(screen.getByRole('button', { name: '저장' }));
  await waitFor(async () =>
    expect(await tripRepo.get(trip.id)).toMatchObject({
      title: '도쿄 겨울',
      startDate: '2099-02-01',
      endDate: '2099-02-03',
      cover: { emoji: '🗼' },
    }),
  );
});

describe('하루 한 줄', () => {
  it('쓰는 중에 저장된 글이 바뀌어도 쓰던 글이 남고, 화면이 사라질 때 저장한다', async () => {
    const user = userEvent.setup();
    const field = (saved: string) => (
      <DayNoteField tripId={trip.id} date="2099-01-01" saved={saved} />
    );
    const { rerender, unmount } = render(field(''));
    await user.type(screen.getByRole('textbox'), '맑음');
    rerender(field('다른 기기 글'));
    expect(screen.getByRole('textbox')).toHaveValue('맑음');
    unmount();
    await waitFor(async () =>
      expect((await db.dayNotes.toArray()).map((n) => n.text)).toEqual(['맑음']),
    );
  });
  it('쓰는 중이 아니면 새 글로 바뀐다', () => {
    const field = (saved: string) => (
      <DayNoteField tripId={trip.id} date="2099-01-01" saved={saved} />
    );
    const { rerender } = render(field('처음'));
    rerender(field('나중'));
    expect(screen.getByRole('textbox')).toHaveValue('나중');
  });
});

it('Plan B: 이름을 쓰다 닫아도 저장되고, 옛 목록으로 다른 플랜을 덮지 않는다', async () => {
  const plan = (id: string, name: string) => ({
    id,
    date: '2099-01-01',
    name,
    match: 'any' as const,
    conditions: [{ type: 'weather' as const, weather: ['rain' as const] }],
  });
  const [p1, p2] = [
    plan('01900000-0000-7000-8000-000000000001', '하나'),
    plan('01900000-0000-7000-8000-000000000002', '둘'),
  ];
  const stale = await tripRepo.update(trip.id, { dayPlans: [p1] });
  const user = userEvent.setup();
  const { unmount } = render(
    <MemoryRouter>
      <DayPlanSheet
        open
        onOpenChange={noop}
        trip={stale}
        date="2099-01-01"
        title="1일차"
        info={{ plans: [p1], plan: undefined, by: 'base' } as never}
        canEdit
      />
    </MemoryRouter>,
  );
  const manage = await screen.findByRole('heading', { name: '플랜 만들기' });
  await user.click(manage.parentElement!.querySelector('button')!);
  // 화면이 아직 모르는 새 플랜
  await tripRepo.update(trip.id, { dayPlans: [p1, p2] });
  await user.type(screen.getByDisplayValue('하나'), ' 실내');
  unmount();
  await waitFor(async () =>
    expect((await tripRepo.get(trip.id))?.dayPlans?.map((p) => p.name)).toEqual([
      '하나 실내',
      '둘',
    ]),
  );
});

it('필수 항목 추가가 실패하면 쓴 글이 남는다', async () => {
  const user = userEvent.setup();
  vi.spyOn(checklistRepo, 'addCustomEssential').mockRejectedValueOnce(new Error('x'));
  render(
    <>
      <CustomEssentials tripId={trip.id} items={[]} />
      <Toaster />
    </>,
  );
  const input = screen.getByRole('textbox');
  await user.type(input, '멀티탭{Enter}');
  expect(await screen.findByText(/저장하지 못했어요/)).toBeInTheDocument();
  expect(input).toHaveValue('멀티탭');
  await user.type(input, '{Enter}');
  await waitFor(() => expect(input).toHaveValue(''));
});
