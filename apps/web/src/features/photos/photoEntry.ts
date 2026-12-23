import type { RemotePhoto } from '../../data/api/tripPhotos';
import type { PhotoRow } from '../../data/db';

/** 사진 창·모아보기에서 다루는 사진 하나: 내 기기 사진 또는 멤버가 공유한 사진 (2026-12-23) */
export type PhotoEntry = { kind: 'local'; row: PhotoRow } | { kind: 'remote'; r: RemotePhoto };

export const entryOf = {
  id: (e: PhotoEntry) => (e.kind === 'local' ? e.row.id : e.r.id),
  tripId: (e: PhotoEntry) => (e.kind === 'local' ? e.row.tripId : e.r.tripId),
  itemId: (e: PhotoEntry) => (e.kind === 'local' ? e.row.itemId : e.r.itemId),
  createdAt: (e: PhotoEntry) => (e.kind === 'local' ? e.row.createdAt : e.r.createdAt),
};

/** 내 기기 사진 + (기기에 없는) 멤버 공유 사진 */
export function mergeEntries(
  local: readonly PhotoRow[],
  remote: readonly RemotePhoto[],
): PhotoEntry[] {
  const ids = new Set(local.map((p) => p.id));
  return [
    ...local.map((row) => ({ kind: 'local' as const, row })),
    ...remote.filter((r) => !ids.has(r.id)).map((r) => ({ kind: 'remote' as const, r })),
  ];
}
