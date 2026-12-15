import type { Booking } from '@trippocket/shared';
import { landingFlight } from './landingFirstHour';

const trip = {
  destinations: [{ name: '오사카', kind: 'city' as const, countryCode: 'JP' }],
  timezone: 'Asia/Tokyo',
  endDate: '2099-03-05',
};
const flight = (id: string, date: string, arrive: { date: string; time?: string }) =>
  ({
    id,
    tripId: 't',
    kind: 'flight',
    title: id,
    start: { date, time: '09:00' },
    end: arrive,
  }) as Booking;
const out = flight('out', '2099-03-01', { date: '2099-03-01', time: '11:30' });
const back = flight('back', '2099-03-05', { date: '2099-03-05', time: '15:00' });

describe('도착 첫 한 시간 (landingFlight)', () => {
  it('가는 편 도착 시각부터 6시간 동안만', () => {
    expect(landingFlight(trip, [back, out], '2099-03-01', '11:29')).toBeNull();
    expect(landingFlight(trip, [back, out], '2099-03-01', '11:30')?.id).toBe('out');
    expect(landingFlight(trip, [back, out], '2099-03-01', '17:29')?.id).toBe('out');
    expect(landingFlight(trip, [back, out], '2099-03-01', '17:30')).toBeNull();
    expect(landingFlight(trip, [back, out], '2099-03-02', '12:00')).toBeNull();
  });

  it('돌아오는 편(마지막 날 도착)은 아니다', () => {
    expect(landingFlight(trip, [back], '2099-03-05', '16:00')).toBeNull();
  });

  it('도착 시각이 없으면 그날 내내, 지운 예약은 빼고', () => {
    const noTime = flight('n', '2099-03-01', { date: '2099-03-01' });
    expect(landingFlight(trip, [noTime], '2099-03-01', '23:00')?.id).toBe('n');
    expect(
      landingFlight(
        trip,
        [{ ...out, deletedAt: '2099-01-01T00:00:00Z' } as Booking],
        '2099-03-01',
        '12:00',
      ),
    ).toBeNull();
  });

  it('국내 여행은 없다', () => {
    const jeju = {
      ...trip,
      destinations: [{ name: '제주', kind: 'city' as const, countryCode: 'KR' }],
    };
    expect(landingFlight(jeju, [out], '2099-03-01', '12:00')).toBeNull();
  });
});
