import type { Booking, Coords, LocalDate } from '@trippocket/shared';

/**
 * 체크아웃 날 짐 맡기기 (실험실 "짐 맡기기 안내", docs/35 B7): 체크아웃 뒤 그날 다음 이동(기차·버스·항공·픽업 출발,
 * 또는 다음 숙소 체크인)까지 3시간 이상 비면 안내. 체크아웃 시각을 모르면 11:00으로 본다
 */
export const LUGGAGE_GAP_H = 3;
const DEFAULT_CHECKOUT = '11:00';
const MOVE_KINDS: readonly Booking['kind'][] = ['flight', 'train', 'transfer'];

export interface LuggageGap {
  /** 체크아웃하는 숙소 */
  stay: { title: string; coords: Coords | undefined };
  /** 체크아웃 → 다음 이동까지 (시간, 내림) */
  hours: number;
  /** 다음 이동 출발지 (역·공항) — 좌표가 있으면 그 근처 보관함도 */
  depart: { name: string; coords: Coords | undefined } | null;
}

const minutes = (hm: string) => Number(hm.slice(0, 2)) * 60 + Number(hm.slice(3, 5));

export function luggageGap(bookings: readonly Booking[], date: LocalDate): LuggageGap | null {
  const live = bookings.filter((b) => !b.deletedAt);
  const out = live.find((b) => b.kind === 'lodging' && b.end?.date === date);
  if (!out) return null;
  const checkout = minutes(out.end?.time ?? DEFAULT_CHECKOUT);
  const next = live
    .filter(
      (b) =>
        b.id !== out.id &&
        b.start.date === date &&
        !!b.start.time &&
        (MOVE_KINDS.includes(b.kind) || b.kind === 'lodging') &&
        minutes(b.start.time) > checkout,
    )
    .sort((a, b) => minutes(a.start.time!) - minutes(b.start.time!))[0];
  if (!next) return null;
  const gap = minutes(next.start.time!) - checkout;
  if (gap < LUGGAGE_GAP_H * 60) return null;
  return {
    stay: { title: out.title, coords: out.start.coords },
    hours: Math.floor(gap / 60),
    depart:
      next.kind === 'lodging'
        ? null
        : { name: next.start.place ?? next.title, coords: next.start.coords },
  };
}

/** 보관함 검색어 — 그 나라 말로 (지도 앱 검색) */
export function luggageKeyword(countryCode: string | undefined): string {
  if (countryCode === 'KR') return '물품보관함';
  if (countryCode === 'JP') return 'コインロッカー';
  if (countryCode === 'TW' || countryCode === 'HK') return '寄物櫃';
  if (countryCode === 'CN') return '行李寄存';
  return 'luggage storage';
}
