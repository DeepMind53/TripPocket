import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { Trip } from '@trippocket/shared';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { routes } from '../../app/router';
import { resetLocalDb } from '../../data/dev';
import { resetSettings, updateSettings } from '../../data/settingsStore';
import { checklistRepo } from '../../data/repositories/checklistRepo';
import { itemRepo } from '../../data/repositories/itemRepo';
import { tripRepo } from '../../data/repositories/tripRepo';
import { Toaster } from '../../shared/ui';
import { BestMonths } from '../trips/BestMonths';
import { HomeLabs } from '../home/HomeLabs';

/** 실험실 4차 화면 (2026-12-22) */
let trip: Trip;

beforeEach(async () => {
  await resetLocalDb();
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-10-22T03:00:00Z'));
  trip = await tripRepo.create({
    title: '도쿄',
    destinations: [{ name: '도쿄', kind: 'city', countryCode: 'JP' }],
    startDate: '2026-10-24',
    endDate: '2026-10-26',
    timezone: 'Asia/Tokyo',
    cover: {},
  });
});
afterEach(() => {
  cleanup();
  resetSettings(['customsCheck']);
  vi.useRealTimers();
});

const renderAt = (path: string) =>
  render(
    <>
      <RouterProvider router={createMemoryRouter(routes, { initialEntries: [path] })} />
      <Toaster />
    </>,
  );

it('체크 바로 저장: 저장한 준비물 체크가 [저장] 없이 바로 저장된다', async () => {
  await checklistRepo.add(trip.id, 'packing', { text: '여권' });
  const user = userEvent.setup();
  renderAt(`/trips/${trip.id}/checklist`);
  await user.click(await screen.findByRole('checkbox', { name: '여권' }));
  await waitFor(async () =>
    expect((await checklistRepo.list(trip.id, 'packing'))[0]?.checked).toBe(true),
  );
  expect(screen.queryByRole('region', { name: /저장 안 한/ })).toBeNull();
});

it('다른 날과 바꾸기: 날짜 메뉴에서 두 날 일정을 맞바꾸고 되돌린다', async () => {
  await itemRepo.create({ tripId: trip.id, date: '2026-10-24', kind: 'place', title: '센소지' });
  await itemRepo.create({ tripId: trip.id, date: '2026-10-25', kind: 'place', title: '시부야' });
  const user = userEvent.setup();
  renderAt(`/trips/${trip.id}/plan`);
  await user.click(await screen.findByRole('button', { name: '1일차 · 10.24 (토) 메뉴' }));
  await user.click(await screen.findByRole('button', { name: /다른 날과 바꾸기/ }));
  const sheet = await screen.findByRole('dialog', { name: /과 바꿀 날/ });
  await user.click(within(sheet).getByRole('button', { name: /2일차/ }));
  await waitFor(async () =>
    expect((await itemRepo.listByDay(trip.id, '2026-10-24')).map((i) => i.title)).toEqual([
      '시부야',
    ]),
  );
  await user.click(await screen.findByRole('button', { name: '실행 취소' }));
  await waitFor(async () =>
    expect((await itemRepo.listByDay(trip.id, '2026-10-24')).map((i) => i.title)).toEqual([
      '센소지',
    ]),
  );
});

it('면세·검역 주의: 출발 3일 전엔 여행지(일본), 마지막 날 전날엔 한국 귀국. 홈에선 접혀 있다', async () => {
  const user = userEvent.setup();
  updateSettings({ customsCheck: true });
  const { unmount } = render(<HomeLabs trip={trip} bookings={[]} ongoing={false} />);
  expect(screen.getByRole('region', { name: '일본 입국 면세·검역' })).toBeInTheDocument();
  expect(screen.queryByText('육포·소시지·햄 반입 금지')).toBeNull();
  await user.click(screen.getByRole('button', { name: '일본 입국 면세·검역' }));
  expect(screen.getByText('육포·소시지·햄 반입 금지')).toBeInTheDocument();
  unmount();
  vi.setSystemTime(new Date('2026-10-25T03:00:00Z'));
  render(<HomeLabs trip={trip} bookings={[]} ongoing />);
  expect(screen.getByRole('region', { name: '한국 귀국 면세·반입' })).toBeInTheDocument();
  await user.click(screen.getByRole('button', { name: '한국 귀국 면세·반입' }));
  expect(screen.getByText(/물품 800달러까지 면세/)).toBeInTheDocument();
});

it('상세 이전·다음: 시트를 닫지 않고 같은 날 다음 일정으로', async () => {
  await itemRepo.create({ tripId: trip.id, date: '2026-10-24', kind: 'place', title: '센소지' });
  await itemRepo.create({
    tripId: trip.id,
    date: '2026-10-24',
    kind: 'place',
    title: '스카이트리',
  });
  const user = userEvent.setup();
  renderAt(`/trips/${trip.id}/plan`);
  await user.click(await screen.findByText('센소지'));
  const sheet = await screen.findByRole('dialog', { name: '센소지' });
  // 시트 맨 위 다음 버튼 — 괄호에 다음 일정 이름 (2026-12-23)
  await user.click(within(sheet).getByRole('button', { name: '다음 (스카이트리)' }));
  expect(await screen.findByRole('dialog', { name: '스카이트리' })).toBeInTheDocument();
});

it('면세·검역: 빠른 메뉴에서 언제든 입국·귀국 안내 (2026-12-23)', async () => {
  vi.setSystemTime(new Date('2026-10-01T03:00:00Z'));
  updateSettings({ customsCheck: true });
  const user = userEvent.setup();
  renderAt(`/trips/${trip.id}/plan`);
  await user.click(await screen.findByRole('button', { name: '빠른 메뉴' }));
  await user.click(await screen.findByRole('button', { name: '면세·검역' }));
  const sheet = await screen.findByRole('dialog', { name: '면세·검역' });
  expect(within(sheet).getByRole('region', { name: '일본 입국 면세·검역' })).toBeInTheDocument();
  expect(within(sheet).getByRole('region', { name: '한국 귀국 면세·반입' })).toBeInTheDocument();
});

it('가기 좋은 달: 도시를 고르면 누르지 않아도 바로 펼쳐 보인다 (2026-12-23)', async () => {
  vi.stubGlobal('fetch', () => new Promise<Response>(() => undefined));
  render(<BestMonths coords={{ lat: 35.68, lng: 139.69 }} />);
  const box = screen.getByRole('region', { name: '가기 좋은 달' });
  expect(within(box).queryByRole('button')).toBeNull();
  expect(within(box).getByText('지난 3년 날씨를 받는 중')).toBeInTheDocument();
  vi.unstubAllGlobals();
});
