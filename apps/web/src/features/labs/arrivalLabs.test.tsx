import { addDays, todayIn, type Trip } from '@trippocket/shared';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { resetLocalDb } from '../../data/dev';
import { updateSettings } from '../../data/settingsStore';
import { EmergencySheet } from '../common/EmergencySheet';
import { HomeLabs } from '../home/HomeLabs';

/** 2026-12-15 실험실 3차 정식: 여권 잃었을 때(늘 켜짐)·시차 적응(설정 "준비") */
beforeEach(async () => {
  await resetLocalDb();
  localStorage.removeItem('tp-labs');
  vi.stubGlobal('fetch', async () => Response.json({}));
});
afterEach(() => {
  cleanup();
  updateSettings({ jetLagPlan: false });
  vi.unstubAllGlobals();
});

const trip = (over: Partial<Trip> = {}): Trip =>
  ({
    id: 'trip1',
    title: '오사카',
    destinations: [{ name: '오사카', kind: 'city', countryCode: 'JP' }],
    startDate: '2099-03-01',
    endDate: '2099-03-05',
    timezone: 'Asia/Tokyo',
    createdAt: '2099-01-01T00:00:00Z',
    updatedAt: '2099-01-01T00:00:00Z',
    ...over,
  }) as Trip;
it('여권 잃었을 때: 해외 여행일 때만 접힌 칸, 펼치면 단계와 출처', async () => {
  const user = userEvent.setup();
  render(<EmergencySheet open onOpenChange={() => {}} countries={['KR']} />);
  await screen.findByRole('dialog', { name: '긴급 연락처' });
  expect(screen.queryByRole('button', { name: '여권 잃었을 때' })).toBeNull();
  cleanup();

  render(<EmergencySheet open onOpenChange={() => {}} countries={['JP']} />);
  const toggle = await screen.findByRole('button', { name: '여권 잃었을 때' });
  expect(toggle).toHaveAttribute('aria-expanded', 'false');
  expect(screen.queryByText('현지 경찰서에 분실 신고')).toBeNull();
  await user.click(toggle);
  expect(screen.getByText('현지 경찰서에 분실 신고')).toBeInTheDocument();
  expect(screen.getByText(/여권용 사진 2장/)).toBeInTheDocument();
  expect(screen.getByRole('link', { name: /외교부 분실 대처 안내/ })).toHaveAttribute(
    'href',
    expect.stringContaining('0404.go.kr'),
  );
  expect(screen.getByText('확인일 2026-12-15')).toBeInTheDocument();
});

it('시차 적응: 설정을 켜고 시차 4시간 이상·출발 7일 안이면 계획, 끄거나 시차가 작으면 없다', async () => {
  const start = addDays(todayIn('Asia/Seoul'), 3);
  const paris = trip({
    timezone: 'Europe/Paris',
    destinations: [{ name: '파리', kind: 'city', countryCode: 'FR' }],
    startDate: start,
    endDate: addDays(start, 5),
  });
  render(<HomeLabs trip={paris} bookings={[]} ongoing={false} />);
  expect(await screen.findByText(/한국보다 \d+시간 느려요/)).toBeInTheDocument();
  expect(screen.queryByText('출발 3일 전부터 조금씩 맞춰요')).toBeNull();
  cleanup();

  updateSettings({ jetLagPlan: true });
  render(<HomeLabs trip={paris} bookings={[]} ongoing={false} />);
  expect(await screen.findByText('출발 3일 전부터 조금씩 맞춰요')).toBeInTheDocument();
  expect(screen.getAllByText(/시간 늦게 자기/)).toHaveLength(3);
  expect(screen.getByText(/현지 밤까지 깨어 있어요/)).toBeInTheDocument();
  cleanup();

  render(<HomeLabs trip={{ ...paris, timezone: 'Asia/Tokyo' }} bookings={[]} ongoing={false} />);
  expect(await screen.findByText(/같은 시간이에요/)).toBeInTheDocument();
  expect(screen.queryByText('출발 3일 전부터 조금씩 맞춰요')).toBeNull();
});
