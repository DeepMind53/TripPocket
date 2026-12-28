import { mkdirSync, readdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import type { Db } from '../db/database';
import { safePhotoId } from './tripPhotos';

/**
 * 후기 사진 (2026-12-28 사용자 요청, ADR-0017): 기기에서 줄인 JPEG만, 후기와 함께 로그인한 모두에게 보인다.
 * 후기를 지우면 함께 지우고, 탈퇴하면 후기처럼 이름만 가려 남긴다
 */
export function reviewPhotosDir(dataDir: string): string {
  const dir = join(dataDir, 'review-photos');
  mkdirSync(dir, { recursive: true });
  return dir;
}

export const removeReviewPhotoFiles = (dir: string, ids: readonly string[]) =>
  ids.forEach((id) => rmSync(join(dir, id), { force: true }));

/**
 * 촬영 위치·기기 이름 같은 덧붙은 정보(EXIF·XMP·주석)를 뺀 JPEG. 기기에서 이미 빠지지만 모두에게 공개되므로 한 번 더.
 * 색 정보(APP0·APP2 ICC·APP14)만 남긴다. JPEG 구조가 아니면 null
 */
export function stripJpegMeta(b: Buffer): Buffer | null {
  if (b.length < 4 || b[0] !== 0xff || b[1] !== 0xd8) return null;
  const out = [b.subarray(0, 2)];
  let at = 2;
  while (at + 4 <= b.length) {
    if (b[at] !== 0xff) return null;
    const marker = b[at + 1]!;
    // 마커 앞 채움 바이트
    if (marker === 0xff) {
      at += 1;
      continue;
    }
    const end = at + 2 + b.readUInt16BE(at + 2);
    if (end > b.length || end < at + 4) return null;
    const app = marker >= 0xe0 && marker <= 0xef;
    const keep = app ? [0xe0, 0xe2, 0xee].includes(marker) : marker !== 0xfe;
    if (keep) out.push(b.subarray(at, end));
    at = end;
    // 그림 내용 시작 — 뒤는 그림이 끝나는 곳까지만 (뒤에 붙은 다른 자료는 버린다)
    if (marker === 0xda) {
      const eoi = b.indexOf(Buffer.from([0xff, 0xd9]), at);
      if (eoi < 0) return null;
      out.push(b.subarray(at, eoi + 2));
      return Buffer.concat(out);
    }
  }
  return null;
}

/** 표에 없는 파일 정리 (6시간마다). 반환: 지운 수 */
export function purgeReviewPhotos(db: Db, dir: string): number {
  const keep = new Set(
    (db.prepare('SELECT id FROM review_photos').all() as { id: string }[]).map((r) => r.id),
  );
  const gone = readdirSync(dir).filter((f) => safePhotoId(f) && !keep.has(f));
  removeReviewPhotoFiles(dir, gone);
  return gone.length;
}
