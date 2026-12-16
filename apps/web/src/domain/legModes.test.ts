import type { Booking } from '@trippocket/shared';
import { rentalCarOn } from './legModes';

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
