import { db } from '../db';
import { loadSchemas } from './schemas';

/**
 * 저장소 여러 번 쓰기를 한 묶음으로 — 하나라도 실패하면 모두 취소한다.
 * work 안에서는 저장소만 기다린다 (서버 요청·crypto를 기다리면 묶음이 먼저 끝난다 → 밖에서 미리)
 */
export async function atomic<T>(work: () => Promise<T>): Promise<T> {
  await loadSchemas();
  return db.transaction(
    'rw',
    [
      db.trips,
      db.items,
      db.bookings,
      db.checklistItems,
      db.savedPlaces,
      db.itemMarks,
      db.dayNotes,
      db.syncState,
    ],
    // async 함수로 감싸야 Dexie가 안의 await를 묶음으로 센다 (그냥 넘기면 묶음이 먼저 끝난다)
    async () => await work(),
  );
}
