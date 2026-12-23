import { nowIso } from '../clock';
import type { PhotoRow } from '../db';
import { tripPhotosApi } from '../api/tripPhotos';
import { photoRepo } from '../repositories/photoRepo';

/**
 * 사진 멤버 공유 (2026-12-23 사용자 요청, ADR-0016): 고른 사진만 홈 서버에 올리고, 일정 바꾸기·지우기를 서버에도.
 * 영수증은 공유하지 않는다. 서버 사진 id = 기기 사진 id
 */
export type ShareResult = 'ok' | 'offline' | 'not_synced' | 'expired' | 'quota' | 'failed';

const PENDING = 'tp-photo-unshare';
const pending = (): string[] => {
  try {
    return JSON.parse(localStorage.getItem(PENDING) ?? '[]') as string[];
  } catch {
    return [];
  }
};
const setPending = (ids: string[]) => {
  try {
    localStorage.setItem(PENDING, JSON.stringify(ids.slice(-500)));
  } catch {
    // 못 적으면 서버 정리(여행 끝 30일)에 맡긴다
  }
};

function reasonOf(r: { ok: false; status: number; reason: string; code?: string }): ShareResult {
  if (r.reason === 'offline') return 'offline';
  if (r.code === 'item_not_synced') return 'not_synced';
  if (r.code === 'expired') return 'expired';
  if (r.status === 507) return 'quota';
  return 'failed';
}

export async function sharePhoto(p: PhotoRow): Promise<ShareResult> {
  if (p.kind !== 'photo') return 'failed';
  const r = await tripPhotosApi.upload(p.tripId, p.id, p.itemId, p.blob);
  if (!r.ok) return reasonOf(r);
  await photoRepo.setShared(p.id, nowIso());
  return 'ok';
}

export async function unsharePhoto(p: PhotoRow): Promise<ShareResult> {
  const r = await tripPhotosApi.remove(p.id);
  // 서버에 이미 없으면(정리됨) 끈 것으로
  if (!r.ok && r.status !== 404) return reasonOf(r);
  await photoRepo.setShared(p.id, undefined);
  return 'ok';
}

/** 다른 일정으로 — 공유한 사진이면 서버도 (실패해도 기기는 옮기고, 다음 공유 때 맞춰진다) */
export async function movePhoto(p: PhotoRow, itemId: string): Promise<void> {
  await photoRepo.moveTo(p.id, itemId);
  if (p.sharedAt) {
    const r = await tripPhotosApi.move(p.id, itemId);
    if (!r.ok && r.reason !== 'offline') await photoRepo.setShared(p.id, undefined);
  }
}

/** 사진 ↔ 영수증 — 영수증이 되면 공유를 끈다 */
export async function setPhotoKind(p: PhotoRow, kind: PhotoRow['kind']): Promise<ShareResult> {
  if (kind === 'receipt' && p.sharedAt) {
    const r = await unsharePhoto(p);
    if (r !== 'ok') return r;
  }
  await photoRepo.setKind(p.id, kind);
  return 'ok';
}

/** 지우기 — 공유했으면 서버에서도. 닿지 않으면 나중에 다시 지운다 */
export async function removePhoto(p: PhotoRow): Promise<void> {
  if (p.sharedAt) {
    const r = await tripPhotosApi.remove(p.id);
    if (!r.ok && r.status !== 404) setPending([...pending(), p.id]);
  }
  await photoRepo.remove(p.id);
}

/** 못 지운 공유 사진을 다시 지운다 (공유 사진 목록을 받을 때) */
export async function flushUnshares(): Promise<void> {
  const ids = pending();
  if (!ids.length) return;
  const left: string[] = [];
  for (const id of ids) {
    const r = await tripPhotosApi.remove(id);
    if (!r.ok && r.status !== 404 && r.status !== 403) left.push(id);
  }
  setPending(left);
}
