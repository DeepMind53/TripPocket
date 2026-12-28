import { placeKeyOfResult, type PlaceReviewCounts, type PlaceSummary } from '@trippocket/shared';
import { useEffect, useState } from 'react';
import { reviewsApi } from '../../data/api/reviews';

const NONE: PlaceReviewCounts = {};

/** 검색 결과에 있는 곳들의 트립포켓 후기 수·평균 (2026-12-28). 못 받으면 표시만 없다 */
export function usePlaceReviews(places: readonly PlaceSummary[] | null): PlaceReviewCounts {
  const keys = [
    ...new Set((places ?? []).map(placeKeyOfResult).filter((k): k is string => !!k)),
  ].slice(0, 20);
  const id = JSON.stringify(keys);
  const [got, setGot] = useState<{ id: string; counts: PlaceReviewCounts } | null>(null);
  useEffect(() => {
    const list = JSON.parse(id) as string[];
    if (!list.length) return;
    let alive = true;
    void reviewsApi
      .counts(list)
      .then((r) => alive && r.ok && setGot({ id, counts: r.data.places ?? NONE }))
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [id]);
  return got?.id === id ? got.counts : NONE;
}
