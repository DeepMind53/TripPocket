import type { Booking } from '@trippocket/shared';
import { render } from '@testing-library/react';
import { SunPlane } from './SunPlane';

const flight = (from: string, dep: string, to: string, arr: string) =>
  ({
    id: 'b',
    tripId: 't',
    kind: 'flight',
    title: 'x',
    start: { date: '2026-12-29', time: dep, place: from, timezone: 'Asia/Seoul' },
    end: { date: '2026-12-29', time: arr, place: to, timezone: 'Asia/Taipei' },
  }) as Booking;

it('탑승권 비행기: 왼쪽 창가는 위, 오른쪽은 아래에 해, 밤이면 달과 별 (2026-12-28)', () => {
  // 아침에 남서쪽으로 = 해는 왼쪽(동쪽)
  const day = render(<SunPlane booking={flight('CJJ', '08:45', 'TPE', '10:30')} />);
  const box = day.container.querySelector('[data-sun]')!;
  expect(box).toHaveAttribute('data-sun', 'left');
  expect(box.firstElementChild).toHaveTextContent('왼쪽 창가');
  day.unmount();
  const night = render(<SunPlane booking={flight('CJJ', '20:00', 'TPE', '21:45')} />);
  expect(night.container).toHaveTextContent('밤 비행');
  expect(night.container.querySelectorAll('svg')).toHaveLength(4);
  night.unmount();
  // 좌표를 모르는 공항은 비행기만
  const plain = render(<SunPlane booking={flight('CJJ', '08:45', 'ZZZ', '10:30')} />);
  expect(plain.container.querySelector('[data-sun]')).toBeNull();
  expect(plain.container.querySelectorAll('svg')).toHaveLength(1);
});
