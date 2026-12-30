import { nowIso } from '../clock';
import type { PhotoRow } from '../db';
import { tripPhotosApi } from '../api/tripPhotos';
import { photoRepo } from '../repositories/photoRepo';

/**
 * 사진 멤버 공유 (2026-12-23 사용자 요청, ADR-0016): 고른 사진만 홈 서버에 올리고, 일정 바꾸기·지우기를 서버에도.
 * 영수증은 공유하지 않는다. 서버 사진 id = 기기 사진 id
 */
export type ShareResult = 'ok' | 'offline' | 'not_synced' | 'expired' | 'quota' | 'failed';

function read<T>(key: string, fallback: T): T {
  try {
    return (JSON.parse(localStorage.getItem(key) ?? 'null') as T | null) ?? fallback;
  } catch {
    return fallback;
  }
}
function write(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // 못 적으면 서버 정리(여행 끝 30일)에 맡긴다
  }
}
/** 서버에서 아직 못 지운 사진 id */
const PENDING = 'tp-photo-unshare';
const pending = () => read<string[]>(PENDING, []);
const setPending = (ids: string[]) => write(PENDING, ids.slice(-500));
/** 서버에 아직 못 알린 옮기기 {사진 id: 새 일정 id} — 같은 사진은 마지막 것만 */
const MOVES = 'tp-photo-moves';
const moves = () => read<Record<string, string>>(MOVES, {});
/** 다시 읽어 이 사진만 고친다 (서버를 기다리는 사이 또 옮긴 것을 덮지 않게). 끝난 것은 보낸 값과 같을 때만 뺀다 */
function markMove(id: string, itemId: string, waiting: boolean): void {
  const m = moves();
  if (waiting) m[id] = itemId;
  else if (m[id] === itemId) delete m[id];
  write(MOVES, m);
}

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

/** 다른 일정으로 — 공유한 사진이면 서버도 (실패해도 기기는 옮기고, 기억해 두었다가 다시 보낸다) */
export async function movePhoto(p: PhotoRow, itemId: string): Promise<void> {
  await photoRepo.moveTo(p.id, itemId);
  if (p.sharedAt) {
    markMove(p.id, itemId, true);
    await sendMove(p.id, itemId);
  }
}

/** 서버가 거부해도(일정이 아직 안 올라감 등) 공유 표시는 남긴다 — 지우면 서버 것을 끌 버튼이 사라진다 */
async function sendMove(id: string, itemId: string): Promise<void> {
  const r = await tripPhotosApi.move(id, itemId);
  const gone = !r.ok && r.status === 404 && !!r.code;
  if (gone) await photoRepo.setShared(id, undefined);
  if (r.ok || gone) markMove(id, itemId, false);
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

/** 못 지운 공유 사진을 다시 지우고, 못 알린 옮기기를 다시 보낸다 (공유 사진 목록을 받을 때) */
export async function flushUnshares(): Promise<void> {
  for (const id of pending()) {
    const r = await tripPhotosApi.remove(id);
    // 끝난 것만 뺀다 — 기다리는 사이 새로 지운 사진이 목록에서 빠지지 않게
    if (r.ok || r.status === 404 || r.status === 403) setPending(pending().filter((x) => x !== id));
  }
  for (const [id, itemId] of Object.entries(moves())) await sendMove(id, itemId);
}
