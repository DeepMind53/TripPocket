import type { ItineraryItem } from '@trippocket/shared';
import { isDomesticTrip } from '../domain/tripPlace';
import { findPlace } from './api/places';
import { nowIso } from './clock';
import { bookingRepo } from './repositories/bookingRepo';
import { itemRepo } from './repositories/itemRepo';
import { tripRepo } from './repositories/tripRepo';

/** 이번 실행에서 이미 찾아본 일정 — 못 찾아도 다시 부르지 않는다 (장소 검색 사용량) */
const tried = new Set<string>();

/**
 * 주소·이름만 있고 좌표가 없는 일정의 좌표를 한 번 찾아 채운다 (2026-12-10 사용자 신고 — 이름을 쳐서 만든
 * 숙소 예약은 주소만 있어, 이동 수단을 골라도 "위치가 없어 못 재요"였다).
 * 주소가 있으면 주소 먼저 (직접 친 주소가 이름 검색보다 정확), 없으면 이름으로.
 * 숙소·음식점 예약에서 온 일정이면 예약에도 남긴다 — 예약을 고치면 일정 장소를 예약 기준으로 다시 쓰기 때문.
 * Google 좌표는 예약에 남기지 않는다 (예약 좌표는 'user'로 바뀌어 Google 길찾기 약관을 지킬 수 없다)
 */
export async function fillPlaceCoords(item: ItineraryItem): Promise<void> {
  const place = item.place;
  if (tried.has(item.id) || !place || place.coords || item.kind === 'transport') return;
  const first = place.address?.trim() || place.name?.trim();
  if (!first || !navigator.onLine) return;
  tried.add(item.id);
  const trip = await tripRepo.get(item.tripId);
  const scope = trip && !isDomesticTrip(trip) ? 'overseas' : 'domestic';
  const near = trip?.destinations.find((d) => d.coords)?.coords;
  const second = place.address?.trim() ? place.name : undefined;
  const p = await findPlace(first, second, scope, near).catch(() => null);
  if (!p?.coords) return;
  const coords = p.coords;
  // 그새 다른 장소로 바꿨으면 덮지 않는다
  const cur = await itemRepo.get(item.id);
  if (!cur?.place || cur.place.coords || cur.deletedAt) return;
  await itemRepo.update(cur.id, {
    place: {
      ...cur.place,
      coords,
      coordsSource: p.source,
      ...(p.source === 'google' ? { googlePlaceId: p.id, coordsFetchedAt: nowIso() } : {}),
    },
  });
  if (!cur.bookingId || p.source === 'google') return;
  const b = await bookingRepo.get(cur.bookingId);
  if (!b || b.start.coords || (b.kind !== 'lodging' && b.kind !== 'restaurant')) return;
  await bookingRepo.update(b.id, { start: { ...b.start, coords } });
}

/** 테스트용 */
export function resetPlaceCoordsFill(): void {
  tried.clear();
}
