import type { ItineraryItem } from '@trippocket/shared';

/** 하루 동선의 한 지점 (이름은 네이버·카카오 지도에 보일 글자) */
export interface RouteStop {
  name: string;
  lat: number;
  lng: number;
}

/**
 * 하루 동선 지점 (실험실 "하루 동선 지도로", 2026-10-27): 좌표가 있는 장소를 일정 순서대로.
 * 메모·좌표 없는 일정과 항공 구간(공항 → 공항, 지도 길찾기가 안 됨 — 2026-10-27 사용자 요청)은 건너뛴다.
 * 기차·버스 예약이면 출발역 다음에 도착역 (2026-12-03). 바로 앞과 같은 좌표는 한 번만
 */
export function dayRouteStops<T extends Pick<ItineraryItem, 'kind' | 'place' | 'transport'>>(
  items: readonly T[],
  exitOf: (
    item: T,
  ) => { name?: string | undefined; coords: { lat: number; lng: number } } | undefined = () =>
    undefined,
): RouteStop[] {
  return items
    .flatMap((i): RouteStop[] => {
      if (i.kind === 'note' || i.transport?.mode === 'flight' || !i.place?.coords) return [];
      const here = { name: i.place.name ?? '', ...i.place.coords };
      const exit = exitOf(i);
      return exit ? [here, { name: exit.name ?? '', ...exit.coords }] : [here];
    })
    .filter(
      (p, idx, arr) => idx === 0 || arr[idx - 1]!.lat !== p.lat || arr[idx - 1]!.lng !== p.lng,
    );
}

/** 지점이 max개를 넘으면 앞쪽 (max - 1)곳 + 마지막 곳 */
export function capStops<S>(stops: readonly S[], max: number): S[] {
  return stops.length > max ? [...stops.slice(0, max - 1), stops[stops.length - 1]!] : [...stops];
}

/**
 * 하루 동선을 Google 지도 길찾기로 — 키 없는 공식 URL(딥링크), 외부 호출 없음.
 * 첫 곳 → 경유(최대 8곳) → 마지막 곳. 2곳보다 적으면 null.
 * 국내 여행은 네이버·카카오 (shared/lib/directions.ts `routeLink`, 2026-12-15 사용자 요청)
 */
export function dayRouteUrl(
  stops: readonly RouteStop[],
  mode: 'walking' | 'transit' | 'driving' = 'transit',
): string | null {
  if (stops.length < 2) return null;
  const route = capStops(stops, 10).map((s) => `${s.lat},${s.lng}`);
  const q = new URLSearchParams({
    api: '1',
    origin: route[0]!,
    destination: route[route.length - 1]!,
    travelmode: mode,
  });
  const way = route.slice(1, -1);
  if (way.length) q.set('waypoints', way.join('|'));
  return `https://www.google.com/maps/dir/?${q.toString()}`;
}
