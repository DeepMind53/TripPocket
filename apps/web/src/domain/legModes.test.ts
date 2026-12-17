import type { Booking } from '@trippocket/shared';
import { rentalBookingOn, rentalCarOn } from './legModes';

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
