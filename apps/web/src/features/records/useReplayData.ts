import type { Trip } from '@trippocket/shared';
import { useEffect, useMemo, useState } from 'react';
import { tripPhotoUrl } from '../../data/api/tripPhotos';
import type { PhotoRow } from '../../data/db';
import { useTripDayNotes } from '../../data/hooks';
import { photoRepo } from '../../data/repositories/photoRepo';
import { entryOf, mergeEntries, type PhotoEntry } from '../photos/photoEntry';
import { useRemotePhotos } from '../photos/useRemotePhotos';

const NO_TRIPS: readonly string[] = [];

/**
 * 경로 다시 보기의 추억 카드·그때 날씨 재료 (2026-12-23): 일정별 사진 — 내 기기 사진 + 멤버가 공유한 사진,
 * 날짜별 한 줄 기록, 도시 좌표의 그날 시간대 날씨 코드(지난 기록 — 좌표·날짜만 보낸다).
 * sample이면 기기·서버 사진을 읽지 않는다 (실험실 샘플)
 */
export function useReplayData(trip: Trip, dates: readonly string[], sample = false) {
  const notes = useTripDayNotes(trip.id);
  const [rows, setRows] = useState<PhotoRow[]>([]);
  const [codes, setCodes] = useState<Record<string, number[]>>({});
  const tripIds = useMemo(() => (sample ? NO_TRIPS : [trip.id]), [sample, trip.id]);
  const remote = useRemotePhotos(tripIds).get(trip.id)?.photos;

  useEffect(() => {
    if (sample) return;
    let alive = true;
    void photoRepo.listPhotosByTrip(trip.id).then((r) => alive && setRows(r));
    return () => {
      alive = false;
    };
  }, [trip.id, sample]);

  // 일정별 사진 (사진 창에 넘긴다) + 카드에 보일 작은 그림 주소
  const { entries, photos, revoke } = useMemo(() => {
    const entries = new Map<string, PhotoEntry[]>();
    const photos = new Map<string, string[]>();
    const made: string[] = [];
    for (const e of mergeEntries(rows, remote ?? [])) {
      const item = entryOf.itemId(e);
      let url: string;
      if (e.kind === 'local') {
        url = URL.createObjectURL(e.row.thumb ?? e.row.blob);
        made.push(url);
      } else url = tripPhotoUrl(e.r.id);
      entries.set(item, [...(entries.get(item) ?? []), e]);
      photos.set(item, [...(photos.get(item) ?? []), url]);
    }
    return { entries, photos, revoke: made };
  }, [rows, remote]);
  useEffect(() => () => revoke.forEach((u) => URL.revokeObjectURL(u)), [revoke]);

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

  return { photos, entries, noteByDate, codes };
}
