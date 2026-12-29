import type { ItineraryItem } from '../schema/entities';

type Stop = Pick<ItineraryItem, 'kind' | 'transport' | 'bookingId' | 'place'>;

/**
 * 항공 예약이 넣은 "○○공항 도착" 일정인가 — 비행기로 가는 곳이라 "다음 일정"·나갈 시각·시작 알림에서 뺀다
 * (2026-12-29 사용자 요청). 출발 공항(체크인) 일정은 집에서 나가야 하므로 아니다.
 * 같은 예약의 비행 일정은 출발 공항에 있으니, 그곳과 다른 공항이면 도착이다
 * (공항 목록을 찾으면 첫 화면이 50KB 커진다). all = 여행의 모든 일정 (밤 비행은 전날에 있다)
 */
export function isFlightArrival(item: Stop, all: readonly Stop[]): boolean {
  if (item.kind !== 'transport' || item.transport || !item.bookingId || !item.place) return false;
  const leg = all.find((i) => i.bookingId === item.bookingId && i.transport?.mode === 'flight');
  return !!leg && leg.place?.name !== item.place.name;
}
