import { placeKeyOf, type ItineraryItem } from '@trippocket/shared';
import { useEffect, useState } from 'react';
import { reviewsApi, type ItemReviews } from '../../data/api/reviews';
import { useAuth } from '../../data/authStore';

/** 받은 후기를 잠깐 기억 (앱을 켜 둔 동안 메모리에만, 기기에 저장하지 않음) — 다시 열거나 이전·다음으로 넘길 때 바로 */
const MEMO_MS = 60_000;
const memo = new Map<string, { at: number; value: ItemReviews | null; wait?: Promise<void> }>();

const keyOf = (tripId: string, itemId: string, placeKey: string | null, version: number) =>
  `${tripId}|${itemId}|${placeKey}|${version}`;

function fresh(key: string) {
  const m = memo.get(key);
  return m && !m.wait && Date.now() - m.at < MEMO_MS ? m : undefined;
}

function load(tripId: string, itemId: string, placeKey: string | null, key: string): Promise<void> {
  const cur = memo.get(key);
  if (cur?.wait) return cur.wait;
  if (fresh(key)) return Promise.resolve();
  const wait = reviewsApi
    .forItem(tripId, itemId, placeKey)
    .then((r) => void memo.set(key, { at: Date.now(), value: r.ok ? r.data : null }))
    .catch(() => void memo.set(key, { at: Date.now(), value: null }));
  memo.set(key, { at: Date.now(), value: null, wait });
  return wait;
}

/** 이전·다음 일정 후기 미리 받기 (2026-12-23 — 넘길 때 칸이 늦게 생겨 크기가 바뀌지 않게) */
export function prefetchItemReviews(tripId: string, item: ItineraryItem): void {
  if (useAuth.getState().status !== 'user' || navigator.onLine === false) return;
  const placeKey = placeKeyOf(item.place);
  void load(tripId, item.id, placeKey, keyOf(tripId, item.id, placeKey, 0));
}

/**
 * 일정 상세를 열 때 그 장소·일정의 후기 (로그인·온라인일 때만, 저장하지 않음). version을 바꾸면 다시 받음.
 * settled: 받기를 마쳤거나 받을 일이 없음 — 상세 시트는 이게 참일 때 연다 (2026-12-23 사용자 요청)
 */
export function useItemReviews(
  tripId: string,
  item: ItineraryItem | undefined,
  enabled: boolean,
  version: number,
): { data: ItemReviews | null; settled: boolean } {
  const loggedIn = useAuth((s) => s.status === 'user');
  const placeKey = placeKeyOf(item?.place);
  const key = item ? keyOf(tripId, item.id, placeKey, version) : '';
  const [done, setDone] = useState<string | null>(null);
  const active = enabled && !!item && loggedIn && navigator.onLine !== false;

  useEffect(() => {
    if (!active || !item) return;
    let alive = true;
    void load(tripId, item.id, placeKey, key).then(() => alive && setDone(key));
    return () => {
      alive = false;
    };
  }, [key, active]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!active) return { data: null, settled: true };
  const m = fresh(key);
  return { data: m?.value ?? null, settled: !!m || done === key };
}
