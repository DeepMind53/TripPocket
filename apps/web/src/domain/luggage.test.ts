import type { Booking } from '@trippocket/shared';
import { luggageGap, luggageKeyword } from './luggage';

const b = (over: Partial<Booking>): Booking =>
  ({
    id: Math.random().toString(36),
    tripId: 't',
    title: 'x',
    createdAt: '',
    updatedAt: '',
    start: { date: '2026-12-05' },
    kind: 'other',
    ...over,
  }) as Booking;

it('체크아웃 뒤 다음 이동까지 3시간 이상이면 (docs/35 B7)', () => {
  const stay = b({
    kind: 'lodging',
    title: '신주쿠 호텔',
    start: { date: '2026-12-03', coords: { lat: 35.69, lng: 139.7 } },
    end: { date: '2026-12-05', time: '11:00' },
  });
  const train = b({
    kind: 'train',
    title: '신칸센',
    start: { date: '2026-12-05', time: '19:00', place: '도쿄역' },
  });
  expect(luggageGap([stay, train], '2026-12-05')).toEqual({
    stay: { title: '신주쿠 호텔', coords: { lat: 35.69, lng: 139.7 } },
    hours: 8,
    depart: { name: '도쿄역', coords: undefined },
  });
  // 2시간이면 없음
  expect(
    luggageGap([stay, { ...train, start: { ...train.start, time: '13:00' } }], '2026-12-05'),
  ).toBeNull();
  // 다음 이동을 모르면 없음
  expect(luggageGap([stay], '2026-12-05')).toBeNull();
  // 체크아웃 시각을 모르면 11시로
  expect(luggageGap([{ ...stay, end: { date: '2026-12-05' } }, train], '2026-12-05')?.hours).toBe(
    8,
  );
  expect(luggageKeyword('JP')).toBe('コインロッカー');
  expect(luggageKeyword('FR')).toBe('luggage storage');
});
