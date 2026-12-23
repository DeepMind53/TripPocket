import { api, type ApiResult } from './client';

/** 멤버와 공유한 사진 (서버 routes/tripPhotos.ts, ADR-0016) */
export interface RemotePhoto {
  id: string;
  tripId: string;
  itemId: string;
  mine: boolean;
  /** 올린 사람 닉네임 (가렸으면 User#N) */
  owner: string;
  size: number;
  createdAt: string;
}

const trip = (id: string) => `/api/trips/${encodeURIComponent(id)}/photos`;

export const tripPhotosApi = {
  list: (tripId: string) => api<{ photos: RemotePhoto[]; keepUntil: string | null }>(trip(tripId)),
  upload: (
    tripId: string,
    id: string,
    itemId: string,
    blob: Blob,
  ): Promise<ApiResult<RemotePhoto>> =>
    api<RemotePhoto>(`${trip(tripId)}/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: blob,
      headers: { 'content-type': 'image/jpeg', 'x-item-id': itemId },
    }),
  move: (id: string, itemId: string) =>
    api<RemotePhoto>(`/api/trip-photos/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify({ itemId }),
    }),
  remove: (id: string) =>
    api<{ ok: true }>(`/api/trip-photos/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  /** 받기 안내용: 공유 사진이 있는 내 여행과 보관 마감일 */
  keep: () =>
    api<{ trips: { tripId: string; endDate: string; keepUntil: string; count: number }[] }>(
      '/api/me/photo-keep',
    ),
};

/** 사진 주소 (같은 주소의 로그인 쿠키로 받는다, 브라우저가 30일 캐시) */
export const tripPhotoUrl = (id: string) => `/api/trip-photos/${encodeURIComponent(id)}`;
