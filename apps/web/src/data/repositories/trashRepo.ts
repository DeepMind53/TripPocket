import type {
  Booking,
  ChecklistItem,
  ChecklistTemplate,
  ItineraryItem,
  SavedPlace,
} from '@trippocket/shared';
import { deletedAtMs } from '../../domain/tombstone';
import { db } from '../db';
import { canEditTrip } from '../tripRoles';
import { bookingRepo } from './bookingRepo';
import { checklistRepo, isMyChecklistItem } from './checklistRepo';
import { itemRepo } from './itemRepo';
import { savedPlaceRepo } from './savedPlaceRepo';
import { templateRepo } from './templateRepo';
import { tripRepo } from './tripRepo';

/** 지운 것을 되살릴 수 있는 기간 (사용자 결정 2026-10-27 — 용량 때문에 1주일) */
export const TRASH_DAYS = 7;
const KEEP_MS = TRASH_DAYS * 24 * 60 * 60 * 1000;
/** 여행과 함께 지운 것으로 보는 시간 차 — 여행을 되살리면 같이 되살린다 */
const SAME_BATCH_MS = 2 * 60 * 1000;

export type TrashKind = 'trip' | 'item' | 'booking' | 'checklist' | 'saved' | 'template';

export interface TrashEntry {
  kind: TrashKind;
  id: string;
  title: string;
  deletedAt: string;
  /** 여행 안의 것이면 그 여행 (여행 이름 표시) */
  tripId?: string | undefined;
}

/** 여행 안의 표 (동기화하는 것) */
const IN_TRIP = () =>
  [
    db.items,
    db.bookings,
    db.checklistItems,
    db.itemMarks,
    db.dayNotes,
  ] as unknown as (typeof db.items)[];

/** 이 여행들 안의 것을 기기에서 지운다. 서버에 아직 안 올린 것(dirty)은 남긴다 */
async function dropInTrips(tripIds: string[]): Promise<number> {
  if (tripIds.length === 0) return 0;
  let n = 0;
  for (const table of IN_TRIP())
    n += await table
      .where('tripId')
      .anyOf(tripIds)
      .filter((r) => r.dirty === 0)
      .delete();
  // 받아 둔 예약 문서도 — 서버에 못 올린 것은 유일한 원본이라 남긴다
  await db.attachments.filter((a) => a.remote === 1 && tripIds.includes(a.tripId)).delete();
  return n;
}

const recent = (r: { deletedAt?: string | undefined }, now: number) =>
  !!r.deletedAt && now - deletedAtMs(r) < KEEP_MS;

/**
 * 삭제 기록 복원 (마이 → 삭제 기록 복원, 사용자 요청 2026-10-27).
 * 기기 DB에 남은 삭제 표시(deletedAt)를 7일 동안 보여 주고 되살린다. 함께 쓰는 여행은 다른 멤버가 지운 것도
 * 동기화로 받아 오므로 소유자 기기에서도 보이고 되살릴 수 있다 (고칠 권한이 있는 여행만)
 */
