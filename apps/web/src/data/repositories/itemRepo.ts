import {
  compareKeys,
  keyBetween,
  keysBetween,
  uuidv7,
  type ItineraryItem,
  type LocalDate,
} from '@trippocket/shared';
import { loadSchemas } from './schemas';
import { nowIso } from '../clock';
import { db, toDomain, type Stored } from '../db';
import { visitPatch, type Visit } from '../../domain/visit';
import { markRepo, marksOf, withMark } from './markRepo';
import { parseKeeping } from './parseKeeping';
import { orderChanges } from '../../domain/orderKeys';
import type { DateMove } from '../../domain/schedule';

/** 읽은 일정에 내 방문·다녀옴 표시를 덮어 쓴다 (2026-11-25 — 계정마다 따로, markRepo) */
async function withMarks(rows: readonly Row[]): Promise<ItineraryItem[]> {
  const marks = await marksOf(rows.map((r) => r.tripId));
  return rows.map((r) => withMark(toDomain(r), marks.get(r.id)));
}

export type NewItem = Omit<
  ItineraryItem,
  'id' | 'createdAt' | 'updatedAt' | 'deletedAt' | 'rev' | 'order'
>;
type Editable = Omit<NewItem, 'tripId' | 'date'>;
/** 날짜·순서는 move()로만 바꾼다. 값을 undefined로 주면 그 항목을 지운다 */
export type ItemPatch = { [K in keyof Editable]?: Editable[K] | undefined };

type Row = Stored<ItineraryItem>;

/** 같은 날짜(null = 가고 싶은 곳)의 일정, 정렬 키 순 */
async function dayRows(tripId: string, date: LocalDate | null): Promise<Row[]> {
  const rows = await db.items
    .where('tripId')
    .equals(tripId)
    .filter((r) => !r.deletedAt && r.date === date)
    .toArray();
  return rows.sort((a, b) => compareKeys(a.order, b.order) || compareKeys(a.id, b.id));
}

