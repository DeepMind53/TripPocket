import type { ItineraryItem, LocalDate } from '@trippocket/shared';
import { useEffect, useState } from 'react';
import { seaKey, seaSpotCoords } from '../../domain/beachSpot';
import { getMarine } from '../../data/services/travelInfo';

/**
 * 그날 바다 일정 장소마다 최대 파고 (실험실 "해변 파도·자외선", docs/34 §4.3 G2).
 * 꺼져 있거나 날짜가 없으면 아무것도 부르지 않는다. 결과: 좌표 키 → 파고(m), 내륙이면 빠진다
 */
export function useSeaWaves(
  items: readonly ItineraryItem[],
  date: LocalDate | null,
  timezone: string,
  on: boolean,
): ReadonlyMap<string, number> {
  const [out, setOut] = useState<ReadonlyMap<string, number>>(new Map());
  const spots = on && date ? items.map(seaSpotCoords).filter((c) => c !== null) : [];
  const keys = [...new Set(spots.map(seaKey))].join('|');
  useEffect(() => {
    if (!keys || !date) return;
    let alive = true;
    const coords = keys.split('|').map((k) => {
      const [lat, lng] = k.split(',').map(Number);
      return { k, lat: lat ?? 0, lng: lng ?? 0 };
    });
    void Promise.all(coords.map((c) => getMarine(c.lat, c.lng, timezone))).then(
      (all) => {
        if (!alive) return;
        const next = new Map<string, number>();
        all.forEach((days, i) => {
          const w = days[date];
          if (w !== undefined) next.set(coords[i]!.k, w);
        });
        setOut(next);
      },
      () => undefined,
    );
    return () => {
      alive = false;
    };
  }, [keys, date, timezone]);
  return keys ? out : EMPTY;
}

const EMPTY: ReadonlyMap<string, number> = new Map();
