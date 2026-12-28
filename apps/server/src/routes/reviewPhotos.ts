import { createReadStream, existsSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { FastifyInstance } from 'fastify';
import { REVIEW_PHOTOS_MAX } from '@trippocket/shared';
import type { Config } from '../config';
import type { Db } from '../db/database';
import { requireUser } from '../auth/session';
import { tripRoleOf } from '../repositories/membersRepo';
import { removeReviewPhotoFiles, reviewPhotosDir, stripJpegMeta } from '../services/reviewPhotos';
import { PHOTO_MAX, PHOTO_TYPES, safePhotoId } from '../services/tripPhotos';

interface Row {
  id: string;
  review_id: string;
  user_id: string | null;
  place_key: string | null;
  trip_id: string;
  hidden: number;
}

/**
 * 후기 사진 (ADR-0017). 로그인 필요. 붙이기·빼기는 후기를 쓴 사람만.
 * 보기는 후기와 같다: 장소에 연결된 후기는 모두, 연결 전은 그 여행 멤버만, 운영자가 숨긴 후기는 아무도 못 본다
 */
export function reviewPhotoRoutes(app: FastifyInstance, config: Config, db: Db): void {
  const auth = { preHandler: requireUser(db) };
  const dir = () => reviewPhotosDir(config.DATA_DIR);
  const find = (id: string) =>
    safePhotoId(id)
      ? (db
          .prepare(
            `SELECT p.id, p.review_id, r.user_id, r.place_key, r.trip_id, r.hidden
             FROM review_photos p JOIN reviews r ON r.id = p.review_id WHERE p.id = ?`,
          )
          .get(id) as unknown as Row | undefined)
      : undefined;

  // 붙이기 (id는 기기가 만든다 — 다시 보내면 덮어씀)
  app.put<{ Params: { id: string }; Body: Buffer }>(
    '/api/review-photos/:id',
    { ...auth, bodyLimit: PHOTO_MAX, config: { rateLimit: { max: 30, timeWindow: '1 minute' } } },
    async (req, reply) => {
      const me = req.user!.userId;
      const { id } = req.params;
      if (!safePhotoId(id)) return reply.code(400).send({ error: 'bad_id' });
      const reviewId = String(req.headers['x-review-id'] ?? '');
      const review = db
        .prepare('SELECT id FROM reviews WHERE id = ? AND user_id = ?')
        .get(reviewId, me);
      if (!review) return reply.code(404).send({ error: 'not_found' });
      const mime = String(req.headers['content-type'] ?? '')
        .split(';')[0]!
        .trim();
      const body =
        PHOTO_TYPES.test(mime) && Buffer.isBuffer(req.body) ? stripJpegMeta(req.body) : null;
      if (!body) return reply.code(415).send({ error: 'unsupported_type' });
      const again = find(id);
      // 남의 사진·다른 후기의 사진 id를 덮어쓰지 못하게
      if (again && again.review_id !== reviewId) return reply.code(400).send({ error: 'bad_id' });
      if (!again) {
        const { n } = db
          .prepare('SELECT COUNT(*) AS n FROM review_photos WHERE review_id = ?')
          .get(reviewId) as { n: number };
        if (n >= REVIEW_PHOTOS_MAX) return reply.code(507).send({ error: 'quota' });
      }
      writeFileSync(join(dir(), id), body);
      db.prepare(
        `INSERT INTO review_photos (id, review_id, size, created_at) VALUES (?, ?, ?, ?)
         ON CONFLICT (id) DO UPDATE SET size = excluded.size`,
      ).run(id, reviewId, body.length, new Date().toISOString());
      return { id };
    },
  );

  app.get<{ Params: { id: string } }>('/api/review-photos/:id', auth, async (req, reply) => {
    const me = req.user!.userId;
    const row = find(req.params.id);
    const visible =
      row &&
      !row.hidden &&
      (row.place_key || row.user_id === me || tripRoleOf(db, row.trip_id, me));
    const file = visible ? join(dir(), row.id) : '';
    if (!file || !existsSync(file)) return reply.code(404).send({ error: 'not_found' });
    reply.header('content-type', 'image/jpeg');
    // 지우거나 숨긴 사진이 기기에 오래 남지 않게 하루만
    reply.header('cache-control', 'private, max-age=86400');
    return reply.send(createReadStream(file));
  });

  app.delete<{ Params: { id: string } }>('/api/review-photos/:id', auth, async (req, reply) => {
    const row = find(req.params.id);
    if (!row) return { ok: true };
    if (row.user_id !== req.user!.userId) return reply.code(404).send({ error: 'not_found' });
    db.prepare('DELETE FROM review_photos WHERE id = ?').run(row.id);
    removeReviewPhotoFiles(dir(), [row.id]);
    return { ok: true };
  });
}
