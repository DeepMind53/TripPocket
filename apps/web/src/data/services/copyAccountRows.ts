import { SYNC_TABLES, uuidv7, type PullResult, type SyncTable } from '@trippocket/shared';
import { api } from '../api/client';
import { db, type Stored } from '../db';
import { idSwapper } from './backupCopy';

interface Row {
  id: string;
  tripId?: string;
  ownerId?: string;
  rev?: number;
  deletedAt?: string;
}
const rowsOf = (t: SyncTable) =>
  db[t] as unknown as {
    toArray(): Promise<Row[]>;
    bulkDelete(ids: string[]): Promise<void>;
    bulkAdd(rows: Stored<Row>[]): Promise<unknown>;
  };

/** 지금 계정이 멤버인 여행 — 바뀐 행은 받지 않게 아주 뒤 순번부터 묻는다 */
async function myTrips(): Promise<Set<string>> {
  const res = await api<PullResult>(`/api/sync/pull?since=${Number.MAX_SAFE_INTEGER}&limit=1`);
  if (!res.ok || !res.data.roles) throw new Error('offline');
  return new Set(Object.keys(res.data.roles));
}

/**
 * 앞 계정(prev)에서 받은 것을 새 id 사본으로 바꾼다 (2026-12-30 사용자 결정). 같은 id면 서버가 남의 것으로 보고 모두 거부한다.
 * 지금 계정도 멤버인 여행은 그대로 둔다. 일행의 준비물과 지운 기록은 사본에 넣지 않는다. 사진·받아 둔 문서는 사본으로 옮긴다
 */
export async function copyAccountRows(prev: string): Promise<void> {
  const all = new Map<SyncTable, Row[]>();
  for (const t of SYNC_TABLES) all.set(t, await rowsOf(t).toArray());
  // 서버에 올라간 적 없는 여행은 이 기기에서 만든 것이라 그대로 올리면 된다
  const uploaded = all.get('trips')!.filter((r) => r.rev !== undefined);
  const personal = [...all.get('savedPlaces')!, ...all.get('checklistTemplates')!];
  if (!uploaded.length && !personal.some((r) => r.rev !== undefined)) return;
  const mine = uploaded.length ? await myTrips() : new Set<string>();
  const foreign = new Set(uploaded.filter((r) => !mine.has(r.id)).map((r) => r.id));

  const map = new Map<string, string>();
  const moved = new Map<SyncTable, Row[]>();
  const drop = new Map<SyncTable, string[]>();
  for (const t of SYNC_TABLES) {
    const rows = all
      .get(t)!
      .filter((r) =>
        t === 'trips' ? foreign.has(r.id) : r.tripId ? foreign.has(r.tripId) : r.rev !== undefined,
      );
    drop.set(
      t,
      rows.map((r) => r.id),
    );
    const copy = rows.filter((r) => !r.deletedAt && (!r.ownerId || r.ownerId === prev));
    for (const r of copy) map.set(r.id, uuidv7());
    moved.set(t, copy);
  }
  const { swap, swapId } = idSwapper(map);
  await db.transaction(
    'rw',
    [...SYNC_TABLES.map((t) => db[t]), db.photos, db.attachments, db.settings],
    async () => {
      for (const t of SYNC_TABLES) {
        await rowsOf(t).bulkDelete(drop.get(t)!);
        await rowsOf(t).bulkAdd(moved.get(t)!.map((r) => ({ ...swap(r), dirty: 1 as const })));
      }
      await db.photos
        .filter((p) => foreign.has(p.tripId))
        .modify((p) => {
          p.tripId = swapId(p.tripId);
          p.itemId = swapId(p.itemId);
          delete p.sharedAt;
        });
      const docs = await db.attachments.filter((a) => foreign.has(a.tripId)).toArray();
      await db.attachments.bulkDelete(docs.map((d) => d.id));
      await db.attachments.bulkAdd(
        docs
          .filter((d) => d.blob)
          .map(({ serverFullAt: _f, ...d }) => ({
            ...d,
            id: uuidv7(),
            tripId: swapId(d.tripId),
            bookingId: swapId(d.bookingId),
            remote: 0 as const,
          })),
      );
      // 여행마다 둔 설정(준비물 분류 순서 등)
      for (const s of await db.settings.toArray()) {
        const key = swapId(s.key);
        if (key === s.key) continue;
        await db.settings.delete(s.key);
        await db.settings.put({ ...s, key });
      }
    },
  );
}
