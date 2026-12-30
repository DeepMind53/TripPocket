import { attachBooking } from './bookingAttach';
import { placeBookingsInPlan } from './bookingPlanner';
import { db } from './db';
import { resetLocalDb } from './dev';
import { bookingRepo } from './repositories/bookingRepo';
import { checklistRepo } from './repositories/checklistRepo';
import { itemRepo } from './repositories/itemRepo';
import { markRepo } from './repositories/markRepo';
import { trashRepo } from './repositories/trashRepo';
import { tripRepo } from './repositories/tripRepo';
import { cloneTrip } from './services/cloneTrip';
import { pendingCount } from './sync/syncEngine';

/** 2026-12-30 전수검사 묶음 1 (데이터 안전) — 기기 저장소가 필요 이상으로 지우거나 겹쳐 만들지 않는지 */
beforeEach(resetLocalDb);
afterEach(() => vi.restoreAllMocks());

const DAY = 86_400_000;
const ago = (days: number) => new Date(Date.now() - days * DAY).toISOString();
const mkTrip = () =>
  tripRepo.create({
    title: '도쿄',
    destinations: [{ name: '도쿄', kind: 'city', countryCode: 'JP' }],
    startDate: '2099-01-01',
    endDate: '2099-01-03',
    timezone: 'Asia/Tokyo',
    cover: {},
  });
const mkItem = (tripId: string, title: string) =>
  itemRepo.create({ tripId, date: '2099-01-01', kind: 'place', title });
const photo = (id: string, tripId: string, itemId: string) =>
  db.photos.add({
    id,
    tripId,
    itemId,
    kind: 'photo',
    blob: new Blob(['x']),
    createdAt: ago(30),
  });
const doc = (id: string, tripId: string, remote: 0 | 1) =>
  db.attachments.add({
    id,
    tripId,
    bookingId: 'b',
    name: 'a.pdf',
    mime: 'application/pdf',
    size: 1,
    blob: new Blob(['x']),
    createdAt: ago(30),
    remote,
  });
const label = (a: string) => `${a} 도착`;

describe('7일 지난 삭제 정리', () => {
  it('이번에 정리한 일정의 사진만 지운다 — 일정이 다른 까닭으로 없는 사진은 남긴다', async () => {
    const trip = await mkTrip();
    const gone = await mkItem(trip.id, '지운 일정');
    await db.items.update(gone.id, { deletedAt: ago(8), dirty: 0 });
    const oldTrip = await mkTrip();
    const inside = await mkItem(oldTrip.id, '지운 여행의 일정');
    await db.items.update(inside.id, { dirty: 0 });
    await db.trips.update(oldTrip.id, { deletedAt: ago(8), dirty: 0 });
    await photo('p-gone', trip.id, gone.id);
    await photo('p-inside', oldTrip.id, inside.id);
    await photo('p-left', 'left-trip', 'forgotten-item');
    await trashRepo.purge();
    expect(await db.photos.toCollection().primaryKeys()).toEqual(['p-left']);
  });

  it('서버에 못 올린 문서는 여행을 정리해도 남긴다', async () => {
    const trip = await mkTrip();
    await db.trips.update(trip.id, { deletedAt: ago(8), dirty: 0 });
    await doc('d-local', trip.id, 0);
    await doc('d-remote', trip.id, 1);
    await trashRepo.purge();
    expect(await db.attachments.toCollection().primaryKeys()).toEqual(['d-local']);
  });

  it('일행에게서 받았다 지운 필수 항목의 표시는 여행이 있는 동안 남긴다', async () => {
    const trip = await mkTrip();
    const mine = await checklistRepo.addCustomEssential(trip.id, '내가 쓴 것');
    const copy = await checklistRepo.addCustomEssential(trip.id, '받은 것');
    await db.checklistItems.update(mine.id, { deletedAt: ago(8), dirty: 0 });
    await db.checklistItems.update(copy.id, { deletedAt: ago(8), dirty: 0, sourceId: 'src' });
    await trashRepo.purge();
    expect(await db.checklistItems.toCollection().primaryKeys()).toEqual([copy.id]);
  });

  it('여행 되살리기가 중간에 실패하면 여행도 휴지통에 그대로 있다', async () => {
    const trip = await mkTrip();
    const item = await mkItem(trip.id, '센소지');
    await itemRepo.softDelete(item.id);
    await tripRepo.softDelete(trip.id);
    vi.spyOn(itemRepo, 'restore').mockRejectedValue(new Error('db'));
    await expect(trashRepo.restore({ kind: 'trip', id: trip.id })).rejects.toThrow();
    expect((await db.trips.get(trip.id))?.deletedAt).toBeTruthy();
  });
});

