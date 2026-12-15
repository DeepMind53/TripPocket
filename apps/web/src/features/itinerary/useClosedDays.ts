import { weekday, type ItineraryItem, type LocalDate } from '@trippocket/shared';
import { useEffect, useState, type RefObject } from 'react';
import { create } from 'zustand';
import { closedDayHours } from '../../data/closedDayHours';
import { osmClosedOn, type ClosedReason } from '../../domain/osmHours';

/** 쉬는 날일 수 있는 일정 — 상세 시트도 같은 결과를 읽는다 (키: 일정 id|날짜) */
export const useClosedDayStore = create<Record<string, ClosedReason>>(() => ({}));
export const closedKey = (id: string, date: LocalDate) => `${id}|${date}`;

const KINDS = new Set<ItineraryItem['kind']>(['place', 'food', 'cafe', 'shopping', 'activity']);

/** OSM에 물어볼 수 있는 장소: 좌표가 있고 Google에서 온 장소가 아닌 것 (ADR-0007) */
const askable = (i: ItineraryItem) =>
  KINDS.has(i.kind) &&
  !!i.place?.coords &&
  !i.place.googlePlaceId &&
  i.place.coordsSource !== 'google' &&
  !i.deletedAt;

const EMPTY: ReadonlyMap<string, ClosedReason> = new Map();

/**
 * 실험실 "쉬는 날 확인" (2026-12-15): 그날 일정 중 쉬는 날일 수 있는 곳.
 * 켰고, 오늘 이후 날이고, 그날 칸이 화면에 보였을 때만 묻는다 (기기에 30일 저장 — data/closedDayHours)
 */
export function useClosedDays(
  items: readonly ItineraryItem[],
  date: LocalDate | null,
  holiday: boolean,
  on: boolean,
  ref: RefObject<HTMLElement | null>,
): ReadonlyMap<string, ClosedReason> {
  const [seen, setSeen] = useState(false);
  const [out, setOut] = useState<ReadonlyMap<string, ClosedReason>>(EMPTY);
  const targets = on && date ? items.filter(askable) : [];
  const want = targets.length
    ? JSON.stringify(
        targets.map((i) => ({
          id: i.id,
          coords: i.place!.coords!,
          name: i.place?.name ?? i.title,
        })),
      )
    : '';

  useEffect(() => {
    if (seen || !want) return;
    const el = ref.current;
    if (!el || typeof IntersectionObserver === 'undefined') {
      setSeen(true);
      return;
    }
    const io = new IntersectionObserver((entries) => {
      if (entries.some((e) => e.isIntersecting)) setSeen(true);
    });
    io.observe(el);
    return () => io.disconnect();
  }, [seen, want, ref]);

  useEffect(() => {
    if (!seen || !want || !date) return;
    let alive = true;
    const wd = weekday(date);
    const rows = JSON.parse(want) as {
      id: string;
      coords: { lat: number; lng: number };
      name: string;
    }[];
    // 한 번에 하나씩 (공용 서버 예의)
    void (async () => {
      const next = new Map<string, ClosedReason>();
      for (const r of rows) {
        const res = await closedDayHours(r.coords, r.name);
        if (!alive) return;
        const reason = res?.found ? osmClosedOn(res.hours, wd, holiday) : null;
        if (reason) next.set(r.id, reason);
      }
      setOut(next);
      useClosedDayStore.setState((s) => {
        const all = { ...s };
        for (const r of rows) {
          const v = next.get(r.id);
          if (v) all[closedKey(r.id, date)] = v;
          else delete all[closedKey(r.id, date)];
        }
        return all;
      }, true);
    })();
    return () => {
      alive = false;
    };
  }, [seen, want, date, holiday]);

  return want ? out : EMPTY;
}
