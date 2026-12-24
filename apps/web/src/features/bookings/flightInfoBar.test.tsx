import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { todayIn, type Booking } from '@trippocket/shared';
import { updateSettings } from '../../data/settingsStore';
import { flightInfoIds } from '../../domain/flightInfo';
import { FlightInfoBar } from './FlightInfoBar';

/** 항공 예약 카드 정보 버튼 (2026-12-15): 볼 수 있는 것만 버튼, 누르면 아래 작은 칸에 하나만 */
const flight = (over: Partial<Booking> = {}): Booking =>
  ({
    id: 'b1',
    tripId: 't1',
    kind: 'flight',
    title: '대한항공',
    provider: '대한항공',
    start: { date: '2030-01-10', time: '10:00', place: 'ICN' },
    end: { date: '2030-01-10', place: 'NRT 나리타' },
    details: { flightNo: 'KE 701' },
    ...over,
  }) as unknown as Booking;
const OFF = { flightDelay: false, airportBus: false, checkinLab: false };

afterEach(() => updateSettings({ flightDelay: false, airportBus: false }));

it('버튼 고르기: 국내 공항·편명이면 공항, 오늘이면 지연·주차, 켠 것만', () => {
  const now = Date.now();
  expect(flightInfoIds(flight(), OFF, now)).toEqual(['airport', 'baggage']);
  expect(flightInfoIds(flight(), { ...OFF, airportBus: true }, now)).toEqual([
    'airport',
    'baggage',
    'bus',
  ]);
  const today = todayIn('Asia/Seoul');
  const todayFlight = flight({
    start: { date: today, place: 'ICN', timezone: 'Asia/Seoul' },
  } as Partial<Booking>);
  expect(flightInfoIds(todayFlight, { ...OFF, flightDelay: true }, now)).toEqual(
    expect.arrayContaining(['airport', 'delay', 'parking']),
  );
  // 해외 공항끼리·편명 없음 → 공항 버튼 없음
  expect(
    flightInfoIds(
      flight({
        start: { date: '2030-01-10', place: 'NRT' },
        end: { date: '2030-01-10', place: 'KIX' },
      }),
      OFF,
      now,
    ),
  ).not.toContain('airport');
});

it('누르면 아래 작은 칸에 그 정보만, 다시 누르면 닫힘', async () => {
  const user = userEvent.setup();
  render(<FlightInfoBar booking={flight()} />);
  const bar = screen.getByRole('group', { name: '항공편 정보' });
  expect(
    within(bar)
      .getAllByRole('button')
      .map((b) => b.textContent),
  ).toEqual(['공항', '수하물', '창가']);
  expect(screen.queryByRole('region')).toBeNull();
  await user.click(within(bar).getByRole('button', { name: '수하물' }));
  const box = screen.getByRole('region', { name: '수하물' });
  expect(within(box).getByText(/대한항공 수하물/)).toBeInTheDocument();
  await user.click(within(bar).getByRole('button', { name: '공항' }));
  expect(screen.queryByRole('region', { name: '수하물' })).toBeNull();
  expect(screen.getByRole('region', { name: '공항' })).toHaveTextContent('공항 정보');
  await user.click(within(bar).getByRole('button', { name: '공항' }));
  expect(screen.queryByRole('region')).toBeNull();
});
