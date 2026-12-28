import { db } from './db';
import { queuedReviews } from './reviewQueue';
import { pendingCount, syncNow } from './sync/syncEngine';

/** 이 기기에만 있어 지우면 되살릴 수 없는 것 */
export interface Unsaved {
  /** 아직 서버에 못 올린 변경·후기·문서 */
  changes: number;
  /** 사진·영수증 (멤버와 공유한 사진은 뺀다) */
  photos: number;
}

export async function countUnsaved(): Promise<Unsaved> {
  const [rows, docs, photos] = await Promise.all([
    pendingCount(),
    db.attachments.filter((a) => a.remote === 0 && !!a.blob).count(),
    db.photos.filter((p) => !p.sharedAt).count(),
  ]);
  return { changes: rows + docs + queuedReviews().length, photos };
}

/** 로그아웃하며 기기를 비우기 전: 올릴 수 있는 것은 먼저 올리고(최대 15초) 남은 것을 센다 (2026-12-28) */
export async function saveThenCount(): Promise<Unsaved> {
  if (navigator.onLine)
    await Promise.race([
      syncNow().catch(() => undefined),
      new Promise((ok) => setTimeout(ok, 15_000)),
    ]);
  return countUnsaved();
}
