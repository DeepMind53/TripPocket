import Dexie from 'dexie';
import { TripPocketDB } from '../db';

const NAME = 'migration-v21-test';
afterEach(async () => {
  await Dexie.delete(NAME);
});

it('저장소 v20 → v21: 이동 수단 하나(legMode)를 목록(legModes)으로 옮긴다 (2026-12-07)', async () => {
  const old = new Dexie(NAME);
  old.version(20).stores({ items: 'id, tripId, [tripId+date], updatedAt, dirty' });
  await old.table('items').bulkAdd([
    {
      id: 'a',
      tripId: 't',
      date: '2026-12-07',
      order: 'a',
      kind: 'place',
      title: 'A',
      legMode: 'bus',
    },
    { id: 'b', tripId: 't', date: '2026-12-07', order: 'b', kind: 'place', title: 'B' },
  ]);
  old.close();
  const db = new TripPocketDB(NAME);
  expect(db.verno).toBeGreaterThanOrEqual(21);
  expect(await db.items.get('a')).toMatchObject({ legMode: 'bus', legModes: ['bus'] });
  expect((await db.items.get('b'))?.legModes).toBeUndefined();
  db.close();
});
