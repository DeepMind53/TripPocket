import type { Booking, Trip } from '@trippocket/shared';
import { useTripItems } from '../../data/hooks';
import { useLab } from '../../data/labsStore';
import { TransferGapLine } from '../itinerary/TransferGapLine';
import { useTransferGaps } from '../itinerary/useTransferGaps';

/** 예약 탭 위 — 실험실 "이동 예약 확인" (숙소 없는 밤 안내 옆). 켰을 때만 일정을 읽는다 */
export function TransferGapNotices({
  trip,
  bookings,
}: {
  trip: Trip;
  bookings: readonly Booking[];
}) {
  const on = useLab('transferGap');
  const items = useTripItems(on ? trip.id : undefined);
  const gaps = useTransferGaps(trip, bookings, items, on);
  if (!gaps.size) return null;
  return (
    <div className="flex flex-col gap-2">
      {[...gaps.values()].map((g) => (
        <TransferGapLine key={g.date} tripId={trip.id} gap={g} withDate />
      ))}
    </div>
  );
}