export const itemRepo = {
  /** 해당 날짜 맨 뒤에 추가 (index를 주면 그 자리에). id는 여러 기기가 같은 일정을 만들 수 있을 때만 정해 준다 */
  async create(input: NewItem, index?: number, id: string = uuidv7()): Promise<ItineraryItem> {
    const { ItineraryItemSchema } = await loadSchemas();
    // 방문·다녀옴은 일정이 아니라 내 기록에 (2026-11-25)
    const { visit, done, ...base } = input;
    const created = await db.transaction('rw', db.items, async () => {
      const siblings = await dayRows(base.tripId, base.date);
      const at = Math.max(0, Math.min(index ?? siblings.length, siblings.length));
      const prev = siblings[at - 1]?.order ?? null;
      const next = siblings[at]?.order ?? null;
      // 키가 겹친 드문 경우(다른 기기 동시 수정)는 맨 뒤로
      const order =
        prev !== null && next !== null && compareKeys(prev, next) >= 0
          ? keyBetween(siblings.at(-1)?.order ?? null, null)
          : keyBetween(prev, next);
      const now = nowIso();
      const item = ItineraryItemSchema.parse({
        ...base,
        id,
        order,
        createdAt: now,
        updatedAt: now,
      });
      await db.items.add({ ...item, dirty: 1 });
      return item;
    });
    if (visit || done) await markRepo.set(created, { visit, done });
    return withMark(created, visit || done ? ({ visit, done } as never) : undefined);
  },

  async get(id: string): Promise<ItineraryItem | undefined> {
    const row = await db.items.get(id);
    return row && !row.deletedAt ? (await withMarks([row]))[0] : undefined;
  },

  /** 이 id를 쓰는 일정이 있나 (지운 표시까지) */
  async taken(id: string): Promise<'alive' | 'deleted' | null> {
    const row = await db.items.get(id);
    return row ? (row.deletedAt ? 'deleted' : 'alive') : null;
  },

  /** 여행의 모든 일정: 날짜 순(가고 싶은 곳은 맨 뒤) → 정렬 키 순 */
  async listByTrip(tripId: string): Promise<ItineraryItem[]> {
    const rows = await db.items
      .where('tripId')
      .equals(tripId)
      .filter((r) => !r.deletedAt)
      .toArray();
    rows.sort((a, b) => {
      if (a.date !== b.date) {
        if (a.date === null) return 1;
        if (b.date === null) return -1;
        return compareKeys(a.date, b.date);
      }
      return compareKeys(a.order, b.order) || compareKeys(a.id, b.id);
    });
    return withMarks(rows);
  },

  /** 여러 여행의 일정 (기록 탭 회고) */
  /** 여행의 일정 개수 (여행 카드 — 전부 읽지 않고 세기만, docs/35 A9) */
  countByTrip(tripId: string): Promise<number> {
    return db.items
      .where('tripId')
      .equals(tripId)
      .filter((r) => !r.deletedAt)
      .count();
  },

  async listByTrips(tripIds: readonly string[]): Promise<ItineraryItem[]> {
    const rows = await db.items
      .where('tripId')
      .anyOf([...tripIds])
      .filter((r) => !r.deletedAt)
      .toArray();
    return withMarks(rows);
  },

  /** 방문 기록을 남긴 일정 전부 (기록 탭) — 날짜 최근 순 */
  async listVisited(): Promise<ItineraryItem[]> {
    // 지운 여행 안의 기록은 빼고 (여행만 지우면 안의 일정은 그대로 남는다)
    const live = new Set((await db.trips.filter((t) => !t.deletedAt).primaryKeys()).map(String));
    // 내 방문 기록만 (계정마다 따로, 2026-11-25) — 일행이 남긴 표시는 세지 않는다
    const ids = [...new Set((await markRepo.listWithVisit()).map((m) => m.itemId))];
    const rows = (await db.items.bulkGet(ids)).filter(
      (r): r is Row => !!r && !r.deletedAt && r.kind !== 'note' && live.has(r.tripId),
    );
    rows.sort((a, b) => compareKeys(b.date ?? '', a.date ?? '') || compareKeys(a.order, b.order));
    return withMarks(rows);
  },

  async listByDay(tripId: string, date: LocalDate | null): Promise<ItineraryItem[]> {
    return withMarks(await dayRows(tripId, date));
  },

  /**
   * 앱이 스스로 채우는 값(좌표). 사용자가 고친 것이 아니라 수정 시각은 그대로 두고 "비교 전"(2)으로 —
   * 다음 동기화 때 서버 쪽이 바뀌었으면 양보한다 (일행 수정을 덮지 않게, 2026-12-30)
   */
  async fill(id: string, patch: Pick<ItineraryItem, 'place'>): Promise<void> {
    await db.transaction('rw', db.items, async () => {
      const row = await db.items.get(id);
      if (row && !row.deletedAt) await db.items.update(id, { ...patch, dirty: row.dirty || 2 });
    });
  },

  async update(id: string, patch: ItemPatch): Promise<ItineraryItem> {
    const { ItineraryItemSchema } = await loadSchemas();
    const { visit: _pv, done: _pd, ...rest } = patch;
    // 방문·다녀옴은 내 기록에만 (계정마다 따로, 2026-11-25) — 보기 전용 여행에서도 내 표시는 남길 수 있다
    if ('done' in patch || 'visit' in patch) {
      const row = await db.items.get(id);
      if (!row || row.deletedAt) throw new Error(`일정을 찾을 수 없어요: ${id}`);
      if (row.kind !== 'note') {
        const current = (await withMarks([row]))[0]!;
        // 다녀옴(done)과 방문 기록(visit)은 함께 바뀐다 (domain/visit.ts)
        const linked = visitPatch(current, { done: patch.done, visit: patch.visit });
        const pick = <K extends 'visit' | 'done'>(k: K) =>
          k in linked ? linked[k] : k in patch ? patch[k] : current[k];
        await markRepo.set(row, { visit: pick('visit'), done: pick('done') });
      }
      if (Object.keys(rest).length === 0) return (await this.get(id))!;
    }
    await db.transaction('rw', db.items, async () => {
      const row = await db.items.get(id);
      if (!row || row.deletedAt) throw new Error(`일정을 찾을 수 없어요: ${id}`);
      const { visit: _rv, done: _rd, ...base } = toDomain(row);
      const merged: Record<string, unknown> = {
        ...base,
        ...rest,
        updatedAt: nowIso(),
      };
      for (const key of Object.keys(merged)) if (merged[key] === undefined) delete merged[key];
      const item = parseKeeping(ItineraryItemSchema, merged);
      await db.items.put({ ...item, dirty: 1 });
    });
    return (await this.get(id))!;
  },

  /**
   * 일정 묶음을 다른 날(다른 여행도)의 맨 뒤로 복제 (실험실 "하루 일정 복제", 2026-10-26).
   * 새 일정이라 예약 연결·다녀옴·방문 기록은 옮기지 않는다
   */
  async duplicate(
    items: readonly ItineraryItem[],
    tripId: string,
    date: LocalDate | null,
    /** 그날 보이는 대안 플랜 — 없으면 기본 일정으로 */
    planId?: string,
  ): Promise<number> {
    await loadSchemas();
    // 하나라도 실패하면 모두 취소 — 일부만 복제된 채 다시 누르면 겹친다
    await db.transaction('rw', db.items, async () => {
      for (const i of items) {
        const {
          id: _id,
          createdAt: _c,
          updatedAt: _u,
          deletedAt: _d,
          rev: _r,
          order: _o,
          bookingId: _b,
          done: _done,
          visit: _v,
          planId: _p,
          ...rest
        } = i;
        await this.create({ ...rest, tripId, date, ...(planId ? { planId } : {}) });
      }
    });
    return items.length;
  },

  /** 지난 일정의 방문 기록: 방문·미방문, null이면 기록 지우기 (다녀옴도 함께) */
  async setVisit(id: string, visit: Visit | null): Promise<ItineraryItem> {
    const current = await this.get(id);
    if (!current) throw new Error(`일정을 찾을 수 없어요: ${id}`);
    return this.update(id, visitPatch(current, { visit }));
  },

  /**
   * 일정을 toDate의 index 위치로 옮긴다 (다른 날로 이동 포함).
   * 옮긴 일정 하나만 저장한다. 키가 겹친 드문 경우(다른 기기 동시 수정)에만 겹친 일정의 키도 다시 매긴다.
   */
  async move(
    id: string,
    toDate: LocalDate | null,
    index: number,
    opts: {
      /** 화면에 보이는 그날 일정 id — index 는 이 안에서의 자리. 숨은 일정(다른 플랜)은 제자리에 둔다 */
      among?: readonly string[] | undefined;
      /** 다른 날로 옮길 때 들어갈 대안 플랜 (그날 보이는 플랜). 없으면 기본 일정 */
      planId?: string | undefined;
    } = {},
  ): Promise<void> {
    await db.transaction('rw', db.items, async () => {
      const row = await db.items.get(id);
      if (!row || row.deletedAt) throw new Error(`일정을 찾을 수 없어요: ${id}`);
      const siblings = (await dayRows(row.tripId, toDate)).filter((r) => r.id !== id);
      const shown = opts.among ? siblings.filter((r) => opts.among!.includes(r.id)) : siblings;
      const spot = Math.max(0, Math.min(index, shown.length));
      const at = shown[spot] ? siblings.indexOf(shown[spot]) : siblings.length;
      const prev = siblings[at - 1]?.order ?? null;
      const next = siblings[at]?.order ?? null;
      const now = nowIso();
      // 플랜은 날짜에 묶여 있다 — 날을 바꾸면 옛 플랜에서 뺀다 (2026-12-28, 전에는 아무 화면에도 안 보였다)
      const planId = row.date === toDate ? row.planId : toDate ? opts.planId : undefined;

      if (prev !== null && next !== null && compareKeys(prev, next) >= 0) {
        const ordered = [...siblings.slice(0, at), row, ...siblings.slice(at)];
        const keys = orderChanges(
          ordered.map((r) => ({ id: r.id, order: r.id === id ? null : r.order })),
        );
        await db.items.bulkPut(
          ordered
            .filter((r) => keys.has(r.id))
            .map((r) => ({
              ...r,
              ...(r.id === id ? { planId } : {}),
              date: toDate,
              order: keys.get(r.id)!,
              updatedAt: now,
              dirty: 1 as const,
            })),
        );
        return;
      }

      await db.items.update(id, {
        date: toDate,
        planId,
        order: keyBetween(prev, next),
        updatedAt: now,
        dirty: 1,
      });
    });
  },

  /**
   * 하루의 순서를 다시 매긴다 (시간순 정렬 등) — 자리가 바뀐 일정만 저장한다. ids는 화면에 보이는 그날 일정 —
   * 여기 없는 일정(다른 플랜의 것)은 제자리에 둔다
   */
  async reorderDay(tripId: string, date: LocalDate | null, ids: readonly string[]): Promise<void> {
    await db.transaction('rw', db.items, async () => {
      const rows = await dayRows(tripId, date);
      const byId = new Map(rows.map((r) => [r.id, r]));
      if (new Set(ids).size !== ids.length || ids.some((id) => !byId.has(id))) {
        throw new Error('그날 일정 목록이 바뀌었어요. 다시 시도해 주세요');
      }
      const picked = new Set(ids);
      let n = 0;
      const ordered = rows.map((r) => (picked.has(r.id) ? (byId.get(ids[n++]!) as Row) : r));
      const keys = orderChanges(ordered);
      const now = nowIso();
      await db.items.bulkPut(
        ordered
          .filter((r) => keys.has(r.id))
          .map((r) => ({ ...r, order: keys.get(r.id)!, updatedAt: now, dirty: 1 as const })),
      );
    });
  },

  /**
   * 여러 일정의 날짜를 한 번에 바꾼다 (기간 변경). 같은 날 안의 순서는 유지하고,
   * '가고 싶은 곳'으로 가는 일정은 기존 목록 뒤에 붙인다.
   */
  async setDates(
    tripId: string,
    moves: readonly DateMove[],
    /** 여행 기간을 옮길 때: 플랜도 같은 날수만큼 옮기므로 일정의 플랜을 그대로 둔다 (tripService) */
    { keepPlan = false }: { keepPlan?: boolean } = {},
  ): Promise<void> {
    if (moves.length === 0) return;
    await db.transaction('rw', db.items, async () => {
      const now = nowIso();
      const toWish = moves.filter((m) => m.to === null);
      const wishTail = (await dayRows(tripId, null)).at(-1)?.order ?? null;
      const wishKeys = keysBetween(wishTail, null, toWish.length);
      let wishIndex = 0;
      for (const m of moves) {
        // 화면을 연 사이 다른 기기에서 지운 일정은 건너뛴다
        const row = await db.items.get(m.id);
        if (!row || row.deletedAt) continue;
        await db.items.update(m.id, {
          date: m.to,
          ...(m.to && keepPlan ? {} : { planId: m.to ? m.planId : undefined }),
          ...(m.to === null ? { order: wishKeys[wishIndex++] as string } : {}),
          updatedAt: now,
          dirty: 1,
        });
      }
    });
  },

  async softDelete(id: string): Promise<void> {
    const now = nowIso();
    await db.items.update(id, { deletedAt: now, updatedAt: now, dirty: 1 });
  },

  async restore(id: string): Promise<void> {
    await db.items.update(id, { deletedAt: undefined, updatedAt: nowIso(), dirty: 1 });
  },
};
