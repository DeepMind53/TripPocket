import type { ReviewInput } from '@trippocket/shared';
import { reviewsApi } from './api/reviews';
import { useAuth } from './authStore';
import { t } from '../i18n';
import { toast } from '../shared/ui/toastStore';

/**
 * 오프라인에서 쓴 후기 (docs/17 §6): 이 기기에 두었다가 동기화가 끝나면 올린다
 * (일정이 서버에 있어야 후기를 받으므로 동기화 뒤). 같은 일정은 마지막 것만
 */
const KEY = 'tp-review-queue';

export function queuedReviews(): ReviewInput[] {
  try {
    const v: unknown = JSON.parse(localStorage.getItem(KEY) ?? '[]');
    return Array.isArray(v) ? (v as ReviewInput[]) : [];
  } catch {
    return [];
  }
}

/** 저장했으면 true */
function write(list: ReviewInput[]): boolean {
  try {
    if (list.length) localStorage.setItem(KEY, JSON.stringify(list));
    else localStorage.removeItem(KEY);
    return true;
  } catch {
    return false;
  }
}

/** 나중에 올리려고 적어 둔다. 저장공간이 차서 못 적었으면 false — 화면이 글을 닫지 않게 */
export function queueReview(input: ReviewInput): boolean {
  return write([...queuedReviews().filter((r) => r.itemId !== input.itemId), input]);
}

export const queuedFor = (itemId: string) => queuedReviews().find((r) => r.itemId === itemId);

/** 서버가 이 후기를 받을 수 없다고 한 응답 (형식·권한·없는 일정·검사 실패) */
const DROP: readonly number[] = [400, 403, 404, 422];

/** 대기 중인 후기 올리기 — 올렸거나 다시 올려도 안 되는 것(400·403·404·422)은 뺀다 */
export async function flushReviewQueue(): Promise<number> {
  const list = queuedReviews();
  if (!list.length) return 0;
  let points = 0;
  let dropped = 0;
  for (const r of list) {
    const res = await reviewsApi.save(r);
    let done = res.ok;
    if (res.ok) points += res.data.pointsAwarded;
    // 다시 올려도 안 되는 것만 버린다 — 로그인 만료(401)·서버 오류(5xx)·한도는 남겨 두고 다음에 다시
    // (404는 우리 서버가 JSON으로 답했을 때만 — 서버가 없을 때의 HTML 404는 오프라인)
    else done = DROP.includes(res.status) && !(res.status === 404 && !res.code);
    // 끝난 이 후기만 뺀다 — 올리는 동안 새로 쓰거나 고친 후기를 덮어쓰지 않게 (2026-12-28 점검)
    const sent = JSON.stringify(r);
    if (done && !res.ok) dropped++;
    if (done) write(queuedReviews().filter((x) => JSON.stringify(x) !== sent));
  }
  // 말없이 버리지 않는다 (2026-12-30) — 다시 쓸 수 있게 한 번 알린다
  if (dropped) toast(t('offline.reviewDropped', { n: dropped }));
  if (points) {
    const me = useAuth.getState().me;
    if (me) useAuth.setState({ me: { ...me, points: (me.points ?? 0) + points } });
  }
  return points;
}

/** 기기 데이터 정리: 올리기 대기 중인 후기 모두 지우기 */
export function clearReviewQueue(): void {
  write([]);
}