describe('순서·목록을 고칠 때 바뀐 줄만', () => {
  const clean = async () => {
    await db.items.toCollection().modify({ dirty: 0 });
    await db.checklistItems.toCollection().modify({ dirty: 0 });
  };
  it('하루 순서 바꾸기는 자리를 옮긴 일정만 올린다', async () => {
    const trip = await mkTrip();
    const [a, b, c] = [
      await mkItem(trip.id, 'a'),
      await mkItem(trip.id, 'b'),
      await mkItem(trip.id, 'c'),
    ];
    await clean();
    await itemRepo.reorderDay(trip.id, '2099-01-01', [c.id, a.id, b.id]);
    expect((await itemRepo.listByDay(trip.id, '2099-01-01')).map((i) => i.title)).toEqual([
      'c',
      'a',
      'b',
    ]);
    expect(await db.items.where('dirty').equals(1).primaryKeys()).toEqual([c.id]);
  });

  it('준비물 편집은 고친 줄만 올린다', async () => {
    const trip = await mkTrip();
    await checklistRepo.addMany(trip.id, 'packing', [{ text: '여권' }, { text: '충전기' }]);
    await clean();
    const [p, q] = await checklistRepo.list(trip.id, 'packing');
    await checklistRepo.applyDraft(trip.id, 'packing', [
      { id: p!.id, text: '여권', checked: false },
      { text: '우산', checked: false },
      { id: q!.id, text: '충전기 2개', checked: false },
    ]);
    const rows = await checklistRepo.list(trip.id, 'packing');
    expect(rows.map((r) => r.text)).toEqual(['여권', '우산', '충전기 2개']);
    expect((await db.checklistItems.get(p!.id))?.dirty).toBe(0);
  });

  it('너무 긴 이름으로는 바꾸지 않는다 (서버가 거부해 이 기기에만 남는다)', async () => {
    const trip = await mkTrip();
    const it = await checklistRepo.addCustomEssential(trip.id, '여권 사본');
    await expect(checklistRepo.renameItem(it.id, '가'.repeat(5000))).rejects.toThrow();
    expect((await db.checklistItems.get(it.id))?.text).toBe('여권 사본');
  });

  it('두 기기가 각자 체크해 둘이 된 필수 항목도 한 번에 꺼진다', async () => {
    const trip = await mkTrip();
    for (let i = 0; i < 2; i++) {
      const r = await checklistRepo.add(trip.id, 'essentials', { text: 'JP:arrival' });
      await checklistRepo.setChecked(r.id, true);
    }
    await checklistRepo.setEssential(trip.id, 'JP:arrival', false);
    expect((await checklistRepo.list(trip.id, 'essentials')).map((r) => r.checked)).toEqual([
      false,
      false,
    ]);
  });

  it('방문 표시가 둘이면 가장 최근 것만 본다', async () => {
    const base = { tripId: 't', itemId: 'i', createdAt: ago(3), dirty: 0 as const };
    await db.itemMarks.bulkAdd([
      { ...base, id: 'old', visit: 'visited', updatedAt: ago(2) },
      { ...base, id: 'new', updatedAt: ago(1) },
    ]);
    expect(await markRepo.listWithVisit()).toEqual([]);
  });
});

