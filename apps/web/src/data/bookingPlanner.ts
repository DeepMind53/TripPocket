import type { Booking } from '@trippocket/shared';
import {
  bookingsToPlan,
  draftPatch,
  legacyCarItems,
  pairDrafts,
  planDraftsFromBooking,
  timeSlotIndex,
} from '../domain/bookingPlan';
import { nowIso } from './clock';
import { atomic } from './repositories/atomic';
import { bookingRepo } from './repositories/bookingRepo';
import { itemRepo } from './repositories/itemRepo';
import { stableId } from './stableId';

const running = new Set<string>();

/**
 * 아직 일정표에 없는 예약을 시각에 맞는 자리에 한 번만 넣는다 (사용자 요청 2026-10-26).
 * 넣은 뒤에는 예약에 plannedAt을 남겨, 일정을 옮기거나 지워도 다시 넣지 않는다.
 * 일정 id는 (예약, 몇째 칸)으로 정한다 — 두 기기가 오프라인에서 각자 넣어도 합칠 때 한 벌이 되게
 * 넣은 일정 수를 돌려준다
 */
export async function placeBookingsInPlan(
  tripId: string,
  arriveLabel: (airport: string) => string,
  /** 항공 출발 공항 일정 이름 (출발 2시간 전, 2026-12-06) — 없으면 넣지 않는다 */
  checkinLabel?: (airport: string) => string,
  carLabel?: (step: 'pickup' | 'return') => string,
): Promise<number> {
  if (running.has(tripId)) return 0;
  running.add(tripId);
  try {
    const [bookings, items] = await Promise.all([
      bookingRepo.listByTrip(tripId),
      itemRepo.listByTrip(tripId),
    ]);
    let added = 0;
    // 예전 렌터카 일정("차종 · 지점 → 지점" 이동 하나)은 지우고 수령·반납 두 일정으로 다시 (2026-12-16 사용자 요청)
    const legacy = legacyCarItems(bookings, items);
    const redo = new Set(legacy.map((i) => i.bookingId));
    const left = items.filter((i) => !legacy.includes(i));
    const todo = [
      ...bookingsToPlan(bookings, left),
      ...bookings.filter((b) => redo.has(b.id) && !left.some((i) => i.bookingId === b.id)),
    ].filter((b, i, all) => all.findIndex((x) => x.id === b.id) === i);
    // 새 두 일정이 이미 있으면(다른 기기가 먼저 바꿈) 예전 것만 지운다
    for (const it of legacy)
      if (!todo.some((b) => b.id === it.bookingId)) await itemRepo.softDelete(it.id);
    for (const b of todo) {
      const drafts = await Promise.all(
        planDraftsFromBooking(b, arriveLabel, checkinLabel, carLabel).map(async (d, i) => ({
          d,
          id: await stableId(`booking-item:${b.id}:${i}`),
        })),
      );
      // 예약 하나는 한 번에 — 중간에 멈추면 일부만 들어가고, 연결된 일정이 있다고 보아 나머지는 영영 안 들어간다
      added += await atomic(async () => {
        const cur = await bookingRepo.get(b.id);
        // 다른 탭·동기화가 먼저 넣었거나 그새 지웠으면 그만둔다
        if (!cur || cur.plannedAt !== b.plannedAt) return 0;
        for (const it of legacy) if (it.bookingId === b.id) await itemRepo.softDelete(it.id);
        let n = 0;
        for (const { d, id } of drafts) {
          const taken = await itemRepo.taken(id);
          if (taken === 'alive') continue;
          const day = await itemRepo.listByDay(tripId, d.date);
          // 전에 지운 칸이면(연결을 끊고 다시 넣기) 새 id로 — 지운 기록은 휴지통에 그대로 둔다
          await itemRepo.create(
            { tripId, ...d },
            timeSlotIndex(day, d.startTime),
            taken ? undefined : id,
          );
          n++;
        }
        await bookingRepo.update(b.id, { plannedAt: nowIso() });
        return n;
      });
    }
    return added;
  } finally {
    running.delete(tripId);
  }
}

/**
 * 예약을 고치면 이미 일정표에 들어간 그 예약 일정도 맞춘다 (사용자 요청 2026-10-26).
 * 제목·시각·장소·이동 정보를 덮어쓰고, 날짜가 바뀌면 새 날의 시각 자리로 옮긴다.
 * 메모·다녀옴·방문 기록은 그대로, 사용자가 지운 일정은 다시 만들지 않는다. 바꾼 일정 수를 돌려준다
 */
export async function syncBookingToPlan(
  bookingId: string,
  arriveLabel: (airport: string) => string,
  checkinLabel?: (airport: string) => string,
  carLabel?: (step: 'pickup' | 'return') => string,
  /** 렌터카 반납을 이번에 처음 넣음 → 반납 일정을 새로 만든다 (2026-12-17 사용자 제보).
   *  그 밖에는 짝 없는 일정을 만들지 않는다 (사용자가 지운 일정은 다시 만들지 않게) */
  addReturn = false,
  /** 고치기 전 예약 — 일정에 들어가는 내용(날짜·시각·장소·이름)이 그대로면 일정을 건드리지 않는다 (2026-12-30) */
  before?: Booking,
): Promise<number> {
  const booking = await bookingRepo.get(bookingId);
  // 기존 일정에 연결한 투어·티켓은 그 일정을 그대로 둔다 (2026-11-26 사용자 결정)
  if (!booking || !booking.plannedAt || booking.attachedItemId) return 0;
  const linked = (await itemRepo.listByTrip(booking.tripId)).filter(
    (i) => i.bookingId === bookingId,
  );
  const drafts = planDraftsFromBooking(booking, arriveLabel, checkinLabel, carLabel);
  // 메모·예약번호만 고쳤는데 일정에서 따로 바꾼 시각·이름이 예약 값으로 돌아가지 않게
  if (
    before &&
    !addReturn &&
    JSON.stringify(planDraftsFromBooking(before, arriveLabel, checkinLabel, carLabel)) ===
      JSON.stringify(drafts)
  )
    return 0;
  // 렌터카는 날짜·시각 순서로 대여 → 반납 짝 (일정 이름을 "수령"에서 "대여"로 바꿔도 맞게, 2026-12-17)
  const pairs =
    booking.kind === 'car'
      ? [...linked]
          .sort((a, b) =>
            `${a.date} ${a.startTime ?? ''}`.localeCompare(`${b.date} ${b.startTime ?? ''}`),
          )
          .slice(0, drafts.length)
          .map((item, i) => ({ item, draft: drafts[i]! }))
      : pairDrafts(linked, drafts);
  for (const { item, draft } of pairs) {
    await itemRepo.update(item.id, draftPatch(item, draft));
    if (item.date !== draft.date) {
      const day = (await itemRepo.listByDay(booking.tripId, draft.date)).filter(
        (i) => i.id !== item.id,
      );
      await itemRepo.move(item.id, draft.date, timeSlotIndex(day, draft.startTime));
    }
  }
  let added = 0;
  if (addReturn && booking.kind === 'car' && booking.end) {
    const ret = drafts[1];
    if (ret && !pairs.some((p) => p.draft === ret)) {
      const day = await itemRepo.listByDay(booking.tripId, ret.date);
      await itemRepo.create({ tripId: booking.tripId, ...ret }, timeSlotIndex(day, ret.startTime));
      added = 1;
    }
  }
  return pairs.length + added;
}
