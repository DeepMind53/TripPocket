import { reviewsApi } from '../../data/api/reviews';
import { shrinkImage } from '../../shared/lib/shrinkImage';

/** 후기 창에서 고른 사진 — 이미 올린 것은 blob 없음 */
export interface DraftPhoto {
  id: string;
  url: string;
  blob?: Blob;
}

/** 줄이면서 촬영 위치도 빠진다. 줄일 수 없으면 null — 원본은 위치가 들어 있을 수 있어 공개로 올리지 않는다 */
export async function toDraft(file: File): Promise<DraftPhoto | null> {
  const blob = await shrinkImage(file).catch(() => null);
  if (!blob || blob === file) return null;
  return { id: crypto.randomUUID(), url: URL.createObjectURL(blob), blob };
}

/** 뺀 사진은 지우고 새 사진은 올린다. 반환: 처리하지 못한 수 */
export async function savePhotos(
  reviewId: string,
  before: readonly string[],
  photos: readonly DraftPhoto[],
): Promise<number> {
  let failed = 0;
  // 먼저 지워야 장수 제한에 걸리지 않는다
  for (const id of before)
    if (!photos.some((p) => p.id === id) && !(await reviewsApi.removePhoto(id)).ok) failed++;
  for (const p of photos)
    if (p.blob && !(await reviewsApi.addPhoto(reviewId, p.id, p.blob)).ok) failed++;
  return failed;
}
