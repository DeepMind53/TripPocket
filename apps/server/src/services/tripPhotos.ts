import { mkdirSync, readdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { addDays, todayIn } from '@trippocket/shared';
import type { Db } from '../db/database';
import { restoreWindowOver } from './restoreWindow';

/**
 * 멤버와 공유한 사진 (2026-12-23 사용자 요청, ADR-0016): 고른 사진만, 기기에서 줄인 크기(긴 변 약 1600px JPEG)로.
 * 홈 서버 용량을 지키려고 여행이 끝나고 KEEP_DAYS일까지만 두고 지운다 — 그 사이 기기에 받도록 앱이 안내
 */
export const PHOTO_MAX = 3 * 1024 * 1024;
/** 한 사람이 한 여행에 공유할 수 있는 사진 수 */
export const PHOTOS_PER_USER_TRIP = 500;
/** 여행 마지막 날 다음 날부터 이 날수까지 받을 수 있다 (사용자 결정 2026-12-23 "한 달 이내") */
export const KEEP_DAYS = 30;
/** 기기가 줄여 만든 JPEG만 (shrinkImage) */
export const PHOTO_TYPES = /^image\/jpeg$/;

export function tripPhotosDir(dataDir: string): string {
  const dir = join(dataDir, 'trip-photos');
  mkdirSync(dir, { recursive: true });
  return dir;
}

export const safePhotoId = (id: string) => /^[0-9a-f-]{36}$/.test(id);
/** 일정 id: 앱이 만든 uuid 또는 가져온 예전 id — 경로에 쓰지 않으니 길이·글자만 본다 */
export const safeItemId = (id: string) => /^[\w-]{1,64}$/.test(id);

export interface TripDates {
  endDate?: string;
  timezone?: string;
  deletedAt?: string;
  /** 서버가 삭제를 받은 시각 — 7일은 이것으로 센다 */
  deletedSeenAt?: string;
  title?: string;
}

export function tripDates(db: Db, tripId: string): TripDates | null {
  const r = db
    .prepare("SELECT data_json, deleted_seen_at FROM records WHERE table_name = 'trips' AND id = ?")
    .get(tripId) as { data_json: string; deleted_seen_at: string | null } | undefined;
  if (!r) return null;
  const t = JSON.parse(r.data_json) as TripDates;
  return r.deleted_seen_at ? { ...t, deletedSeenAt: r.deleted_seen_at } : t;
}

/** 받을 수 있는 마지막 날 (여행지 날짜) — 끝나는 날을 모르면 null(안 지움) */
export const keepUntil = (t: TripDates | null): string | null =>
  t?.endDate ? addDays(t.endDate, KEEP_DAYS) : null;

function localToday(t: TripDates | null, now: Date): string {
  try {
    return todayIn(t?.timezone ?? 'Asia/Seoul', now);
  } catch {
    return todayIn('Asia/Seoul', now);
  }
}

const keepOver = (t: TripDates | null, now: Date): boolean => {
  const until = keepUntil(t);
  return !!until && localToday(t, now) > until;
};

/** 더 올릴 수 없는가: 보관 기간이 지났거나 지운 여행 */
export function photosExpired(t: TripDates | null, now = new Date()): boolean {
  return !t || !!t.deletedAt || keepOver(t, now);
}

/** 서버에서 지워도 되는가: 지운 여행은 되살릴 수 있는 7일이 지난 뒤에 */
const photosRemovable = (t: TripDates | null, now: Date): boolean =>
  !t ||
  (!!t.deletedAt && restoreWindowOver(t.deletedSeenAt ?? t.deletedAt, now)) ||
  keepOver(t, now);

/**
 * 정리 (6시간마다): 보관 기간이 지난 여행·지운 여행의 사진, 여행에서 빠진 사람이 올린 사진,
 * 표에 없는 파일(계정 탈퇴로 행만 지워진 것). 반환: 지운 수
 */
export function purgeTripPhotos(db: Db, dir: string, now = new Date()): number {
  const rows = db
    .prepare(
      `SELECT p.id, p.trip_id, p.owner_user_id,
         EXISTS (SELECT 1 FROM trip_members m WHERE m.trip_id = p.trip_id AND m.user_id = p.owner_user_id) AS member
       FROM trip_photos p`,
    )
    .all() as { id: string; trip_id: string; owner_user_id: string; member: number }[];
  const dates = new Map<string, TripDates | null>();
  const gone = rows.filter((r) => {
    if (!r.member) return true;
    if (!dates.has(r.trip_id)) dates.set(r.trip_id, tripDates(db, r.trip_id));
    return photosRemovable(dates.get(r.trip_id)!, now);
  });
  const del = db.prepare('DELETE FROM trip_photos WHERE id = ?');
  for (const r of gone) {
    rmSync(join(dir, r.id), { force: true });
    del.run(r.id);
  }
  // 행이 없는 파일 (계정 탈퇴 등)
  const keep = new Set(rows.filter((r) => !gone.includes(r)).map((r) => r.id));
  let orphans = 0;
  for (const f of readdirSync(dir))
    if (safePhotoId(f) && !keep.has(f)) {
      rmSync(join(dir, f), { force: true });
      orphans++;
    }
  return gone.length + orphans;
}
