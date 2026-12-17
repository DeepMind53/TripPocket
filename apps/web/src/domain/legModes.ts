import type { Booking, ItineraryItem, LegMode } from '@trippocket/shared';

/** 일정에 고른 이동 수단 목록 — 예전 legMode 하나만 있는 일정도 (2026-12-07) */
export function legModesOf(item: Pick<ItineraryItem, 'legMode' | 'legModes'>): LegMode[] {
  return item.legModes ?? (item.legMode ? [item.legMode] : []);
}

/** 저장할 값: 목록 + 예전 앱용 첫 수단 (비우면 둘 다 지움) */
export function legModesPatch(
  modes: readonly LegMode[],
): Pick<ItineraryItem, 'legMode' | 'legModes'> {
  return modes.length
    ? { legModes: [...modes], legMode: modes[0] }
    : { legModes: undefined, legMode: undefined };
}

/**
 * 그날 빌려 둔 렌터카의 차종 (수령 날 ~ 반납 날, 없으면 null) — 이동 수단 "자동차"를 "렌터카 (EV9)"로 (사용자 요청 2026-12-16).
 * 차종 칸이 비었으면 예약 이름
 */
export function rentalCarOn(bookings: readonly Booking[], date: string | null): string | null {
  const b = rentalBookingOn(bookings, date);
  return b ? b.details?.carModel || b.title : null;
}

/** 그날 빌려 둔 렌터카 예약 (대여 날 ~ 반납 날) */
export function rentalBookingOn(bookings: readonly Booking[], date: string | null): Booking | null {
  if (!date) return null;
  return (
    bookings.find(
      (x) =>
        x.kind === 'car' &&
        !x.deletedAt &&
        x.start.date <= date &&
        date <= (x.end?.date ?? x.start.date),
    ) ?? null
  );
}
