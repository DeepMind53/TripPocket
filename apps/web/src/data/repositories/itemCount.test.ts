import { resetLocalDb } from '../dev';
import { itemRepo } from './itemRepo';
import { tripRepo } from './tripRepo';

beforeEach(resetLocalDb);

it('여행 카드 일정 개수: 지운 것은 빼고 세기만 — 전부 읽은 개수와 같다 (docs/35 A9)', async () => {
  const trip = await tripRepo.create({
    title: '도쿄',
    destinations: [],
    startDate: '2026-10-24',
    endDate: '2026-10-26',
    timezone: 'Asia/Tokyo',
    cover: {},
  });
  const a = await itemRepo.create({
    tripId: trip.id,
    date: '2026-10-24',
    kind: 'place',
    title: 'A',
  });
  await itemRepo.create({ tripId: trip.id, date: null, kind: 'note', title: 'B' });
  await itemRepo.create({ tripId: trip.id, date: '2026-10-25', kind: 'food', title: 'C' });
  await itemRepo.softDelete(a.id);
  expect(await itemRepo.countByTrip(trip.id)).toBe(2);
  expect(await itemRepo.countByTrip(trip.id)).toBe((await itemRepo.listByTrip(trip.id)).length);
});
