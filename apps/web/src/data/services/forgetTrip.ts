import { db } from '../db';

/**
 * 여행을 이 기기에서만 지운다 — 서버로 보내지 않는다 (지운 표시를 남기지 않음).
 * 주인이 나를 내보냈거나 내가 나갔을 때 (2026-12-16 점검 Q2). 서버는 이미 이 여행을 내게 주지 않는다.
 * 사진·영수증(기기 전용, 내 것)은 남긴다 — 백업에 담을 수 있게. 돌려주는 값은 지운 여행 이름 (없었으면 null)
 */
export async function forgetTrip(tripId: string): Promise<string | null> {
  const tables = [
    db.trips,
    db.items,
    db.bookings,
    db.checklistItems,
    db.itemMarks,
    db.dayNotes,
    db.attachments,
  ];
  return db.transaction('rw', tables, async () => {
    const trip = await db.trips.get(tripId);
    for (const table of tables.slice(1))
      await (table as typeof db.items).where('tripId').equals(tripId).delete();
    await db.trips.delete(tripId);
    return trip?.title ?? null;
  });
}
