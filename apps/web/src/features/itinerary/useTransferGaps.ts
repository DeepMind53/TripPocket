import type { Booking, ItineraryItem, LocalDate, Trip } from '@trippocket/shared';
import { useEffect, useMemo } from 'react';
import {
  loadTransferGapDismissed,
  transferGapKey,
  useTransferGapDismissed,
} from '../../data/transferGapStore';
import { transferGaps, type TransferGap } from '../../domain/transferGap';

const NONE: ReadonlyMap<LocalDate, TransferGap> = new Map();

/** 실험실 "이동 예약 확인": 옮기는 날 → 알릴 것 ([괜찮아요]로 넘긴 날은 빼고). 꺼져 있으면 빈 값 */
export function useTransferGaps(
  trip: Trip | null | undefined,
  bookings: readonly Booking[] | undefined,
  items: readonly ItineraryItem[] | undefined,
  on: boolean,
): ReadonlyMap<LocalDate, TransferGap> {
  const dismissed = useTransferGapDismissed((s) => s.keys);
  useEffect(() => {
    if (on) void loadTransferGapDismissed();
  }, [on]);
  return useMemo(() => {
    if (!on || !trip || !bookings || !items || trip.undated) return NONE;
    const skip = new Set(dismissed);
    const gaps = transferGaps(trip, bookings, items).filter(
      (g) => !skip.has(transferGapKey(trip.id, g.date)),
    );
    return gaps.length ? new Map(gaps.map((g) => [g.date, g])) : NONE;
  }, [on, trip, bookings, items, dismissed]);
}
