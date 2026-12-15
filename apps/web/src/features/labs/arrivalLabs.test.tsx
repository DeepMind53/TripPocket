import { addDays, todayIn, type Booking, type Trip } from '@trippocket/shared';
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { resetLocalDb } from '../../data/dev';
import { setLab } from '../../data/labsStore';
import { settingsRepo } from '../../data/repositories/settingsRepo';
import { EmergencySheet } from '../common/EmergencySheet';
import { HomeLabs } from '../home/HomeLabs';
import { LandingFirstHour } from '../travel/LandingFirstHour';

/** 실험실 3차: 도착 첫 한 시간·여권 잃었을 때·시차 적응 (2026-12-15) */
beforeEach(async () => {
  await resetLocalDb();
  localStorage.removeItem('tp-labs');
  vi.stubGlobal('fetch', async () => Response.json({}));
});
afterEach(() => {
  cleanup();
  for (const id of ['landingFirstHour', 'lostPassportSteps', 'jetLagPlan'] as const)
    setLab(id, false, { silent: true });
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
const bookings = [
  {
    id: 'f1',
    tripId: 'trip1',
    kind: 'flight',
    title: '인천 → 간사이',
    start: { date: '2099-03-01', time: '09:00', place: '인천공항' },
    end: { date: '2099-03-01', time: '11:00', place: '간사이공항' },
  },
  {
    id: 'h1',
    tripId: 'trip1',
    kind: 'lodging',
    title: '난바 호텔',
    start: { date: '2099-03-01' },
    end: { date: '2099-03-05' },
    details: { address: '오사카 난바 1-1' },
  },
] as unknown as Booking[];

const landing = (now: string) => (
  <LandingFirstHour
    trip={trip()}
    bookings={bookings}
    today="2099-03-01"
    now={now}
    onTab={() => {}}
    onStay={() => {}}
  />
);

it('도착 첫 한 시간: 끄면 없고, 켜면 도착 뒤에만 4단계 — 체크는 기기에 남고 다 하면 접힌다', async () => {
  const { container } = render(landing('12:00'));
  expect(container).toBeEmptyDOMElement();
  cleanup();
  setLab('landingFirstHour', true, { silent: true });
  const early = render(landing('10:59'));
  expect(early.container).toBeEmptyDOMElement();
  cleanup();

  const user = userEvent.setup();
  render(landing('12:00'));
  const card = await screen.findByRole('region', { name: '도착 첫 한 시간' });
  const boxes = within(card).getAllByRole('checkbox');
  expect(boxes.map((b) => b.getAttribute('aria-label'))).toEqual([
    '입국 심사·세관',
    '유심·eSIM 켜기',
    '교통카드 준비',
    '숙소 가는 길',
  ]);
  // 숙소 가는 길 = 공항 → 숙소 대중교통 길찾기 (내 위치 안 씀)
  expect(within(card).getByRole('link', { name: '숙소 가는 길 보기' })).toHaveAttribute(
    'href',
    expect.stringContaining('origin=%EA%B0%84%EC%82%AC%EC%9D%B4%EA%B3%B5%ED%95%AD'),
  );
  // 교통카드 → 나라 교통카드 펼치기
  await user.click(within(card).getByRole('button', { name: '교통카드 준비 보기' }));
  expect(await within(card).findByRole('button', { name: /이코카/ })).toBeInTheDocument();

  for (const b of boxes) await user.click(b);
  expect(await screen.findByText('도착 준비를 다 했어요')).toBeInTheDocument();
  expect(await settingsRepo.get<string[]>('landingFirstHour:trip1', [])).toHaveLength(4);
}, 30_000);

it('여권 잃었을 때: 해외 여행이고 켰을 때만 접힌 칸, 펼치면 단계와 출처', async () => {
  const user = userEvent.setup();
  render(<EmergencySheet open onOpenChange={() => {}} countries={['JP']} />);
  await screen.findByRole('dialog', { name: '긴급 연락처' });
  expect(screen.queryByRole('button', { name: '여권 잃었을 때' })).toBeNull();
  cleanup();

  setLab('lostPassportSteps', true, { silent: true });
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

it('시차 적응: 켜고 시차 4시간 이상·출발 7일 안이면 계획, 끄거나 시차가 작으면 없다', async () => {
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

  setLab('jetLagPlan', true, { silent: true });
  render(<HomeLabs trip={paris} bookings={[]} ongoing={false} />);
  expect(await screen.findByText('출발 3일 전부터 조금씩 맞춰요')).toBeInTheDocument();
  expect(screen.getAllByText(/시간 늦게 자기/)).toHaveLength(3);
  expect(screen.getByText(/현지 밤까지 깨어 있어요/)).toBeInTheDocument();
  cleanup();

  render(<HomeLabs trip={{ ...paris, timezone: 'Asia/Tokyo' }} bookings={[]} ongoing={false} />);
  expect(await screen.findByText(/같은 시간이에요/)).toBeInTheDocument();
  expect(screen.queryByText('출발 3일 전부터 조금씩 맞춰요')).toBeNull();
});
