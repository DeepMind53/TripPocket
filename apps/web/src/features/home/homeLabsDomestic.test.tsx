import { addDays, todayIn, type Trip } from '@trippocket/shared';
import { render, screen } from '@testing-library/react';
import { HomeLabs } from './HomeLabs';

const trip = (countryCode: string, timezone: string): Trip => ({
  id: '0190a0a0-0000-7000-8000-000000000001',
  title: '여행',
  destinations: [{ name: '여행지', kind: 'city', countryCode }],
  startDate: addDays(todayIn(timezone), 3),
  endDate: addDays(todayIn(timezone), 5),
  timezone,
  cover: { emoji: '🚗', color: '#2F6BFF' },
  createdAt: '2026-12-22T00:00:00.000Z',
  updatedAt: '2026-12-22T00:00:00.000Z',
});

it('국내 여행은 "한국과 같은 시간이에요"를 보이지 않는다 (2026-12-22 사용자 요청)', () => {
  render(<HomeLabs trip={trip('KR', 'Asia/Seoul')} bookings={[]} ongoing={false} />);
  expect(screen.queryByText('여행지는 한국과 같은 시간이에요')).toBeNull();
});

it('해외인데 시차가 없으면(일본) 그대로 보인다', () => {
  render(<HomeLabs trip={trip('JP', 'Asia/Tokyo')} bookings={[]} ongoing={false} />);
  expect(screen.getByText('여행지는 한국과 같은 시간이에요')).toBeInTheDocument();
});
