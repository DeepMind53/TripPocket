import { todayIn, type ChecklistItem, type Trip } from '@trippocket/shared';
import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useMemo } from 'react';
import { useAuth } from '../../data/authStore';
import { useChecklist, useTripBookings } from '../../data/hooks';
import { usePassportExpiry } from '../../data/passportExpiry';
import { checklistRepo, CUSTOM_ESSENTIAL } from '../../data/repositories/checklistRepo';
import { useTravelProfile } from '../../data/travelProfile';
import { buildEssentials, type EssentialsSummary } from '../../domain/essentials';

export interface EssentialsWithCustom extends EssentialsSummary {
  /** 내가 직접 추가했거나 일행에게서 받은 항목 (2026-12-03) — done·total에 포함 */
  custom: ChecklistItem[];
}

/**
 * 여행의 나라별 필수 항목 + 내 체크 상태 (사람마다 따로, 2026-10-27) + 직접 추가한 항목.
 * 일행이 공유한 항목이 보이면 내 목록에 한 부 받는다 (2026-12-03)
 */
export function useEssentials(trip: Trip | undefined): EssentialsWithCustom | null {
  const items = useChecklist(trip?.id, 'essentials');
  const bookings = useTripBookings(trip?.id ?? '');
  const passportExpiry = usePassportExpiry((s) => s.value);
  const permits = useTravelProfile((p) => p.permits);
  const me = useAuth((s) => s.me?.id);
  const tripId = trip?.id;
  const offered = useLiveQuery(
    async () => (tripId ? (await checklistRepo.offeredEssentialIds(tripId)).join(',') : ''),
    [tripId, me],
  );
  useEffect(() => {
    if (tripId && offered) void checklistRepo.adoptSharedEssentials(tripId);
  }, [tripId, offered]);
  return useMemo(() => {
    if (!trip || !items || !bookings) return null;
    const custom = items.filter((i) => i.category === CUSTOM_ESSENTIAL);
    const checked = new Set(
      items.filter((i) => i.checked && i.category !== CUSTOM_ESSENTIAL).map((i) => i.text),
    );
    const s = buildEssentials({
      trip,
      bookings,
      checked,
      passportExpiry,
      permits,
      today: todayIn(trip.timezone),
    });
    return {
      ...s,
      custom,
      done: s.done + custom.filter((i) => i.checked).length,
      total: s.total + custom.length,
    };
  }, [trip, items, bookings, passportExpiry, permits]);
}
