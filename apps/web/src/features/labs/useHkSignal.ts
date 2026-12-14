import type { Trip } from '@trippocket/shared';
import { useLab } from '../../data/labsStore';
import { hkSignal, type HkSignal } from '../../domain/labWorld';
import { useTripAlerts } from '../weather/useTripAlerts';

/**
 * 실험실 "홍콩 태풍·폭우 신호" (2026-12-14): 홍콩 여행 중·출발 7일 전부터 천문대 신호 중 큰 것 하나.
 * 이미 있는 여행지 특보(기기에 1시간 보관)를 그대로 쓴다 — 새로 보내는 정보 없음
 */
export function useHkSignal(trip: Trip, active: boolean): HkSignal | null {
  const on = useLab('hkSignal');
  const hk = trip.destinations.some((d) => d.countryCode === 'HK');
  const alerts = useTripAlerts(trip, on && hk && active);
  return on && hk && active ? hkSignal(alerts.map((a) => a.id)) : null;
}
