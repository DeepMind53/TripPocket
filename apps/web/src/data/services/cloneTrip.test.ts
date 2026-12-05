import { resetLocalDb } from '../dev';
import { bookingRepo } from '../repositories/bookingRepo';
import { checklistRepo } from '../repositories/checklistRepo';
import { itemRepo } from '../repositories/itemRepo';
import { tripRepo } from '../repositories/tripRepo';
import { cloneTrip } from './cloneTrip';

beforeEach(resetLocalDb);

it('여행 복제: 날짜를 새 시작일만큼 밀고, 고른 것만, 개인 기록·예약번호는 빼고 (docs/35 B19①)', async () => {
  const src = await tripRepo.create({
    title: '도쿄',
    destinations: [{ name: '도쿄', kind: 'city', countryCode: 'JP' }],
    startDate: '2026-10-24',
    endDate: '2026-10-26',
    timezone: 'Asia/Tokyo',
    cover: {},
  });
  const a = await itemRepo.create({
    tripId: src.id,
    date: '2026-10-25',
    kind: 'place',
    title: '센소지',
    startTime: '10:00',
  });
  await itemRepo.setVisit(a.id, 'visited');
  await itemRepo.create({ tripId: src.id, date: null, kind: 'food', title: '이치란' });
  await checklistRepo.add(src.id, 'packing', { text: '여권', category: '서류' });
  await bookingRepo.create({
    tripId: src.id,
    kind: 'lodging',
    title: '호텔',
    confirmationNo: 'AB12',
    start: { date: '2026-10-24' },
    end: { date: '2026-10-26' },
  });

  const made = await cloneTrip(src, {
    title: '도쿄 또',
    startDate: '2027-03-01',
    items: true,
    checklist: true,
    bookings: true,
  });
  expect(made).toMatchObject({ title: '도쿄 또', startDate: '2027-03-01', endDate: '2027-03-03' });
  const items = await itemRepo.listByTrip(made.id);
  expect(items.map((i) => [i.title, i.date, i.visit])).toEqual([
    ['센소지', '2027-03-02', undefined],
    ['이치란', null, undefined],
  ]);
  expect((await checklistRepo.list(made.id, 'packing')).map((c) => [c.text, c.checked])).toEqual([
    ['여권', false],
  ]);
  const [stay] = await bookingRepo.listByTrip(made.id);
  expect(stay).toMatchObject({ start: { date: '2027-03-01' }, end: { date: '2027-03-03' } });
  expect(stay?.confirmationNo).toBeUndefined();
});
