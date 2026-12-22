import type { ItineraryItem, LocalDate } from '@trippocket/shared';

/**
 * 실험실 "다른 날과 바꾸기" (swapDays, 2026-12-22): 두 날의 일정을 통째로 맞바꾼다.
 * 예약에서 온 일정(bookingId)은 그 날짜에 묶여 있어 제자리에 둔다. 같은 날 안의 순서는 그대로
 */
export interface DayMove {
  id: string;
  to: LocalDate;
}

export function swapMoves(
  items: readonly ItineraryItem[],
  a: LocalDate,
  b: LocalDate,
): { moves: DayMove[]; kept: number } {
  const moves: DayMove[] = [];
  let kept = 0;
  for (const i of items) {
    if (i.deletedAt || (i.date !== a && i.date !== b)) continue;
    if (i.bookingId) {
      kept++;
      continue;
    }
    moves.push({ id: i.id, to: i.date === a ? b : a });
  }
  return { moves, kept };
}
