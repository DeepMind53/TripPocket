import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { Booking } from '@trippocket/shared';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { routes } from '../../app/router';
import { resetLocalDb } from '../../data/dev';
import { setLab } from '../../data/labsStore';
import { checklistRepo } from '../../data/repositories/checklistRepo';
import { tripRepo } from '../../data/repositories/tripRepo';
import { Toaster } from '../../shared/ui';
import { CheckinOpenLine } from './CheckinOpenLine';

/** 실험실 2차: 컨셉 맞춤 준비물·온라인 체크인 열림·빠른 시각·초성으로 찾기 (2026-12-14) */
const renderAt = (path: string) =>
  render(
    <>
      <RouterProvider router={createMemoryRouter(routes, { initialEntries: [path] })} />
      <Toaster />
    </>,
  );

beforeEach(async () => {
  await resetLocalDb();
  localStorage.removeItem('tp-labs');
});
afterEach(() => {
  cleanup();
  for (const id of ['conceptPacking', 'checkinOpen', 'quickTimes', 'chosungSearch'] as const)
    setLab(id, false, { silent: true });
  vi.useRealTimers();
});

it('컨셉 맞춤 준비물: 켜고 컨셉이 있으면 버튼, 이미 있는 것은 빼고 초안에 넣는다', async () => {
  const trip = await tripRepo.create({
    title: '다낭',
    destinations: [{ name: '다낭', kind: 'city', countryCode: 'VN' }],
    startDate: '2099-01-01',
    endDate: '2099-01-03',
    timezone: 'Asia/Ho_Chi_Minh',
    cover: { emoji: '🏖️', mark: 'concept:rest' },
  });
  await checklistRepo.add(trip.id, 'packing', { text: '선크림' });
  const user = userEvent.setup();
  renderAt(`/trips/${trip.id}/checklist`);
  await screen.findByLabelText('준비물 추가');
  expect(screen.queryByRole('button', { name: /휴양 준비물 넣기/ })).toBeNull();
  cleanup();
  setLab('conceptPacking', true, { silent: true });
  renderAt(`/trips/${trip.id}/checklist`);
  await user.click(await screen.findByRole('button', { name: /휴양 준비물 넣기/ }));
  expect(await screen.findByText(/준비물 5개를 넣었어요/)).toBeInTheDocument();
  expect(screen.getByRole('checkbox', { name: '수영복' })).toBeInTheDocument();
  expect(screen.getAllByRole('checkbox', { name: '선크림' })).toHaveLength(1);
});

const flight = (date: string, time: string) =>
  ({
    id: 'b',
    tripId: 't',
    kind: 'flight',
    title: '대한항공',
    start: { date, time, timezone: 'Asia/Seoul', place: 'ICN' },
    details: { flightNo: 'KE703' },
  }) as unknown as Booking;

it('온라인 체크인 열림: 출발 24시간 안이면 안내와 구글 검색, 꺼져 있거나 멀면 없음', () => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-12-19T03:00:00Z'));
  const { rerender, container } = render(
    <CheckinOpenLine booking={flight('2026-12-20', '09:00')} />,
  );
  expect(container).toBeEmptyDOMElement();
  setLab('checkinOpen', true, { silent: true });
  rerender(<CheckinOpenLine booking={flight('2026-12-20', '09:00')} />);
  expect(screen.getByText('온라인 체크인이 열렸을 거예요')).toBeInTheDocument();
  expect(screen.getByText('출발까지 21시간')).toBeInTheDocument();
  expect(screen.getByRole('link', { name: /체크인 찾아보기/ }).getAttribute('href')).toBe(
    `https://www.google.com/search?q=${encodeURIComponent('KE703 온라인 체크인')}`,
  );
  rerender(<CheckinOpenLine booking={flight('2026-12-25', '09:00')} />);
  expect(screen.queryByText('온라인 체크인이 열렸을 거예요')).toBeNull();
});

it('빠른 시각: 켜면 시각 버튼, 누르면 시작 시각이 들어간다', async () => {
  setLab('quickTimes', true, { silent: true });
  const trip = await tripRepo.create({
    title: '도쿄',
    destinations: [{ name: '도쿄', kind: 'city', countryCode: 'JP' }],
    startDate: '2099-01-01',
    endDate: '2099-01-03',
    timezone: 'Asia/Tokyo',
    cover: {},
  });
  const user = userEvent.setup();
  renderAt(`/trips/${trip.id}/plan?day=1`);
  await user.click(await screen.findByRole('button', { name: '일정 추가' }));
  const form = await screen.findByRole('dialog', { name: '일정 추가' });
  const group = within(form).getByRole('group', { name: '빠른 시각' });
  await user.click(within(group).getByRole('button', { name: '15:00' }));
  expect(within(group).getByRole('button', { name: '15:00' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
});

it('초성으로 찾기: 켜면 설정 검색이 초성으로도 찾는다', async () => {
  const user = userEvent.setup();
  renderAt('/settings');
  const box = await screen.findByRole('searchbox', { name: '설정 검색' });
  await user.type(box, 'ㄱㅊ');
  expect(screen.queryByRole('list', { name: '설정 검색' })).toBeNull();
  cleanup();
  setLab('chosungSearch', true, { silent: true });
  renderAt('/settings');
  await user.type(await screen.findByRole('searchbox', { name: '설정 검색' }), 'ㄱㅊ');
  const found = screen.getByRole('list', { name: '설정 검색' });
  expect(within(found).getAllByRole('link').length).toBeGreaterThan(0);
});
