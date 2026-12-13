import type { Destination } from '@trippocket/shared';

/**
 * 여행 표시 (실험실 tripMark, 2026-12-03 사용자 요청 "이모지 말고 다른 이쁜 것"):
 * 저장값 `cover.mark` = `icon:<이름>` (선 아이콘) 또는 `stamp:<글자>` (글자 도장). 없으면 이모지
 */
export type TripMark =
  | { kind: 'icon'; name: TripIconName }
  | { kind: 'stamp'; text: string }
  | { kind: 'art'; id: string };

/** 직접 그린 그림 (실험실 tripArt, 2026-12-13): `art:<id>` — 그림은 shared/art (처음 쓸 때 불러옴) */
export const artMark = (id: string): string => `art:${id}`;

/** 고를 수 있는 선 아이콘 — 그림은 shared/ui/TripMarkIcon (처음 쓸 때 불러옴) */
export const TRIP_ICON_NAMES = [
  'plane',
  'luggage',
  'mountain',
  'palm',
  'waves',
  'tent',
  'camera',
  'ship',
  'train',
  'car',
  'landmark',
  'utensils',
  'coffee',
  'snowflake',
  'sun',
  'heart',
] as const;
export type TripIconName = (typeof TRIP_ICON_NAMES)[number];

/** 도장 글자 최대 길이 (공항 코드 3자·도시 이름 3자) */
export const STAMP_MAX = 3;

export function parseTripMark(mark: string | undefined): TripMark | null {
  if (!mark) return null;
  if (mark.startsWith('icon:')) {
    const name = mark.slice(5);
    return (TRIP_ICON_NAMES as readonly string[]).includes(name)
      ? { kind: 'icon', name: name as TripIconName }
      : null;
  }
  if (mark.startsWith('art:')) {
    const id = mark.slice(4);
    return /^[a-z0-9-]{1,12}$/.test(id) ? { kind: 'art', id } : null;
  }
  if (mark.startsWith('stamp:')) {
    const text = cleanStamp(mark.slice(6));
    return text ? { kind: 'stamp', text } : null;
  }
  return null;
}

/** 앞뒤 공백·줄바꿈을 빼고 글자(이모지 포함) 기준 3자까지, 영문은 대문자 */
export function cleanStamp(raw: string): string {
  const chars = [...raw.replace(/\s+/g, '')].slice(0, STAMP_MAX);
  return chars.join('').toUpperCase();
}

export const iconMark = (name: TripIconName): string => `icon:${name}`;
export const stampMark = (text: string): string => `stamp:${cleanStamp(text)}`;

/** 도장 글자 후보: 여행지 이름(3자 이내) → 나라 코드. 겹치면 하나만, 최대 4개 */
export function stampSuggestions(destinations: readonly Destination[]): string[] {
  const out: string[] = [];
  for (const d of destinations) {
    const name = d.name.replace(/\s+/g, '');
    if ([...name].length <= STAMP_MAX) out.push(cleanStamp(name));
  }
  for (const d of destinations) if (d.countryCode) out.push(d.countryCode);
  return [...new Set(out)].slice(0, 4);
}
