import type { Trip } from '@trippocket/shared';
import { useEffect, useMemo, useState } from 'react';
import { useTripDayNotes } from '../../data/hooks';
import { photoRepo } from '../../data/repositories/photoRepo';

/**
 * 경로 다시 보기의 추억 카드·그때 날씨 재료 (2026-12-23): 일정별 사진(기기 안에서만), 날짜별 한 줄 기록,
 * 도시 좌표의 그날 시간대 날씨 코드(지난 기록 — 좌표·날짜만 보낸다)
 */
export function useReplayData(trip: Trip, dates: readonly string[]) {
  const notes = useTripDayNotes(trip.id);
  const [photos, setPhotos] = useState<Map<string, string[]>>(() => new Map());
  const [codes, setCodes] = useState<Record<string, number[]>>({});

  useEffect(() => {
    let alive = true;
    const urls: string[] = [];
    void photoRepo.listPhotosByTrip(trip.id).then((rows) => {
      if (!alive) return;
      const by = new Map<string, string[]>();
      for (const r of rows) {
        const url = URL.createObjectURL(r.thumb ?? r.blob);
        urls.push(url);
        by.set(r.itemId, [...(by.get(r.itemId) ?? []), url]);
      }
      setPhotos(by);
    });
    return () => {
      alive = false;
      urls.forEach((u) => URL.revokeObjectURL(u));
    };
  }, [trip.id]);

  const coords = trip.destinations.find((d) => d.coords)?.coords;
  const key = dates.join(',');
  useEffect(() => {
    if (!coords || !key) return;
    let alive = true;
    void import('../../data/services/labExtras')
      .then((s) => s.getPastHourCodes(coords.lat, coords.lng, trip.timezone, key.split(',')))
      .then((c) => {
        if (alive) setCodes(c);
      });
    return () => {
      alive = false;
    };
  }, [coords?.lat, coords?.lng, trip.timezone, key]); // eslint-disable-line react-hooks/exhaustive-deps -- 좌표 값으로 본다

  const noteByDate = useMemo(() => {
    const m = new Map<string, string>();
    for (const n of notes ?? []) if (!m.has(n.date)) m.set(n.date, n.text);
    return m;
  }, [notes]);

  return { photos, noteByDate, codes };
}
