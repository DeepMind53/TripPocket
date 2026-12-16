import { createReadStream, existsSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { todayIn, uuidv7 } from '@trippocket/shared';
import type { Config } from '../config';
import type { Db } from '../db/database';
import { matchesSignature } from '../services/fileSignature';
import { requireUser } from '../auth/session';
import {
  ATTACHMENT_MAX,
  ATTACHMENT_TYPES,
  attachmentsDir,
  removeFiles,
  safeId,
  storageSummary,
  TRIP_QUOTA,
  tripUsed,
  USER_QUOTA,
  userUsed,
} from '../services/attachments';

interface Row {
  id: string;
  trip_id: string;
  booking_id: string;
  name: string;
  mime: string;
  size: number;
  created_at: string;
}

/**
 * 예약 문서(이티켓·바우처 PDF·사진) — docs/20 G2. 로그인 + 여행 멤버만.
 * 일정 메모에 붙인 사진·문서도 같은 규칙 (2026-12-03, /items/:id/attachments).
 * 올리기·지우기·이름 바꾸기는 소유자·편집자, 보기는 멤버 모두. 1개 10MB, 개수 제한 없음,
 * 서버에는 여행 하나 250MB·계정 하나 500MB까지 (2026-11-04). 끝난 여행은 받지 않음(기기에만)
 * 서버에서 데이터를 지우는 관리 기능은 HTTP로 열지 않는다 — 서버 PC의 `pnpm admin:data`로만
 */
export function attachmentRoutes(app: FastifyInstance, config: Config, db: Db): void {
  const auth = { preHandler: requireUser(db) };
  const dir = () => attachmentsDir(config.DATA_DIR);
  const roleIn = (tripId: string, userId: string) =>
    (
      db
        .prepare('SELECT role FROM trip_members WHERE trip_id = ? AND user_id = ?')
        .get(tripId, userId) as { role: string } | undefined
    )?.role;
  const tripEnded = (tripId: string) => {
    const r = db
      .prepare("SELECT data_json FROM records WHERE table_name = 'trips' AND id = ?")
      .get(tripId) as { data_json: string } | undefined;
    if (!r) return true;
    const t = JSON.parse(r.data_json) as { endDate?: string; timezone?: string };
    try {
      return !!t.endDate && t.endDate < todayIn(t.timezone ?? 'Asia/Seoul');
    } catch {
      return false;
    }
  };
  const view = (r: Row) => ({
    id: r.id,
    tripId: r.trip_id,
    bookingId: r.booking_id,
    name: r.name,
    mime: r.mime,
    size: r.size,
    createdAt: r.created_at,
  });

  // 파일 그대로 받기. 크기 상한은 각 경로의 bodyLimit (올리기 10MB·사진 분석 OCR_MAX_BYTES) —
  // 파서에는 두지 않는다: 여기에 10MB를 두면 bodyLimit이 없는 다른 경로도 이 형식이면 10MB까지 받아 버린다 (기본 1MB)
  app.addContentTypeParser(
    [
      'application/pdf',
      'image/jpeg',
      'image/png',
      'image/webp',
      'image/heic',
      'image/heif',
      'image/gif',
    ],
    { parseAs: 'buffer' },
    (_req, body, done) => done(null, body),
  );

  app.get<{ Params: { tripId: string } }>(
    '/api/trips/:tripId/attachments',
    auth,
    async (req, reply) => {
      if (!roleIn(req.params.tripId, req.user!.userId))
        return reply.code(404).send({ error: 'not_found' });
      const rows = db
        .prepare('SELECT * FROM attachments WHERE trip_id = ? ORDER BY created_at')
        .all(req.params.tripId) as unknown as Row[];
      // 끝난 여행이라 서버가 정리한 문서 — 기기는 지우지 않는다 (F06)
      const purged = (
        db
          .prepare('SELECT id FROM purged_attachments WHERE trip_id = ?')
          .all(req.params.tripId) as { id: string }[]
      ).map((r) => r.id);
      return { attachments: rows.map(view), purged };
    },
  );

  /**
   * 올리기: 예약 문서(bookings) 또는 일정 메모 사진·문서(items, 2026-12-03 사용자 요청).
   * 일정 문서는 booking_id 칸에 "item:<일정 id>"로 저장한다 (웹 attachmentRepo.itemDocKey와 같음)
   */
  const upload =
    (table: 'bookings' | 'items') =>
    async (
      req: FastifyRequest<{ Params: { tripId: string; parentId: string }; Body: Buffer }>,
      reply: FastifyReply,
    ) => {
      const { tripId, parentId } = req.params;
      const bookingId = table === 'items' ? `item:${parentId}` : parentId;
      const role = roleIn(tripId, req.user!.userId);
      if (!role) return reply.code(404).send({ error: 'not_found' });
      if (role === 'viewer') return reply.code(403).send({ error: 'viewer' });
      if (tripEnded(tripId)) return reply.code(410).send({ error: 'trip_ended' });
      const mime = String(req.headers['content-type'] ?? '')
        .split(';')[0]!
        .trim();
      if (!ATTACHMENT_TYPES.test(mime) || !Buffer.isBuffer(req.body))
        return reply.code(415).send({ error: 'unsupported_type' });
      // 형식 이름만 바꾼 파일(HTML·실행 파일 등) 거부 — 내용의 첫 바이트로 확인
      if (!matchesSignature(mime, req.body))
        return reply.code(415).send({ error: 'unsupported_type' });
      if (req.body.length === 0 || req.body.length > ATTACHMENT_MAX)
        return reply.code(413).send({ error: 'too_large' });
      const parent = db
        .prepare('SELECT 1 FROM records WHERE table_name = ? AND id = ? AND trip_id = ?')
        .get(table, parentId, tripId);
      if (!parent)
        return reply
          .code(409)
          .send({ error: table === 'items' ? 'item_not_synced' : 'booking_not_synced' });
      const id = String(req.headers['x-attachment-id'] ?? '') || uuidv7();
      if (!safeId(id)) return reply.code(400).send({ error: 'bad_id' });
      // 같은 id를 다시 올리는 것(재시도)은 늘어난 크기만 용량에 센다 — 작은 파일을 큰 파일로 바꿔
      // 한도를 비켜 가지 못하게 (2026-12-16 점검 F11).
      // 다른 여행·예약의 문서 id면 거절 — 남의 파일을 덮어쓰거나 정보를 받아 가지 못하게
      const again = db
        .prepare('SELECT trip_id, booking_id, size FROM attachments WHERE id = ?')
        .get(id) as { trip_id: string; booking_id: string; size: number } | undefined;
      if (again && (again.trip_id !== tripId || again.booking_id !== bookingId))
        return reply.code(400).send({ error: 'bad_id' });
      const grows = req.body.length - (again?.size ?? 0);
      if (grows > 0) {
        if (tripUsed(db, tripId) + grows > TRIP_QUOTA)
          return reply.code(507).send({ error: 'quota_trip' });
        if (userUsed(db, req.user!.userId) + grows > USER_QUOTA)
          return reply.code(507).send({ error: 'quota_user' });
      }
      let name = 'file';
      try {
        name =
          decodeURIComponent(String(req.headers['x-file-name'] ?? 'file')).slice(0, 120) || 'file';
      } catch {
        // 이름이 깨져 있으면 기본 이름
      }
      writeFileSync(join(dir(), id), req.body);
      db.prepare(
        `INSERT INTO attachments (id, trip_id, booking_id, owner_user_id, name, mime, size, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT (id) DO UPDATE SET name = excluded.name, mime = excluded.mime, size = excluded.size`,
      ).run(
        id,
        tripId,
        bookingId,
        req.user!.userId,
        name,
        mime,
        req.body.length,
        new Date().toISOString(),
      );
      const row = db.prepare('SELECT * FROM attachments WHERE id = ?').get(id) as unknown as Row;
      return view(row);
    };
  const uploadOpts = {
    ...auth,
    bodyLimit: ATTACHMENT_MAX,
    config: { rateLimit: { max: 20, timeWindow: '1 minute' } },
  };
  app.post<{ Params: { tripId: string; parentId: string }; Body: Buffer }>(
    '/api/trips/:tripId/bookings/:parentId/attachments',
    uploadOpts,
    upload('bookings'),
  );
  app.post<{ Params: { tripId: string; parentId: string }; Body: Buffer }>(
    '/api/trips/:tripId/items/:parentId/attachments',
    uploadOpts,
    upload('items'),
  );

  app.get<{ Params: { id: string } }>('/api/attachments/:id', auth, async (req, reply) => {
    if (!safeId(req.params.id)) return reply.code(404).send({ error: 'not_found' });
    const row = db
      .prepare('SELECT * FROM attachments WHERE id = ?')
      .get(req.params.id) as unknown as Row | undefined;
    if (!row || !roleIn(row.trip_id, req.user!.userId))
      return reply.code(404).send({ error: 'not_found' });
    const file = join(dir(), row.id);
    if (!existsSync(file)) return reply.code(404).send({ error: 'not_found' });
    reply.header('content-type', row.mime);
    reply.header('cache-control', 'private, no-store');
    reply.header('content-disposition', `inline; filename*=UTF-8''${encodeURIComponent(row.name)}`);
    return reply.send(createReadStream(file));
  });

  // 기기에 받아 둔 문서 (docs/35 B10) — 여행 끝 날 "아직 안 받은 문서" 알림에서 빼려고. 내가 멤버인 여행 문서만 남긴다
  app.post<{ Body: { ids?: unknown } }>('/api/attachments/received', auth, async (req, reply) => {
    const ids = req.body?.ids;
    if (
      !Array.isArray(ids) ||
      ids.length > 500 ||
      !ids.every((x) => typeof x === 'string' && safeId(x))
    )
      return reply.code(400).send({ error: 'bad_request' });
    const userId = req.user!.userId;
    const put = db.prepare(
      `INSERT OR IGNORE INTO attachment_received (user_id, attachment_id)
       SELECT ?, a.id FROM attachments a JOIN trip_members m ON m.trip_id = a.trip_id AND m.user_id = ?
       WHERE a.id = ?`,
    );
    for (const id of ids as string[]) put.run(userId, userId, id);
    return { ok: true };
  });

  // 서버 저장 용량 (설정 → 백업·복원·용량)
  app.get('/api/me/storage', auth, async (req) => storageSummary(db, req.user!.userId));

  // 이름 바꾸기 (사용자 요청 2026-11-04)
  app.patch<{ Params: { id: string }; Body: { name?: unknown } }>(
    '/api/attachments/:id',
    auth,
    async (req, reply) => {
      if (!safeId(req.params.id)) return reply.code(404).send({ error: 'not_found' });
      const row = db
        .prepare('SELECT * FROM attachments WHERE id = ?')
        .get(req.params.id) as unknown as Row | undefined;
      if (!row) return reply.code(404).send({ error: 'not_found' });
      const role = roleIn(row.trip_id, req.user!.userId);
      if (!role) return reply.code(404).send({ error: 'not_found' });
      if (role === 'viewer') return reply.code(403).send({ error: 'viewer' });
      const name = typeof req.body?.name === 'string' ? req.body.name.trim().slice(0, 120) : '';
      if (!name) return reply.code(400).send({ error: 'bad_name' });
      db.prepare('UPDATE attachments SET name = ? WHERE id = ?').run(name, row.id);
      return view({ ...row, name });
    },
  );

  app.delete<{ Params: { id: string } }>('/api/attachments/:id', auth, async (req, reply) => {
    if (!safeId(req.params.id)) return reply.code(404).send({ error: 'not_found' });
    const row = db
      .prepare('SELECT * FROM attachments WHERE id = ?')
      .get(req.params.id) as unknown as Row | undefined;
    if (!row) return { ok: true };
    const role = roleIn(row.trip_id, req.user!.userId);
    if (!role) return reply.code(404).send({ error: 'not_found' });
    if (role === 'viewer') return reply.code(403).send({ error: 'viewer' });
    removeFiles(dir(), [row.id]);
    db.prepare('DELETE FROM attachments WHERE id = ?').run(row.id);
    return { ok: true };
  });
}