describe('예약 일정이 두 벌이 되지 않게', () => {
  const mkFlight = (tripId: string) =>
    bookingRepo.create({
      tripId,
      kind: 'flight',
      title: 'KE705',
      start: { date: '2099-01-01', time: '10:00', place: 'ICN' },
      end: { date: '2099-01-01', time: '12:30', place: 'NRT' },
    });

  it('두 기기가 각자 넣어도 같은 id로 만든다', async () => {
    const trip = await mkTrip();
    const b = await mkFlight(trip.id);
    await placeBookingsInPlan(trip.id, label);
    const first = (await itemRepo.listByTrip(trip.id)).map((i) => i.id).sort();
    expect(first).toHaveLength(2);
    // 예약만 받은 다른 기기
    await db.items.clear();
    await bookingRepo.update(b.id, { plannedAt: undefined });
    await placeBookingsInPlan(trip.id, label);
    expect((await itemRepo.listByTrip(trip.id)).map((i) => i.id).sort()).toEqual(first);
  });

  it('중간에 실패하면 하나도 넣지 않고 다음에 다시 넣는다', async () => {
    const trip = await mkTrip();
    await mkFlight(trip.id);
    const create = itemRepo.create.bind(itemRepo);
    let n = 0;
    const spy = vi.spyOn(itemRepo, 'create').mockImplementation((...args) => {
      if (++n === 2) throw new Error('꺼짐');
      return create(...args);
    });
    await expect(placeBookingsInPlan(trip.id, label)).rejects.toThrow('꺼짐');
    expect(await itemRepo.listByTrip(trip.id)).toEqual([]);
    spy.mockRestore();
    expect(await placeBookingsInPlan(trip.id, label)).toBe(2);
  });

  it('일정과 예약을 함께 복제하면 예약 일정은 새 예약에 이어진다', async () => {
    const trip = await mkTrip();
    await mkFlight(trip.id);
    await placeBookingsInPlan(trip.id, label);
    const made = await cloneTrip(trip, {
      title: '또',
      startDate: '2099-03-01',
      items: true,
      checklist: false,
      bookings: true,
    });
    const [b] = await bookingRepo.listByTrip(made.id);
    expect((await itemRepo.listByTrip(made.id)).map((i) => i.bookingId)).toEqual([b!.id, b!.id]);
    expect(await placeBookingsInPlan(made.id, label)).toBe(0);
  });

  it('복제가 중간에 실패하면 반쪽 여행을 남기지 않는다', async () => {
    const trip = await mkTrip();
    await mkItem(trip.id, '센소지');
    vi.spyOn(itemRepo, 'create').mockRejectedValue(new Error('db'));
    await expect(
      cloneTrip(trip, {
        title: '또',
        startDate: '2099-03-01',
        items: true,
        checklist: false,
        bookings: false,
      }),
    ).rejects.toThrow();
    expect(await db.trips.count()).toBe(1);
  });

  it('연결할 일정이 그새 지워졌으면 예약이 만든 칸도 그대로 둔다', async () => {
    const trip = await mkTrip();
    const target = await mkItem(trip.id, '센소지');
    const ticket = await bookingRepo.create({
      tripId: trip.id,
      kind: 'ticket',
      title: '입장권',
      start: { date: '2099-01-01', time: '11:00' },
    });
    await placeBookingsInPlan(trip.id, label);
    await itemRepo.softDelete(target.id);
    await expect(attachBooking(ticket.id, target.id)).rejects.toThrow();
    expect((await itemRepo.listByTrip(trip.id)).map((i) => i.title)).toEqual(['입장권']);
  });
});

it('백업에서 넣고 아직 못 올린 행(dirty 2)도 "안 올린 것"으로 센다', async () => {
  const trip = await mkTrip();
  await db.trips.update(trip.id, { dirty: 2 });
  expect(await pendingCount()).toBe(1);
});

it('날짜 바꾸기는 그새 지워진 일정을 건드리지 않는다', async () => {
  const trip = await mkTrip();
  const item = await mkItem(trip.id, '지운 일정');
  await itemRepo.softDelete(item.id);
  const before = await db.items.get(item.id);
  await itemRepo.setDates(trip.id, [{ id: item.id, to: '2099-01-02' }]);
  expect(await db.items.get(item.id)).toEqual(before);
});
