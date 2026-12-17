import type { Booking } from '@trippocket/shared';
import { withTransferTaxi, rentalBookingOn, rentalCarOn } from './legModes';

it('그날 렌터카가 있으면 차종 (수령 날 ~ 반납 날)', () => {
  const car = {
    id: 'c',
    tripId: 't',
    kind: 'car',
    title: '렌트',
    start: { date: '2027-05-07' },
    end: { date: '2027-05-09' },
    details: { carModel: 'EV9' },
    createdAt: '',
    updatedAt: '',
  } as Booking;
  expect(rentalCarOn([car], '2027-05-08')).toBe('EV9');
  expect(rentalCarOn([car], '2027-05-10')).toBeNull();
  expect(rentalCarOn([car], null)).toBeNull();
});

it('그날 빌려 둔 렌터카 예약 (대여 날 ~ 반납 날)', () => {
  const car = {
    id: 'c',
    tripId: 't',
    kind: 'car',
    title: '렌트',
    start: { date: '2027-05-07' },
    end: { date: '2027-05-09' },
    details: { plate: '12가3456' },
    createdAt: '',
    updatedAt: '',
  } as Booking;
  expect(rentalBookingOn([car], '2027-05-09')?.details?.plate).toBe('12가3456');
  expect(rentalBookingOn([{ ...car, deletedAt: 'x' }], '2027-05-08')).toBeNull();
  expect(rentalBookingOn([car], '2027-05-06')).toBeNull();
});

it('픽업·드랍 다음 구간은 고른 수단이 없으면 택시, 메모는 건너뜀 (2026-12-17)', () => {
  const mk = (kind: 'place' | 'transport' | 'note', legModes?: ('walk' | 'bus')[]) => ({
    kind,
    legModes,
    legMode: legModes?.[0],
  });
  const items = [mk('transport'), mk('note'), mk('place'), mk('transport'), mk('place', ['bus'])];
  const out = withTransferTaxi(items, (i) => i.kind === 'transport');
  expect(out.map((i) => i.legModes)).toEqual([undefined, undefined, ['taxi'], undefined, ['bus']]);
});
