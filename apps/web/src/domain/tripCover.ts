/**
 * 여행 카드 표지 (실험실 tripCover, 2026-12-14 사용자 요청 "노선 실루엣·여권 도장·컨셉 조합"):
 * - 노선 실루엣: 일정에 넣은 장소 좌표를 순서대로 이은 한 줄 그림 (기기 안 좌표만, 외부 요청 없음)
 * - 여권 도장: 지난 여행은 나라마다 정해진 모양의 도장 (글자 + 연·월)
 * - 컨셉: 미식·휴양 등 8개 중 하나 → 선 아이콘 + 어울리는 색. 저장값은 `cover.mark = concept:<id>`
 */
export const TRIP_CONCEPTS = [
  { id: 'food', color: '#FF6B4A' },
  { id: 'rest', color: '#12B5A5' },
  { id: 'city', color: '#2F6BFF' },
  { id: 'nature', color: '#3BA55C' },
  { id: 'shopping', color: '#E5488A' },
  { id: 'business', color: '#5A6B85' },
  { id: 'family', color: '#F5A524' },
  { id: 'activity', color: '#0EA5E9' },
] as const;
export type TripConceptId = (typeof TRIP_CONCEPTS)[number]['id'];

export const conceptMark = (id: TripConceptId): string => `concept:${id}`;

/** `concept:<id>` → id, 아니면 null (다른 표시·옛 값) */
export function parseConcept(mark: string | undefined): TripConceptId | null {
  if (!mark?.startsWith('concept:')) return null;
  const id = mark.slice(8);
  return TRIP_CONCEPTS.some((c) => c.id === id) ? (id as TripConceptId) : null;
}

export const conceptColor = (id: TripConceptId): string =>
  TRIP_CONCEPTS.find((c) => c.id === id)!.color;

export interface LatLng {
  lat: number;
  lng: number;
}
export interface RouteShape {
  /** SVG path (M x y L x y ...) */
  d: string;
  start: readonly [number, number];
  end: readonly [number, number];
}

/** 그림에 쓰는 최대 점 수 — 많으면 고르게 덜어 낸다 */
const MAX_POINTS = 40;
/** 이보다 좁은(약 100m) 범위는 선이 아니라 점이라 그리지 않는다 */
const MIN_SPAN_DEG = 0.001;

/**
 * 좌표들 → size×size 칸 안 선 그림. 가로세로 비율을 지키고 가운데 맞춘다 (위도 따라 경도 폭 보정).
 * 서로 다른 점이 2개 미만이거나 범위가 너무 좁으면 null
 */
export function routeShape(points: readonly LatLng[], size = 56, pad = 9): RouteShape | null {
  const dedup: LatLng[] = [];
  for (const p of points) {
    const last = dedup[dedup.length - 1];
    if (!last || Math.abs(last.lat - p.lat) > 1e-5 || Math.abs(last.lng - p.lng) > 1e-5)
      dedup.push(p);
  }
  if (dedup.length < 2) return null;
  const step = dedup.length > MAX_POINTS ? (dedup.length - 1) / (MAX_POINTS - 1) : 1;
  const pts =
    step === 1 ? dedup : Array.from({ length: MAX_POINTS }, (_, i) => dedup[Math.round(i * step)]!);
  const midLat = (Math.min(...pts.map((p) => p.lat)) + Math.max(...pts.map((p) => p.lat))) / 2;
  const k = Math.cos((midLat * Math.PI) / 180);
  const xy = pts.map((p) => [p.lng * k, -p.lat] as const);
  const xs = xy.map((p) => p[0]);
  const ys = xy.map((p) => p[1]);
  const minX = Math.min(...xs);
  const minY = Math.min(...ys);
  const w = Math.max(...xs) - minX;
  const h = Math.max(...ys) - minY;
  if (Math.max(w, h) < MIN_SPAN_DEG) return null;
  const inner = size - pad * 2;
  const scale = inner / Math.max(w, h);
  const offX = pad + (inner - w * scale) / 2;
  const offY = pad + (inner - h * scale) / 2;
  const r = (v: number) => Math.round(v * 10) / 10;
  const out = xy.map(
    ([x, y]) => [r(offX + (x - minX) * scale), r(offY + (y - minY) * scale)] as const,
  );
  return {
    d: out.map(([x, y], i) => `${i ? 'L' : 'M'}${x} ${y}`).join(' '),
    start: out[0]!,
    end: out[out.length - 1]!,
  };
}

export type StampShape = 'circle' | 'octagon' | 'rounded';
const SHAPES: readonly StampShape[] = ['circle', 'octagon', 'rounded'];

/** 나라 코드마다 늘 같은 도장 모양 (코드가 없으면 원) */
export function stampShape(countryCode: string | undefined): StampShape {
  if (!countryCode) return 'circle';
  let h = 0;
  for (const ch of countryCode.toUpperCase()) h = (h * 31 + ch.charCodeAt(0)) % 997;
  return SHAPES[h % SHAPES.length]!;
}

/** 도장 날짜: "2024-03-05" → "24.03" */
export const stampDate = (date: string): string => `${date.slice(2, 4)}.${date.slice(5, 7)}`;
