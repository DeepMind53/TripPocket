import Dexie from 'dexie';
import { TripPocketDB } from '../db';

const NAME = 'migration-v20-test';
afterEach(async () => {
  await Dexie.delete(NAME);
});

it('저장소 v19 → v20: 예전 일정은 이동 수단 없음(?), 고를 수 있다 (2026-12-06)', async () => {
  const old = new Dexie(NAME);
  old.version(19).stores({ items: 'id, tripId, [tripId+date], updatedAt, dirty' });
  await old
    .table('items')
    .add({ id: 'i', tripId: 't', date: '2026-12-06', order: 'a', kind: 'place', title: 'A' });
  old.close();
  const db = new TripPocketDB(NAME);
  expect(db.verno).toBeGreaterThanOrEqual(20);
  expect((await db.items.get('i'))?.legMode).toBeUndefined();
  await db.items.update('i', { legMode: 'subway' });
  expect((await db.items.get('i'))?.legMode).toBe('subway');
  db.close();
});
