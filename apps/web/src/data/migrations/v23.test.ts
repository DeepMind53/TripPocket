import Dexie from 'dexie';
import { TripPocketDB } from '../db';

const NAME = 'migration-v23-test';
afterEach(async () => {
  await Dexie.delete(NAME);
});

it('저장소 v22 → v23: 예전 사진은 공유 안 함, 공유 표시를 적을 수 있다 (2026-12-23)', async () => {
  const old = new Dexie(NAME);
  old.version(22).stores({ photos: 'id, tripId, itemId' });
  await old.table('photos').add({
    id: 'p',
    tripId: 't',
    itemId: 'i',
    kind: 'photo',
    blob: new Blob(['x']),
    createdAt: '2026-10-24T00:00:00Z',
  });
  old.close();
  const db = new TripPocketDB(NAME);
  expect(db.verno).toBeGreaterThanOrEqual(23);
  const row = await db.photos.get('p');
  expect(row?.itemId).toBe('i');
  expect(row?.sharedAt).toBeUndefined();
  await db.photos.update('p', { sharedAt: '2026-12-23T00:00:00Z' });
  expect((await db.photos.get('p'))?.sharedAt).toBe('2026-12-23T00:00:00Z');
  db.close();
});
