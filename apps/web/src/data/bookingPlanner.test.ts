import { placeBookingsInPlan, syncBookingToPlan } from './bookingPlanner';
import { resetLocalDb } from './dev';
import { bookingRepo } from './repositories/bookingRepo';
import { itemRepo } from './repositories/itemRepo';
import { tripRepo } from './repositories/tripRepo';

const arrive = (a: string) => `${a} 도착`;

beforeEach(async () => {
  await resetLocalDb();
});

it('예약을 고치면 일정표의 그 예약 일정도 바뀐다 (날짜 이동, 메모·다녀옴은 그대로)', async () => {
  const trip = await tripRepo.create({
    title: '도쿄',
    destinations: [{ name: '도쿄', kind: 'city', countryCode: 'JP' }],
    startDate: '2026-11-12',
    endDate: '2026-11-15',
    timezone: 'Asia/Tokyo',
    cover: {},
  });
  const b = await bookingRepo.create({
    tripId: trip.id,
    kind: 'flight',
    title: 'KE705',
    start: { date: '2026-11-12', time: '10:00', place: 'ICN' },
    end: { date: '2026-11-12', time: '12:30', place: 'NRT' },
  });
  await placeBookingsInPlan(trip.id, arrive);
  const [dep] = (await itemRepo.listByTrip(trip.id)).filter((i) => i.transport);
  await itemRepo.update(dep!.id, { memo: '창가 좌석', done: true });
  await itemRepo.create({
    tripId: trip.id,
    date: '2026-11-13',
    kind: 'food',
    title: '아침',
    startTime: '08:00',
  });

  await bookingRepo.update(b.id, {
    title: 'KE707',
    start: { date: '2026-11-13', time: '14:00', place: 'ICN' },
    end: { date: '2026-11-13', time: '16:20', place: 'NRT' },
  });
  expect(await syncBookingToPlan(b.id, arrive)).toBe(2);

  const items = await itemRepo.listByTrip(trip.id);
  expect(items.map((i) => [i.date, i.startTime, i.title])).toEqual([
    ['2026-11-13', '08:00', '아침'],
    ['2026-11-13', '14:00', 'KE707'],
    ['2026-11-13', '17:20', '나리타국제공항 도착'],
  ]);
  expect(items[1]).toMatchObject({ memo: '창가 좌석', done: true });
});

it('일정표에 넣기 전 예약이나 지운 일정은 건드리지 않는다', async () => {
  const trip = await tripRepo.create({
    title: '도쿄',
    destinations: [{ name: '도쿄', kind: 'city', countryCode: 'JP' }],
    startDate: '2026-11-12',
    endDate: '2026-11-15',
    timezone: 'Asia/Tokyo',
    cover: {},
  });
  const b = await bookingRepo.create({
    tripId: trip.id,
    kind: 'lodging',
    title: '호텔',
    start: { date: '2026-11-12', time: '15:00' },
    end: { date: '2026-11-14' },
  });
  expect(await syncBookingToPlan(b.id, arrive)).toBe(0);
  await placeBookingsInPlan(trip.id, arrive);
  const [stay] = await itemRepo.listByTrip(trip.id);
  await itemRepo.softDelete(stay!.id);
  await bookingRepo.update(b.id, { title: '새 호텔' });
  expect(await syncBookingToPlan(b.id, arrive)).toBe(0);
  expect(await itemRepo.listByTrip(trip.id)).toEqual([]);
});

it('예전 렌터카 일정(이동 하나)은 지우고 수령·반납 두 일정으로 (2026-12-16)', async () => {
  const trip = await tripRepo.create({
    title: '제주',
    destinations: [{ name: '제주', kind: 'city', countryCode: 'KR' }],
    startDate: '2027-05-07',
    endDate: '2027-05-15',
    timezone: 'Asia/Seoul',
    cover: {},
  });
  const b = await bookingRepo.create({
    tripId: trip.id,
    kind: 'car',
    title: 'EV9',
    start: { date: '2027-05-07', time: '11:00', place: 'SK렌터카 제주지점' },
    end: { date: '2027-05-15', time: '15:00', place: 'SK렌터카 제주지점' },
    plannedAt: '2026-12-01T00:00:00.000Z',
  });
  await itemRepo.create({
    tripId: trip.id,
    date: '2027-05-07',
    kind: 'transport',
    title: 'EV9',
    bookingId: b.id,
    transport: { mode: 'car', from: 'SK렌터카 제주지점', to: 'SK렌터카 제주지점' },
  });
  const label = (s: 'pickup' | 'return') => (s === 'pickup' ? '렌터카 수령' : '렌터카 반납');
  await placeBookingsInPlan(trip.id, arrive, undefined, label);
  const items = (await itemRepo.listByTrip(trip.id)).filter((i) => !i.deletedAt);
  expect(items.map((i) => [i.title, i.date, i.startTime, i.place?.name]).sort()).toEqual([
    ['렌터카 반납', '2027-05-15', '15:00', 'SK렌터카 제주지점'],
    ['렌터카 수령', '2027-05-07', '11:00', 'SK렌터카 제주지점'],
  ]);
  // 한 번 바꾼 뒤에는 다시 만들지 않는다
  await placeBookingsInPlan(trip.id, arrive, undefined, label);
  expect((await itemRepo.listByTrip(trip.id)).filter((i) => !i.deletedAt)).toHaveLength(2);
});

