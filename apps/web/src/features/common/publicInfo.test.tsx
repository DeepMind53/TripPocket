import type { Booking } from '@trippocket/shared';
import { render, screen } from '@testing-library/react';
import { resetLocalDb } from '../../data/dev';
import { updateSettings } from '../../data/settingsStore';
import { FlightDelay } from '../bookings/FlightDelay';
import { SafetyNotices } from '../weather/SafetyNotices';

/** 무료 API 2·3단계 화면 (실험실, docs/26 — 2026-11-03) */
beforeEach(async () => {
  await resetLocalDb();
});
afterEach(() => {
  updateSettings({ safetyNotice: false, festivals: false, flightDelay: false });
  vi.unstubAllGlobals();
});

it('외교부 안전공지: 켜면 여행 나라(한국 빼고) 공지를 보여 준다', async () => {
  const urls: string[] = [];
  vi.stubGlobal('fetch', async (u: string) => {
    urls.push(String(u));
    return Response.json({ notices: [{ title: '안전 유의 공지', date: '2026-11-01' }] });
  });
  const { rerender } = render(<SafetyNotices countries={['JP', 'KR']} />);
  expect(screen.queryByText('안전 유의 공지')).toBeNull();
  updateSettings({ safetyNotice: true });
  rerender(<SafetyNotices countries={['JP', 'KR']} />);
  expect(await screen.findByText('안전 유의 공지')).toBeInTheDocument();
  expect(urls).toEqual(['/api/info/safety/JP']);
});

it('항공편 지연: 출발 당일에만, 지연 분을 보여 준다', async () => {
  updateSettings({ flightDelay: true });
  vi.stubGlobal('fetch', async () =>
    Response.json({ status: { status: 'scheduled', depDelay: 35 } }),
  );
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Seoul' }).format(new Date());
  const b = {
    id: 'b',
    tripId: 't',
    kind: 'flight',
    title: 'KE703',
    start: { date: today, timezone: 'Asia/Seoul' },
    details: { flightNo: 'KE 703' },
    createdAt: '',
    updatedAt: '',
  } as Booking;
  const { rerender } = render(
    <FlightDelay booking={{ ...b, start: { ...b.start, date: '2000-01-01' } }} />,
  );
  expect(screen.queryByText(/지연/)).toBeNull();
  rerender(<FlightDelay booking={b} />);
  expect(await screen.findByText('출발 약 35분 지연', { exact: false })).toBeInTheDocument();
});