export const trashRepo = {
  async list(now = Date.now()): Promise<TrashEntry[]> {
    const [trips, items, bookings, checklist, saved, templates] = await Promise.all([
      db.trips.filter((r) => recent(r, now)).toArray(),
      db.items.filter((r) => recent(r, now)).toArray(),
      db.bookings.filter((r) => recent(r, now)).toArray(),
      db.checklistItems.filter((r) => recent(r, now)).toArray(),
      db.savedPlaces.filter((r) => recent(r, now)).toArray(),
      db.checklistTemplates.filter((r) => recent(r, now)).toArray(),
    ]);
    const deletedTrips = new Set(trips.map((t) => t.id));
    // 지운 여행 안의 것은 여행 한 줄로 (여행을 되살리면 함께)
    const inLiveTrip = <T extends { tripId: string }>(r: T) =>
      !deletedTrips.has(r.tripId) && canEditTrip(r.tripId);
    const out: TrashEntry[] = [
      ...trips
        .filter((t) => canEditTrip(t.id))
        .map((t) => ({ kind: 'trip' as const, id: t.id, title: t.title, deletedAt: t.deletedAt! })),
      ...items.filter(inLiveTrip).map((i: ItineraryItem) => ({
        kind: 'item' as const,
        id: i.id,
        title: i.kind === 'note' ? (i.memo ?? i.title).split('\n')[0]! : i.title,
        deletedAt: i.deletedAt!,
        tripId: i.tripId,
      })),
      ...bookings.filter(inLiveTrip).map((b: Booking) => ({
        kind: 'booking' as const,
        id: b.id,
        title: b.title,
        deletedAt: b.deletedAt!,
        tripId: b.tripId,
      })),
      // 준비물은 사람별 — 내 것만 (일행 것은 그 사람만 되살린다. 보기 전용 멤버도 자기 것은 됨)
      ...checklist
        .filter((c) => !deletedTrips.has(c.tripId) && isMyChecklistItem(c))
        .map((c: ChecklistItem) => ({
          kind: 'checklist' as const,
          id: c.id,
          title: c.text,
          deletedAt: c.deletedAt!,
          tripId: c.tripId,
        })),
      ...saved.map((s: SavedPlace) => ({
        kind: 'saved' as const,
        id: s.id,
        title: s.name,
        deletedAt: s.deletedAt!,
      })),
      ...templates.map((tp: ChecklistTemplate) => ({
        kind: 'template' as const,
        id: tp.id,
        title: tp.name,
        deletedAt: tp.deletedAt!,
      })),
    ];
    return out.sort((a, b) => (a.deletedAt < b.deletedAt ? 1 : -1));
  },

  /** 되살리기. 여행이면 그때 함께 지운 일정·예약·준비물도 */
  async restore(e: Pick<TrashEntry, 'kind' | 'id'>): Promise<void> {
    switch (e.kind) {
      case 'trip': {
        const trip = await db.trips.get(e.id);
        if (!trip?.deletedAt) return;
        const at = Date.parse(trip.deletedAt);
        const near = (d?: string) => !!d && Math.abs(Date.parse(d) - at) <= SAME_BATCH_MS;
        // 전부 되살아나거나 그대로거나 — 중간에 멈추면 여행이 목록에서 사라져 나머지를 다시 살릴 수 없다
        await db.transaction(
          'rw',
          [db.trips, db.items, db.bookings, db.checklistItems, db.syncState],
          async () => {
            await tripRepo.restore(e.id);
            for (const i of await db.items.where('tripId').equals(e.id).toArray())
              if (near(i.deletedAt)) await itemRepo.restore(i.id);
            for (const b of await db.bookings.where('tripId').equals(e.id).toArray())
              if (near(b.deletedAt)) await bookingRepo.restore(b.id);
            for (const c of await db.checklistItems.where('tripId').equals(e.id).toArray())
              if (near(c.deletedAt) && isMyChecklistItem(c)) await checklistRepo.restore(c.id);
          },
        );
        return;
      }
      case 'item':
        return itemRepo.restore(e.id);
      case 'booking':
        return bookingRepo.restore(e.id);
      case 'checklist':
        return checklistRepo.restore(e.id);
      case 'saved':
        return savedPlaceRepo.restore(e.id);
      case 'template':
        return templateRepo.restore(e.id);
    }
  },

  /**
   * 7일 넘은 삭제 표시는 기기에서 아예 지운다 (용량, 동기화하는 표 전부). 서버에 아직 안 올린 것(dirty)은 남긴다 —
   * 올라간 뒤 다음 정리 때 지워진다. 지운 수를 돌려준다
   */
  async purge(now = Date.now()): Promise<number> {
    const old = (r: { deletedAt?: string | undefined; dirty: number }) =>
      !!r.deletedAt && now - deletedAtMs(r) >= KEEP_MS && r.dirty === 0;
    let n = 0;
    const oldTrips = (await db.trips.filter(old).primaryKeys()) as string[];
    // 이번에 아예 지울 일정 — 붙어 있던 사진·영수증을 함께 지운다
    const goneItems = new Set(
      (await db.items
        .filter((i) => old(i) || (i.dirty === 0 && oldTrips.includes(i.tripId)))
        .primaryKeys()) as string[],
    );
    // 이제 되살릴 수 없는 예약·일정에 붙은 문서도 (2026-12-30 사용자 결정). 서버 것은 서버가 같은 때 지운다
    const goneDocs = new Set([
      ...((await db.bookings.filter(old).primaryKeys()) as string[]),
      ...((await db.items.filter(old).primaryKeys()) as string[]).map((id) => `item:${id}`),
    ]);
    if (goneDocs.size)
      await db.attachments
        .where('bookingId')
        .anyOf([...goneDocs])
        .delete();
    // 지운 여행은 안의 것도 함께 — 여행만 지우면 일정·예약번호가 보이지 않게 남았다 (2026-12-28 점검)
    n += await dropInTrips(oldTrips);
    const liveTrips = new Set((await db.trips.toCollection().primaryKeys()) as string[]);
    for (const table of [
      db.trips,
      db.items,
      db.bookings,
      db.checklistItems,
      db.savedPlaces,
      db.checklistTemplates,
      // 내 기록(방문 표시·하루 한 줄)의 삭제 표시도 — 빠뜨리면 기기에 계속 쌓인다
      db.itemMarks,
      db.dayNotes,
    ] as const) {
      const ids = (await (table as typeof db.items)
        .filter(
          (r) =>
            old(r) &&
            // 일행에게서 받았다가 지운 필수 항목은 표시를 남긴다 — 없애면 공유 중인 것을 다시 받는다
            !((r as { sourceId?: string }).sourceId && liveTrips.has(r.tripId)),
        )
        .primaryKeys()) as string[];
      await (table as typeof db.items).bulkDelete(ids);
      n += ids.length;
    }
    // 이번에 아예 지운 일정에 붙어 있던 기기 전용 사진·영수증도 (ADR-0012).
    // 일정이 다른 까닭으로 없으면(여행에서 빠짐·계정 바꿈) 남긴다 — 이 기기에만 있는 원본이다
    if (goneItems.size) await db.photos.filter((p) => goneItems.has(p.itemId)).delete();
    return n;
  },

  /**
   * 여행이 이미 없어진 일정·예약·준비물 등 (예전에 여행만 지워진 것) 지우기.
   * **계정 것을 다 받은 뒤에만** 부른다 (syncEngine) — 받는 중에는 여행보다 일정이 먼저 올 수 있다
   */
  async purgeOrphans(): Promise<number> {
    const trips = new Set((await db.trips.toCollection().primaryKeys()) as string[]);
    const gone = new Set<string>();
    for (const table of IN_TRIP())
      for (const id of (await table.orderBy('tripId').uniqueKeys()) as unknown as string[])
        if (!trips.has(id)) gone.add(id);
    return dropInTrips([...gone]);
  },
};