it('새 수령·반납 일정이 이미 있으면 예전 렌터카 일정만 지운다 (다른 기기가 먼저 바꾼 경우)', async () => {
  const trip = await tripRepo.create({
    title: '제주',
    destinations: [{ name: '제주', kind: 'city', countryCode: 'KR' }],
    startDate: '2027-05-07',
    endDate: '2027-05-15',
    timezone: 'Asia/Seoul',
    cover: {},
  });
  const booking = await bookingRepo.create({
    tripId: trip.id,
    kind: 'car',
    title: 'K5',
    start: { date: '2027-05-07', time: '11:00', place: '제주지점' },
    plannedAt: '2026-12-01T00:00:00.000Z',
  });
  const base = { tripId: trip.id, date: '2027-05-07', bookingId: booking.id };
  const old = await itemRepo.create({
    ...base,
    kind: 'transport',
    title: 'K5 · 제주지점 → 제주지점',
    transport: { mode: 'car', from: '제주지점', to: '제주지점' },
  });
  const now = await itemRepo.create({ ...base, kind: 'place', title: '렌터카 수령' });
  await placeBookingsInPlan(
    trip.id,
    (a) => a,
    undefined,
    () => '렌터카 수령',
  );
  expect((await itemRepo.listByTrip(trip.id)).map((i) => i.id)).toEqual([now.id]);
  expect(await itemRepo.taken(old.id)).toBe('deleted');
});

it('렌터카 반납을 나중에 넣으면 반납 일정을 새로 만든다 (2026-12-17 사용자 제보)', async () => {
  const trip = await tripRepo.create({
    title: '제주',
    destinations: [{ name: '제주', kind: 'city', countryCode: 'KR' }],
    startDate: '2027-05-07',
    endDate: '2027-05-15',
    timezone: 'Asia/Seoul',
    cover: {},
  });
  const b = await bookingRepo.create({
    tripId: trip.id,
    kind: 'car',
    title: 'EV9',
    start: { date: '2027-05-07', time: '11:00', place: 'SK렌터카 제주지점' },
  });
  const label = (s: 'pickup' | 'return') => (s === 'pickup' ? '렌터카 수령' : '렌터카 반납');
  await placeBookingsInPlan(trip.id, arrive, undefined, label);
  expect(await itemRepo.listByTrip(trip.id)).toHaveLength(1);

  await bookingRepo.update(b.id, {
    end: { date: '2027-05-15', time: '15:00', place: '제주공항점', address: '제주시 공항로 2' },
  });
  // 반납을 처음 넣은 게 아니면(addReturn 없음) 만들지 않는다 — 지운 일정을 되살리지 않게
  await syncBookingToPlan(b.id, arrive, undefined, label);
  expect((await itemRepo.listByTrip(trip.id)).filter((i) => !i.deletedAt)).toHaveLength(1);
  await syncBookingToPlan(b.id, arrive, undefined, label, true);
  const items = (await itemRepo.listByTrip(trip.id)).filter((i) => !i.deletedAt);
  expect(items.map((i) => [i.title, i.date, i.place?.name, i.place?.address]).sort()).toEqual([
    ['렌터카 반납', '2027-05-15', '제주공항점', '제주시 공항로 2'],
    ['렌터카 수령', '2027-05-07', 'SK렌터카 제주지점', undefined],
  ]);
});

it('일정 이름이 "수령"에서 "대여"로 바뀌어도 대여·반납이 뒤바뀌지 않는다 (2026-12-17)', async () => {
  const trip = await tripRepo.create({
    title: '제주',
    destinations: [{ name: '제주', kind: 'city', countryCode: 'KR' }],
    startDate: '2027-05-07',
    endDate: '2027-05-15',
    timezone: 'Asia/Seoul',
    cover: {},
  });
  const b = await bookingRepo.create({
    tripId: trip.id,
    kind: 'car',
    title: 'EV9',
    start: { date: '2027-05-07', time: '11:00', place: 'SK렌터카 제주지점' },
    end: { date: '2027-05-15', time: '15:00', place: 'SK렌터카 제주지점' },
  });
  const old = (s: 'pickup' | 'return') => (s === 'pickup' ? '렌터카 수령' : '렌터카 반납');
  await placeBookingsInPlan(trip.id, arrive, undefined, old);
  const now = (s: 'pickup' | 'return') => (s === 'pickup' ? '렌터카 대여' : '렌터카 반납');
  await syncBookingToPlan(b.id, arrive, undefined, now);
  const items = (await itemRepo.listByTrip(trip.id)).filter((i) => !i.deletedAt);
  expect(items.map((i) => [i.date, i.title]).sort()).toEqual([
    ['2027-05-07', '렌터카 대여'],
    ['2027-05-15', '렌터카 반납'],
  ]);
});
