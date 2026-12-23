/**
 * 기록 탭 사진 모아보기 "여행별" 묶기 (2026-12-23 사용자 요청): 여행 → 일차 → 일정 이름.
 * 날짜 없는 일정(가고 싶은 곳)은 그 뒤, 지운 일정의 사진은 "일정 없음"으로 맨 뒤.
 * 내 사진·멤버 공유 사진을 함께 묶는다 (화면은 id로 어느 쪽인지 안다)
 */
export interface GroupPhoto {
  id: string;
  tripId: string;
  itemId: string;
  createdAt: string;
}
export interface GroupTrip {
  id: string;
  title: string;
  startDate: string;
}
export interface GroupItem {
  id: string;
  title: string;
  date?: string | null | undefined;
  startTime?: string | null | undefined;
}

export type DayKey =
  { kind: 'day'; date: string; n: number } | { kind: 'wish' } | { kind: 'orphan' };

export interface PhotoGroupItem<P> {
  item: GroupItem | null;
  photos: P[];
}
export interface PhotoGroupDay<P> {
  key: DayKey;
  items: PhotoGroupItem<P>[];
}
export interface PhotoGroupTrip<P> {
  trip: GroupTrip;
  count: number;
  days: PhotoGroupDay<P>[];
}

const byTime = (a: GroupItem, b: GroupItem) =>
  (a.startTime ?? '99:99').localeCompare(b.startTime ?? '99:99') || a.title.localeCompare(b.title);

/** days: 여행 id → 여행 날짜 목록 (일차 번호용) */
export function groupPhotos<P extends GroupPhoto>(
  photos: readonly P[],
  trips: readonly GroupTrip[],
  items: ReadonlyMap<string, GroupItem>,
  days: ReadonlyMap<string, readonly string[]>,
): PhotoGroupTrip<P>[] {
  const out: PhotoGroupTrip<P>[] = [];
  for (const trip of [...trips].sort((a, b) => b.startDate.localeCompare(a.startDate))) {
    const mine = photos.filter((p) => p.tripId === trip.id);
    if (!mine.length) continue;
    const tripDays = days.get(trip.id) ?? [];
    const byDay = new Map<string, Map<string, P[]>>();
    for (const p of [...mine].sort((a, b) => a.createdAt.localeCompare(b.createdAt))) {
      const item = items.get(p.itemId);
      const dk = !item ? 'orphan' : item.date ? `d:${item.date}` : 'wish';
      const ik = item ? item.id : '';
      const d = byDay.get(dk) ?? new Map<string, P[]>();
      byDay.set(dk, d);
      d.set(ik, [...(d.get(ik) ?? []), p]);
    }
    const order = (k: string) => (k === 'orphan' ? '~2' : k === 'wish' ? '~1' : k);
    const dayList = [...byDay.keys()].sort((a, b) =>
      order(a) < order(b) ? -1 : order(a) > order(b) ? 1 : 0,
    );
    out.push({
      trip,
      count: mine.length,
      days: dayList.map((k) => {
        const key: DayKey =
          k === 'orphan'
            ? { kind: 'orphan' }
            : k === 'wish'
              ? { kind: 'wish' }
              : { kind: 'day', date: k.slice(2), n: tripDays.indexOf(k.slice(2)) + 1 };
        const its = [...byDay.get(k)!.entries()]
          .map(([id, ps]) => ({ item: items.get(id) ?? null, photos: ps }))
          .sort((a, b) => (a.item && b.item ? byTime(a.item, b.item) : 0));
        return { key, items: its };
      }),
    });
  }
  return out;
}
