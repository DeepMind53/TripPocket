import Dexie from 'dexie';
import { TripPocketDB } from '../db';

const NAME = 'migration-v19-test';
afterEach(async () => {
  await Dexie.delete(NAME);
});

it('저장소 v18 → v19: 예전 사진·일정은 그대로, 축소판·예약 링크·그대로 두기를 붙일 수 있다 (docs/35 A2)', async () => {
  const old = new Dexie(NAME);
  old.version(18).stores({
    photos: 'id, tripId, itemId',
    items: 'id, tripId, [tripId+date], updatedAt, dirty',
  });
  await old
    .table('photos')
    .add({ id: 'p', tripId: 't', itemId: 'i', kind: 'photo', createdAt: 'x' });
  await old
    .table('items')
    .add({ id: 'i', tripId: 't', date: null, order: 'a', kind: 'food', title: '면옥' });
  old.close();
  const db = new TripPocketDB(NAME);
  expect(db.verno).toBeGreaterThanOrEqual(19);
  expect((await db.photos.get('p'))?.thumb).toBeUndefined();
  await db.photos.update('p', { thumb: new Blob(['t']) });
  expect((await db.photos.get('p'))?.thumb).toBeDefined();
  await db.items.update('i', {
    reserveLinks: { naver: 'https://naver.me/a' },
    bookingDriftOk: '2026-12-04 14:00',
  });
  expect((await db.items.get('i'))?.reserveLinks?.naver).toBe('https://naver.me/a');
  db.close();
});
