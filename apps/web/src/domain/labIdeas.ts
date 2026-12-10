import { walkMinutes, type LegMode } from '@trippocket/shared';
import { parseMapLink } from './labTools';

/**
 * 2026-12-11 실험실 아이디어 묶음 (사용자 요청 "전부 실험실에 넣어줘"): 순수 계산만 — 화면은 각 기능 폴더
 */

/** 이동 수단 추천 (legSuggest): 1.2km 이하 도보, 25km 이하 지하철, 그보다 멀면 기차 — 어림, 누르면 확정 */
export function suggestLegMode(km: number): LegMode {
  if (km <= 1.2) return 'walk';
  if (km <= 25) return 'subway';
  return 'train';
}

/**
 * 새 일정 시각 제안 (suggestStart): 앞 장소에서 이동할 시간(분) 어림.
 * 2km 이하는 걷는 시간, 그보다 멀면 10분 + 1km당 2.5분 (대중교통 어림), 5분 단위로 올림, 3시간까지
 */
export function travelPadMin(km: number): number {
  if (km < 0.05) return 0;
  const raw = km <= 2 ? walkMinutes(km) : 10 + km * 2.5;
  return Math.min(180, Math.ceil(raw / 5) * 5);
}

/** "HH:mm" + 분 — 자정을 넘으면 '' */
export function addMinutes(hm: string, min: number): string {
  const total = Number(hm.slice(0, 2)) * 60 + Number(hm.slice(3, 5)) + min;
  if (!Number.isFinite(total) || total >= 24 * 60) return '';
  return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
}

/** 첫 여행 시작 안내 (firstTripGuide): 항공·숙소 예약과 첫 일정이 있는지 */
export function firstTripSteps(
  bookings: readonly { kind: string; deletedAt?: string | null | undefined }[],
  items: readonly {
    bookingId?: string | undefined;
    kind: string;
    deletedAt?: string | null | undefined;
  }[],
): { flight: boolean; lodging: boolean; plan: boolean } {
  const live = bookings.filter((b) => !b.deletedAt);
  return {
    flight: live.some((b) => b.kind === 'flight'),
    lodging: live.some((b) => b.kind === 'lodging'),
    plan: items.some((i) => !i.deletedAt && !i.bookingId && i.kind !== 'note'),
  };
}

/**
 * 다른 앱에서 공유한 글 (shareToSaved): 지도 링크면 좌표, 이름은 제목 → 링크가 아닌 첫 줄 → 링크 속 이름 순.
 * 인터넷 요청 없음 (짧은 링크는 이름만)
 */
export function parseShared(input: {
  title?: string | null;
  text?: string | null;
  url?: string | null;
}): { name: string; coords?: { lat: number; lng: number }; link?: string } {
  const text = input.text ?? '';
  const link = input.url?.trim() || text.match(/https?:\/\/\S+/)?.[0] || undefined;
  const fromLink = link ? parseMapLink(link) : null;
  const firstLine = text
    .split('\n')
    .map((l) => l.replace(/https?:\/\/\S+/g, '').trim())
    .find(Boolean);
  const name = (input.title?.trim() || firstLine || fromLink?.name || '').slice(0, 100);
  return {
    name,
    ...(fromLink ? { coords: { lat: fromLink.lat, lng: fromLink.lng } } : {}),
    ...(link ? { link } : {}),
  };
}

/**
 * 일정 추가 때 최근 장소 (recentPlaces): 다른 여행에서 쓴 장소 중 이 여행 나라 것, 최근 고친 순, 이름이 겹치면 하나만.
 * 이 여행에 이미 있는 이름은 뺀다
 */
export function recentPlaces<
  T extends {
    tripId: string;
    title: string;
    updatedAt: string;
    deletedAt?: string | null | undefined;
    bookingId?: string | undefined;
    place?: { name?: string | undefined; coords?: unknown } | undefined;
  },
>(items: readonly T[], tripId: string, tripCountryTrips: ReadonlySet<string>, limit = 8): T[] {
  const here = new Set(
    items.filter((i) => i.tripId === tripId && !i.deletedAt).map((i) => i.title.trim()),
  );
  const seen = new Set<string>();
  const out: T[] = [];
  for (const i of [...items].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))) {
    if (i.tripId === tripId || i.deletedAt || i.bookingId || !i.place?.coords) continue;
    if (!tripCountryTrips.has(i.tripId)) continue;
    const name = i.title.trim();
    if (!name || here.has(name) || seen.has(name)) continue;
    seen.add(name);
    out.push(i);
    if (out.length >= limit) break;
  }
  return out;
}

/** 도움말 검색 (helpSearch): 띄어쓰기·대소문자 무시, 낱말이 모두 들어 있으면 */
export function matchesQuery(text: string, query: string): boolean {
  const norm = (s: string) => s.toLowerCase().replace(/\s+/g, '');
  const words = query.trim().split(/\s+/).filter(Boolean).map(norm);
  if (words.length === 0) return true;
  const hay = norm(text);
  return words.every((w) => hay.includes(w));
}
