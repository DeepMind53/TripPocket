import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { Trip } from '@trippocket/shared';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { routes } from '../../app/router';
import { resetLocalDb } from '../../data/dev';
import { LABS, setLab } from '../../data/labsStore';
import { bookingRepo } from '../../data/repositories/bookingRepo';
import { checklistRepo } from '../../data/repositories/checklistRepo';
import { itemRepo } from '../../data/repositories/itemRepo';
import { tripRepo } from '../../data/repositories/tripRepo';
import { setUndoDuration, snackbar, Toaster } from '../../shared/ui';
import { timeOf, typeTime } from '../../test/time';
import { CheckoutChecks } from '../itinerary/CheckoutChecks';
import { DayWeatherLines } from '../itinerary/DayWeatherLines';
import { TempRangeBar } from '../weather/TempRangeBar';

/** 실험실 5차 화면 (2026-12-24) */
let trip: Trip;

beforeEach(async () => {
  await resetLocalDb();
  localStorage.removeItem('tp-labs');
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-10-22T03:00:00Z'));
  trip = await tripRepo.create({
    title: '도쿄',
    destinations: [{ name: '도쿄', kind: 'city', countryCode: 'JP' }],
    startDate: '2026-10-24',
    endDate: '2026-10-28',
    timezone: 'Asia/Tokyo',
    cover: {},
  });
});
afterEach(() => {
  cleanup();
  for (const id of LABS) setLab(id, false, { silent: true });
  vi.useRealTimers();
});

const renderAt = (path: string) =>
  render(
    <>
      <RouterProvider router={createMemoryRouter(routes, { initialEntries: [path] })} />
      <Toaster />
    </>,
  );

it('시각 맞춰 끼워 넣기 · 머무는 시간 칩 · 계속 추가', async () => {
  for (const id of ['timeInsert', 'stayChips', 'addAnother'] as const)
    setLab(id, true, { silent: true });
  const d = '2026-10-24';
  await itemRepo.create({
    tripId: trip.id,
    date: d,
    kind: 'place',
    title: '츠키지',
    startTime: '09:00',
  });
  await itemRepo.create({
    tripId: trip.id,
    date: d,
    kind: 'place',
    title: '스카이트리',
    startTime: '15:00',
  });
  const user = userEvent.setup();
  renderAt(`/trips/${trip.id}/plan?day=1`);
  const day = await screen.findByRole('region', { name: /^1일차/ });
  await user.click(within(day).getByRole('button', { name: /일정 추가/ }));
  const sheet = await screen.findByRole('dialog', { name: '일정 추가' });
  await user.type(within(sheet).getByLabelText('이름'), '센소지');
  await typeTime(user, within(sheet).getByLabelText('시작'), '12:00');
  await user.click(within(sheet).getByRole('button', { name: '+1시간' }));
  expect(timeOf(within(sheet).getByLabelText('종료'))).toBe('13:00');
  await user.click(within(sheet).getByRole('button', { name: '저장하고 하나 더' }));
  // 시트는 열린 채로, 이름은 비우고 시작은 방금 일정이 끝난 뒤
  await waitFor(() => expect(within(sheet).getByLabelText('이름')).toHaveValue(''));
  expect(timeOf(within(sheet).getByLabelText('시작'))).toBe('13:00');
  const titles = (await itemRepo.listByTrip(trip.id)).map((i) => i.title);
  expect(titles).toEqual(['츠키지', '센소지', '스카이트리']);
});

it('고친 내용 되돌리기: 저장 알림의 [실행 취소]로 전 값', async () => {
  setLab('editUndo', true, { silent: true });
  const item = await itemRepo.create({
    tripId: trip.id,
    date: '2026-10-24',
    kind: 'place',
    title: '센소지',
  });
  const user = userEvent.setup();
  const router = createMemoryRouter(routes, { initialEntries: [`/trips/${trip.id}/plan?day=1`] });
  render(
    <>
      <RouterProvider router={router} />
      <Toaster />
    </>,
  );
  await screen.findByRole('region', { name: /^1일차/ });
  await act(() =>
    router.navigate(`/trips/${trip.id}/plan?day=1`, {
      state: { sheet: 'item-form', arg: { date: '2026-10-24', itemId: item.id } },
    }),
  );
  const sheet = await screen.findByRole('dialog', { name: '일정 편집' });
  const name = within(sheet).getByLabelText('이름');
  await user.clear(name);
  await user.type(name, '아사쿠사');
  await user.click(within(sheet).getByRole('button', { name: '저장' }));
  await user.click(await screen.findByRole('button', { name: '실행 취소' }));
  await waitFor(async () => expect((await itemRepo.get(item.id))?.title).toBe('센소지'));
});

