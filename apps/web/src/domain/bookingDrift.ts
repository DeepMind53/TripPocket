import type { Booking, ItineraryItem, LocalDate } from '@trippocket/shared';

/**
 * 연결한 예약과 일정의 날짜·시각이 어긋났나 (실험실 "예약 시각 맞추기", docs/35 B5).
 * 연결해도 일정을 덮어쓰지 않으므로(2026-11-26) 예약을 고친 뒤 놓치기 쉽다. 숙소·렌터카는 기간이라 빼고,
 * [그대로 두기]로 본 예약 시각(bookingDriftOk)이면 다시 알리지 않는다
 */
export interface BookingDrift {
  date: LocalDate;
  time: string | undefined;
  dateDiffers: boolean;
  /** [그대로 두기]에 남기는 값 */
  sig: string;
}

export function bookingDrift(
  item: Pick<ItineraryItem, 'date' | 'startTime' | 'bookingDriftOk'>,
  booking: Pick<Booking, 'kind' | 'start' | 'deletedAt'> | undefined,
): BookingDrift | null {
  if (!booking || booking.deletedAt || !item.date) return null;
  if (booking.kind === 'lodging' || booking.kind === 'car') return null;
  const { date, time } = booking.start;
  const dateDiffers = date !== item.date;
  const timeDiffers = !!time && time !== item.startTime;
  if (!dateDiffers && !timeDiffers) return null;
  const sig = time ? `${date} ${time}` : date;
  if (item.bookingDriftOk === sig) return null;
  return { date, time, dateDiffers, sig };
}
