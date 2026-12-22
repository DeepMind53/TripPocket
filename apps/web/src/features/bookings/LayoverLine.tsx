import type { Booking } from '@trippocket/shared';
import { useTripBookings } from '../../data/hooks';
import { useLab } from '../../data/labsStore';
import { layoversOf } from '../../domain/layover';
import { LayoverText } from './LayoverText';

/**
 * 실험실 "환승 시간 점검" (layoverCheck, 2026-12-22): 갈아타는 항공편 카드에 앞 항공편과의 사이 시간.
 * 넉넉히 잡은 최소 환승 시간보다 짧거나, 같은 도시의 다른 공항으로 옮겨야 하면 경고 (domain/layover.ts)
 */
export function LayoverLine({ booking }: { booking: Booking }) {
  const on = useLab('layoverCheck');
  const all = useTripBookings(on ? booking.tripId : undefined);
  const l = on && all ? layoversOf(all).find((x) => x.nextId === booking.id) : undefined;
  return l ? <LayoverText layover={l} /> : null;
}