it('되돌리기 넉넉히: [실행 취소] 알림에 남은 시간 막대', () => {
  setUndoDuration(8000);
  try {
    const { container } = render(<Toaster />);
    act(() => void snackbar('지웠어요', { label: '실행 취소', onAction: () => {} }));
    expect(container.ownerDocument.querySelector('.tp-toast-bar')).not.toBeNull();
  } finally {
    setUndoDuration(4000);
  }
});

it('챙긴 것 아래로 · 박 수 맞춤 수량', async () => {
  setLab('checkedSink', true, { silent: true });
  setLab('nightQty', true, { silent: true });
  await checklistRepo.add(trip.id, 'packing', { text: '여권', category: '서류' });
  await checklistRepo.add(trip.id, 'packing', { text: '항공권', category: '서류' });
  const [first] = await checklistRepo.list(trip.id, 'packing');
  await checklistRepo.setChecked(first!.id, true);
  const user = userEvent.setup();
  renderAt(`/trips/${trip.id}/checklist`);
  await screen.findByRole('checkbox', { name: '항공권' });
  expect(screen.queryByRole('checkbox', { name: '여권' })).toBeNull();
  const more = screen.getByRole('button', { name: /챙김 1개/ });
  await user.click(more);
  expect(more).toHaveAttribute('aria-expanded', 'true');
  expect(screen.getByRole('checkbox', { name: '여권' })).toBeInTheDocument();
  // 4박 여행: 해외 기본 템플릿의 속옷·양말 → ×5
  await user.click(screen.getByRole('button', { name: '템플릿 불러오기·관리' }));
  const sheet = await screen.findByRole('dialog', { name: '템플릿' });
  await user.click(await within(sheet).findByRole('button', { name: '해외 기본 불러오기' }));
  expect(await screen.findByRole('checkbox', { name: '속옷·양말 ×5' })).toBeInTheDocument();
});

it('지난 예약 도장: 끝난 예약은 도장을 찍고 아래로', async () => {
  setLab('pastStamp', true, { silent: true });
  await bookingRepo.create({
    tripId: trip.id,
    kind: 'flight',
    title: '지난 편',
    start: { date: '2026-10-21', time: '10:00', timezone: 'Asia/Seoul' },
  });
  await bookingRepo.create({
    tripId: trip.id,
    kind: 'flight',
    title: '다음 편',
    start: { date: '2026-10-24', time: '10:00', timezone: 'Asia/Seoul' },
  });
  renderAt(`/trips/${trip.id}/bookings`);
  const group = await screen.findByRole('region', { name: '항공' });
  const cards = within(group).getAllByRole('listitem');
  expect(cards[0]).toHaveTextContent('다음 편');
  expect(cards[1]).toHaveTextContent('지난 편');
  expect(within(cards[1]!).getByText('탑승 완료')).toBeInTheDocument();
});

it('숙소 떠나기 전 확인 · 오늘 옷차림 · 예보 바뀐 날 · 기온 막대', async () => {
  for (const id of ['outfitTip', 'forecastShift', 'tempBar'] as const)
    setLab(id, true, { silent: true });
  const user = userEvent.setup();
  render(<CheckoutChecks date="2026-10-26" name="신주쿠 호텔" />);
  await user.click(screen.getByRole('button', { name: '여권' }));
  expect(screen.getByText('떠나기 전 확인 1/7')).toBeInTheDocument();
  expect(JSON.parse(localStorage.getItem('tp-checkout:2026-10-26:신주쿠 호텔')!)).toEqual([
    'passport',
  ]);
  cleanup();
  // 어제 본 예보: 비 10% → 오늘 50%
  localStorage.setItem(
    'tp-fc:Asia/Tokyo:2026-10-24',
    JSON.stringify({ at: '2026-10-21', cur: { max: 20, min: 9, pop: 10 } }),
  );
  render(
    <DayWeatherLines
      date="2026-10-24"
      timezone="Asia/Tokyo"
      near
      weather={{ code: 3, min: 9, max: 20, hours: { code: [3], temp: [15], pop: [50] } }}
    />,
  );
  expect(screen.getByText('긴팔 + 얇은 겉옷 + 우산 · 일교차 11°')).toBeInTheDocument();
  expect(screen.getByText('예보 바뀜 · 비 +40%p')).toBeInTheDocument();
  await waitFor(() =>
    expect(JSON.parse(localStorage.getItem('tp-fc:Asia/Tokyo:2026-10-24')!).at).toBe('2026-10-22'),
  );
  cleanup();
  render(<TempRangeBar min={9} max={20} range={{ lo: 5, hi: 25 }} />);
  expect(screen.getByRole('img', { name: '최저 9° 최고 20°' })).toBeInTheDocument();
});
