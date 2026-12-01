import { render, screen } from '@testing-library/react';
import type { Trip } from '@trippocket/shared';
import { TripStrip } from './TripStrip';

const trip = {
  id: 't1',
  title: '수원 여행',
  destinations: [],
  startDate: '2026-12-24',
  endDate: '2026-12-27',
  timezone: 'Asia/Seoul',
  cover: {},
} as unknown as Trip;

/** 막대 위 오늘 점 (RouteBar의 동그란 점) */
const dot = (el: HTMLElement) =>
  el.querySelector('span.rounded-full[aria-hidden="true"].size-1\\.5');

afterEach(() => vi.useRealTimers());

it.each([
  ['여행 전', '2026-12-01T04:00:00Z', false],
  ['여행 중', '2026-12-25T04:00:00Z', true],
  ['여행 뒤', '2026-12-30T04:00:00Z', false],
])('%s: 오늘 점은 여행 기간에만 (2026-12-01 사용자 제보)', (_, now, shown) => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(now));
  render(<TripStrip trip={trip} link={false} />);
  expect(!!dot(screen.getByRole('img'))).toBe(shown);
});
