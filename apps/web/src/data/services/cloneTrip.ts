import { addDays, diffDays, type Booking, type LocalDate, type Trip } from '@trippocket/shared';
import { bookingRepo } from '../repositories/bookingRepo';
import { checklistRepo } from '../repositories/checklistRepo';
import { itemRepo } from '../repositories/itemRepo';
import { tripRepo } from '../repositories/tripRepo';

/**
 * 여행 복제 (실험실 "여행 복제", docs/35 B19①): 지난 여행을 틀로 새 여행. 날짜는 새 시작일만큼 밀린다.
 * 가져오지 않는 것: 방문 기록·사진·문서·일행·하루 기록(개인·지난 기록), Plan B 대안 일정, 필수 항목 체크.
 * 예약은 고르면 가져오되 예약번호·바우처·일정 연결은 뺀다 (지난 예약이라)
 */
export interface CloneOptions {
  title: string;
  startDate: LocalDate;
  items: boolean;
  checklist: boolean;
  bookings: boolean;
}

export async function cloneTrip(src: Trip, opts: CloneOptions): Promise<Trip> {
  const shift = diffDays(src.startDate, opts.startDate);
  const move = (d: LocalDate) => addDays(d, shift);
  const trip = await tripRepo.create({
    title: opts.title.trim() || src.title,
    destinations: src.destinations,
    startDate: opts.startDate,
    endDate: move(src.endDate),
    timezone: src.timezone,
    cover: src.cover,
  });
  if (opts.items)
    for (const i of await itemRepo.listByTrip(src.id)) {
      if (i.planId) continue;
      await itemRepo.create({
        tripId: trip.id,
        date: i.date ? move(i.date) : null,
        kind: i.kind,
        title: i.title,
        ...(i.startTime ? { startTime: i.startTime } : {}),
        ...(i.endTime ? { endTime: i.endTime } : {}),
        ...(i.timezone ? { timezone: i.timezone } : {}),
        ...(i.place ? { place: i.place } : {}),
        ...(i.transport ? { transport: i.transport } : {}),
        ...(i.url ? { url: i.url } : {}),
        ...(i.memo ? { memo: i.memo } : {}),
        ...(i.reserveLinks ? { reserveLinks: i.reserveLinks } : {}),
      });
    }
  if (opts.checklist)
    for (const list of ['packing', 'todo'] as const)
      for (const c of await checklistRepo.list(src.id, list))
        await checklistRepo.add(trip.id, list, {
          text: c.text,
          ...(c.category ? { category: c.category } : {}),
        });
  if (opts.bookings)
    for (const b of await bookingRepo.listByTrip(src.id)) {
      const point = (p: Booking['start']) => ({ ...p, date: move(p.date) });
      const details = b.details ? { ...b.details } : undefined;
      if (details) {
        delete details.voucherUrl;
        delete details.cancelBy;
        delete details.breakfastDates;
      }
      await bookingRepo.create({
        tripId: trip.id,
        kind: b.kind,
        title: b.title,
        ...(b.provider ? { provider: b.provider } : {}),
        start: point(b.start),
        ...(b.end ? { end: point(b.end) } : {}),
        ...(details ? { details } : {}),
        ...(b.memo ? { memo: b.memo } : {}),
      });
    }
  return trip;
}
