import { createReadStream, existsSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { FastifyInstance } from 'fastify';
import { maskedName } from '@trippocket/shared';
import type { Config } from '../config';
import type { Db } from '../db/database';
import { requireUser } from '../auth/session';
import { tripRoleOf } from '../repositories/membersRepo';
import { matchesSignature } from '../services/fileSignature';
import {
  keepUntil,
  PHOTO_MAX,
  PHOTO_TYPES,
  PHOTOS_PER_USER_TRIP,
  photosExpired,
  safeItemId,
  safePhotoId,
  tripDates,
  tripPhotosDir,
} from '../services/tripPhotos';

interface Row {
  id: string;
  trip_id: string;
  item_id: string;
  owner_user_id: string;
  size: number;
  created_at: string;
  nickname: string | null;
  hide_nickname: number | null;
  public_no: number | null;
}

const SELECT = `SELECT p.*, u.nickname, u.hide_nickname, u.public_no
  FROM trip_photos p LEFT JOIN users u ON u.id = p.owner_user_id`;

/**
 * 멤버와 공유한 사진 (2026-12-23 사용자 요청, ADR-0016). 로그인 + 여행 멤버만.
 * 올리기는 멤버 누구나(자기 사진), 일정 바꾸기·지우기는 올린 사람만, 보기·받기는 멤버 모두.
 * 여행이 끝나고 30일 뒤 서버에서 지운다 (services/tripPhotos.ts purgeTripPhotos)
 */
export function tripPhotoRoutes(app: FastifyInstance, config: Config, db: Db): void {
  const auth = { preHandler: requireUser(db) };
  const dir = () => tripPhotosDir(config.DATA_DIR);
  const view = (r: Row, me: string) => ({
    id: r.id,
    tripId: r.trip_id,
    itemId: r.item_id,
    mine: r.owner_user_id === me,
    owner: r.nickname && !r.hide_nickname ? r.nickname : maskedName(r.public_no ?? 0),
    size: r.size,
    createdAt: r.created_at,
  });
  const itemInTrip = (tripId: string, itemId: string) =>
    !!db
      .prepare("SELECT 1 FROM records WHERE table_name = 'items' AND id = ? AND trip_id = ?")
      .get(itemId, tripId);

  app.get<{ Params: { tripId: string } }>('/api/trips/:tripId/photos', auth, async (req, reply) => {
    const me = req.user!.userId;
    if (!tripRoleOf(db, req.params.tripId, me)) return reply.code(404).send({ error: 'not_found' });
    const rows = db
      .prepare(`${SELECT} WHERE p.trip_id = ? ORDER BY p.created_at`)
      .all(req.params.tripId) as unknown as Row[];
    return {
      photos: rows.map((r) => view(r, me)),
      keepUntil: keepUntil(tripDates(db, req.params.tripId)),
    };
  });

  // 올리기 (같은 id = 기기 사진 id, 다시 보내면 덮어씀 — 재시도)
  app.put<{ Params: { tripId: string; id: string }; Body: Buffer }>(
    '/api/trips/:tripId/photos/:id',
    { ...auth, bodyLimit: PHOTO_MAX, config: { rateLimit: { max: 60, timeWindow: '1 minute' } } },
    async (req, reply) => {
      const { tripId, id } = req.params;
      const me = req.user!.userId;
      if (!tripRoleOf(db, tripId, me)) return reply.code(404).send({ error: 'not_found' });
      if (!safePhotoId(id)) return reply.code(400).send({ error: 'bad_id' });
      const itemId = String(req.headers['x-item-id'] ?? '');
      if (!safeItemId(itemId)) return reply.code(400).send({ error: 'bad_item' });
      const mime = String(req.headers['content-type'] ?? '')
        .split(';')[0]!
        .trim();
      if (
        !PHOTO_TYPES.test(mime) ||
        !Buffer.isBuffer(req.body) ||
        !matchesSignature(mime, req.body)
      )
        return reply.code(415).send({ error: 'unsupported_type' });
      if (req.body.length === 0 || req.body.length > PHOTO_MAX)
        return reply.code(413).send({ error: 'too_large' });
      if (photosExpired(tripDates(db, tripId))) return reply.code(410).send({ error: 'expired' });
      if (!itemInTrip(tripId, itemId)) return reply.code(409).send({ error: 'item_not_synced' });
      const again = db
        .prepare('SELECT trip_id, owner_user_id FROM trip_photos WHERE id = ?')
        .get(id) as { trip_id: string; owner_user_id: string } | undefined;
      // 남의 사진 id를 덮어쓰지 못하게
      if (again && (again.trip_id !== tripId || again.owner_user_id !== me))
        return reply.code(400).send({ error: 'bad_id' });
      if (!again) {
        const n = (
          db
            .prepare(
              'SELECT COUNT(*) AS n FROM trip_photos WHERE trip_id = ? AND owner_user_id = ?',
            )
            .get(tripId, me) as { n: number }
        ).n;
        if (n >= PHOTOS_PER_USER_TRIP) return reply.code(507).send({ error: 'quota' });
      }
      writeFileSync(join(dir(), id), req.body);
      db.prepare(
        `INSERT INTO trip_photos (id, trip_id, item_id, owner_user_id, size, created_at)
         VALUES (?, ?, ?, ?, ?, ?)
         ON CONFLICT (id) DO UPDATE SET item_id = excluded.item_id, size = excluded.size`,
      ).run(id, tripId, itemId, me, req.body.length, new Date().toISOString());
      const row = db.prepare(`${SELECT} WHERE p.id = ?`).get(id) as unknown as Row;
      return view(row, me);
    },
  );

  const find = (id: string) => {
    if (!safePhotoId(id)) return null;
    return (db.prepare(`${SELECT} WHERE p.id = ?`).get(id) as unknown as Row | undefined) ?? null;
  };

  // 사진 받기 — 멤버만. 내용은 바뀌지 않으니(같은 id는 같은 사진) 오래 캐시: 오프라인에서도 본 사진은 보인다
  app.get<{ Params: { id: string } }>('/api/trip-photos/:id', auth, async (req, reply) => {
    const row = find(req.params.id);
    if (!row || !tripRoleOf(db, row.trip_id, req.user!.userId))
      return reply.code(404).send({ error: 'not_found' });
    const file = join(dir(), row.id);
    if (!existsSync(file)) return reply.code(404).send({ error: 'not_found' });
    reply.header('content-type', 'image/jpeg');
    reply.header('cache-control', 'private, max-age=2592000');
    return reply.send(createReadStream(file));
  });

  // 붙은 일정 바꾸기 — 올린 사람만
  app.patch<{ Params: { id: string }; Body: { itemId?: unknown } }>(
    '/api/trip-photos/:id',
    auth,
    async (req, reply) => {
      const me = req.user!.userId;
      const row = find(req.params.id);
      if (!row || !tripRoleOf(db, row.trip_id, me))
        return reply.code(404).send({ error: 'not_found' });
      if (row.owner_user_id !== me) return reply.code(403).send({ error: 'not_owner' });
      const itemId = typeof req.body?.itemId === 'string' ? req.body.itemId : '';
      if (!safeItemId(itemId)) return reply.code(400).send({ error: 'bad_item' });
      if (!itemInTrip(row.trip_id, itemId))
        return reply.code(409).send({ error: 'item_not_synced' });
      db.prepare('UPDATE trip_photos SET item_id = ? WHERE id = ?').run(itemId, row.id);
      return view({ ...row, item_id: itemId }, me);
    },
  );

  // 공유 끄기·지우기 — 올린 사람만 (사용자 결정 2026-12-23)
  app.delete<{ Params: { id: string } }>('/api/trip-photos/:id', auth, async (req, reply) => {
    const me = req.user!.userId;
    const row = find(req.params.id);
    if (!row) return { ok: true };
    if (!tripRoleOf(db, row.trip_id, me) && row.owner_user_id !== me)
      return reply.code(404).send({ error: 'not_found' });
    if (row.owner_user_id !== me) return reply.code(403).send({ error: 'not_owner' });
    db.prepare('DELETE FROM trip_photos WHERE id = ?').run(row.id);
    rmSync(join(dir(), row.id), { force: true });
    return { ok: true };
  });

  // 내가 멤버인 여행 중 공유 사진이 있는 곳과 보관 마감일 — 받기 안내 (여행 끝·마감 7일 전·하루 전)
  app.get('/api/me/photo-keep', auth, async (req) => {
    const me = req.user!.userId;
    const rows = db
      .prepare(
        `SELECT p.trip_id, COUNT(*) AS n FROM trip_photos p
         JOIN trip_members m ON m.trip_id = p.trip_id AND m.user_id = ?
         GROUP BY p.trip_id`,
      )
      .all(me) as { trip_id: string; n: number }[];
    return {
      trips: rows.flatMap((r) => {
        const t = tripDates(db, r.trip_id);
        const until = keepUntil(t);
        return t?.endDate && until
          ? [{ tripId: r.trip_id, endDate: t.endDate, keepUntil: until, count: r.n }]
          : [];
      }),
    };
  });
}
