import type { PlaceReviewCounts, ReviewInput, ReviewSummary, ReviewView } from '@trippocket/shared';
import { api } from './client';

/** 후기·포인트 (서버 routes/reviews.ts, docs/17) */
export interface ItemReviews {
  reviews: ReviewView[];
  summary: ReviewSummary;
  mine: ReviewView | null;
}
export interface PointHistory {
  balance: number;
  history: { delta: number; reason: string; placeName: string | null; createdAt: string }[];
}

/** 후기 사진 주소 (로그인 쿠키로 받는다, 브라우저가 하루 캐시) */
export const reviewPhotoUrl = (id: string) => `/api/review-photos/${encodeURIComponent(id)}`;

export const reviewsApi = {
  forItem: (tripId: string, itemId: string, placeKey: string | null) =>
    api<ItemReviews>(
      `/api/reviews?${new URLSearchParams({ trip: tripId, item: itemId, ...(placeKey ? { place: placeKey } : {}) })}`,
    ),
  /** 장소 검색에서: 그 장소의 공개 후기 */
  forPlace: (placeKey: string) =>
    api<Omit<ItemReviews, 'mine'>>(`/api/reviews/place?${new URLSearchParams({ key: placeKey })}`),
  /** 검색 결과 여러 곳의 후기 수·평균 */
  counts: (keys: readonly string[]) =>
    api<{ places?: PlaceReviewCounts }>('/api/reviews/places', {
      method: 'POST',
      body: JSON.stringify({ keys }),
    }),
  addPhoto: (reviewId: string, id: string, blob: Blob) =>
    api<{ id: string }>(reviewPhotoUrl(id), {
      method: 'PUT',
      body: blob,
      headers: { 'content-type': 'image/jpeg', 'x-review-id': reviewId },
    }),
  removePhoto: (id: string) => api<{ ok: true }>(reviewPhotoUrl(id), { method: 'DELETE' }),
  save: (input: ReviewInput) =>
    api<{ review: ReviewView; pointsAwarded: number; balance: number }>('/api/reviews', {
      method: 'PUT',
      body: JSON.stringify(input),
    }),
  remove: (id: string) =>
    api<{ ok: true; balance: number }>(`/api/reviews/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),
  mine: () =>
    api<{ reviews: (ReviewView & { tripId: string; itemId: string })[] }>('/api/reviews/mine'),
  points: () => api<PointHistory>('/api/me/points'),
  setHideNickname: (hideNickname: boolean) =>
    api<{ hideNickname: boolean }>('/api/me/privacy', {
      method: 'PATCH',
      body: JSON.stringify({ hideNickname }),
    }),
};
