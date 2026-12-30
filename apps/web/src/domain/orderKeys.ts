import { compareKeys, keysBetween } from '@trippocket/shared';

/**
 * 이 순서가 되도록 고쳐야 하는 줄만 새 정렬 키를 준다 (id → 새 키).
 * 전부 다시 매기면 자리가 그대로인 줄까지 "고침"으로 올라가, 그사이 일행이 고친 내용을 옛 내용으로 덮는다.
 * 이미 순서대로인 가장 긴 줄기는 두고 그 사이에 끼워 넣는다. order가 없으면(새 줄) 늘 새 키
 */
export function orderChanges(
  rows: readonly { id: string; order: string | null }[],
): Map<string, string> {
  // 가장 긴 오름차순 줄기 — 하루 일정·준비물 수십~수백 줄이라 단순한 방법으로 충분
  const best = rows.map(() => 0);
  const prev = rows.map(() => -1);
  let end = -1;
  rows.forEach((r, i) => {
    if (r.order === null) return;
    best[i] = 1;
    for (let j = 0; j < i; j++) {
      const o = rows[j]!.order;
      if (o !== null && compareKeys(o, r.order) < 0 && best[j]! + 1 > best[i]!) {
        best[i] = best[j]! + 1;
        prev[i] = j;
      }
    }
    if (end < 0 || best[i]! > best[end]!) end = i;
  });
  const keep = new Set<number>();
  for (let i = end; i >= 0; i = prev[i]!) keep.add(i);

  const out = new Map<string, string>();
  let gap: string[] = [];
  let left: string | null = null;
  const fill = (right: string | null) => {
    keysBetween(left, right, gap.length).forEach((k, i) => out.set(gap[i]!, k));
    gap = [];
  };
  rows.forEach((r, i) => {
    if (!keep.has(i)) return void gap.push(r.id);
    fill(r.order);
    left = r.order;
  });
  fill(null);
  return out;
}
