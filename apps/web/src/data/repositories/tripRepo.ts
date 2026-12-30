import { uuidv7, type Trip } from '@trippocket/shared';
import { loadSchemas } from './schemas';
import { nowIso } from '../clock';
import { db, toDomain } from '../db';
import { restoredTripKey } from '../sync/syncKeys';
import { parseKeeping } from './parseKeeping';

export type NewTrip = Omit<
  Trip,
  'id' | 'createdAt' | 'updatedAt' | 'deletedAt' | 'rev' | 'archivedAt'
>;
export type TripPatch = Partial<NewTrip>;

/** 여행 저장소. 모든 쓰기는 검증 → updatedAt 갱신 → dirty 표시 (docs/conventions/coding-rules.md §4) */
export const tripRepo = {
  async create(input: NewTrip): Promise<Trip> {
    const { TripSchema } = await loadSchemas();
    const now = nowIso();
    const trip = TripSchema.parse({ ...input, id: uuidv7(), createdAt: now, updatedAt: now });
    await db.trips.add({ ...trip, dirty: 1 });
    return trip;
  },

  /** 삭제되지 않은 여행 하나 */
  async get(id: string): Promise<Trip | undefined> {
    const row = await db.trips.get(id);
    return row && !row.deletedAt ? toDomain(row) : undefined;
  },

  /** 삭제되지 않은 여행 전체, 시작일 순 */
  async listActive(): Promise<Trip[]> {
    const rows = await db.trips
      .orderBy('startDate')
      .filter((t) => !t.deletedAt)
      .toArray();
    return rows.map(toDomain);
  },

  /** 지운 것까지 전부 — 백업 미리보기가 지금 기기와 비교할 때. 지운 지 오래돼 비운 것은 없다 */
  async listForRestore(): Promise<(Trip & { onServer: boolean })[]> {
    return (await db.trips.toArray()).map((r) => ({
      ...toDomain(r),
      onServer: (r as { rev?: number }).rev !== undefined,
    }));
  },

  async update(id: string, patch: TripPatch): Promise<Trip> {
    const { TripSchema } = await loadSchemas();
    return db.transaction('rw', db.trips, async () => {
      const row = await db.trips.get(id);
      if (!row || row.deletedAt) throw new Error(`여행을 찾을 수 없어요: ${id}`);
      const trip = parseKeeping(TripSchema, { ...toDomain(row), ...patch, updatedAt: nowIso() });
      await db.trips.put({ ...trip, dirty: 1 });
      return trip;
    });
  },

  /** 휴지통으로 (실행 취소·동기화를 위해 바로 지우지 않는다) */
  async softDelete(id: string): Promise<void> {
    const now = nowIso();
    await db.trips.update(id, { deletedAt: now, updatedAt: now, dirty: 1 });
  },

  async restore(id: string): Promise<void> {
    await db.transaction('rw', [db.trips, db.syncState], async () => {
      const row = await db.trips.get(id);
      if (!row?.deletedAt) return;
      // 삭제가 서버까지 갔던 여행이면 처음 지운 시각을 남긴다 — 늦게 되살아나면 안의 것도 다시 올리게 (syncEngine)
      const key = restoredTripKey(id);
      if (row.dirty !== 1 && !(await db.syncState.get(key))) {
        // 서버가 받은 시각과 다르면 이른 쪽 — 서버가 이미 비웠을 수 있으면 다시 올리게
        const seen = (row as { deletedSeenAt?: string }).deletedSeenAt;
        const value = seen && seen < row.deletedAt ? seen : row.deletedAt;
        await db.syncState.put({ key, value });
      }
      await db.trips.update(id, { deletedAt: undefined, updatedAt: nowIso(), dirty: 1 });
    });
  },
};
