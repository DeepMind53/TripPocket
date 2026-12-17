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
 * 공항 픽업·드랍(호출 차) 다음 구간은 고른 수단이 없으면 택시 (2026-12-17 사용자 요청).
 * 저장하지 않고 보여 줄 때만 — 사용자가 고르면 그 값. 메모는 건너뛰고 앞 일정을 본다
 */
export function withTransferTaxi<T extends Pick<ItineraryItem, 'kind' | 'legMode' | 'legModes'>>(
  items: readonly T[],
  isTransfer: (item: T) => boolean,
): T[] {
  let prev: T | undefined;
  return items.map((it) => {
    const out =
      prev && isTransfer(prev) && it.kind !== 'note' && legModesOf(it).length === 0
        ? { ...it, ...legModesPatch(['taxi']) }
        : it;
    if (it.kind !== 'note') prev = it;
    return out;
  });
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
