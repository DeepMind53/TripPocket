import Dexie from 'dexie';
import { TripPocketDB } from '../db';

const NAME = 'migration-v22-test';
afterEach(async () => {
  await Dexie.delete(NAME);
});

it('저장소 v21 → v22: 예전 준비물은 무게·담당 없음, 적을 수 있다 (2026-12-14)', async () => {
  const old = new Dexie(NAME);
  old.version(21).stores({ checklistItems: 'id, [tripId+list], updatedAt, dirty' });
  await old.table('checklistItems').add({
    id: 'c',
    tripId: 't',
    list: 'packing',
    text: '우산',
    checked: false,
    order: 'a',
  });
  old.close();
  const db = new TripPocketDB(NAME);
  expect(db.verno).toBeGreaterThanOrEqual(22);
  const row = await db.checklistItems.get('c');
  expect(row?.text).toBe('우산');
  expect(row?.weightG).toBeUndefined();
  expect(row?.assignee).toBeUndefined();
  await db.checklistItems.update('c', { weightG: 350, assignee: '민지' });
  expect(await db.checklistItems.get('c')).toMatchObject({ weightG: 350, assignee: '민지' });
  db.close();
});
