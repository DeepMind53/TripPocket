import type { FastifyInstance } from 'fastify';
import * as z from 'zod/mini';
import type { Db } from '../db/database';
import { requireUser } from '../auth/session';
import { audit } from './auth';
import { requireAdmin } from './admin';
import {
  CLIENT_KINDS,
  observeRepo,
  OBSERVE_KEEP_DAYS,
  type ObserveEvent,
} from '../repositories/observeRepo';
import { statDate } from '../repositories/statsRepo';

/** 이름: 영문·숫자와 . : / - _ | 만 (화면 경로·앱 문구 키·기능 이름). 입력값이 섞이지 않게 */
const NAME = /^[a-zA-Z0-9_.:/|-]{1,80}$/;
const VISIT = /^[a-z0-9]{8,32}$/;
/** 한 사람이 하루에 보낼 수 있는 기록 수 (실사용은 하루 수백~수천) */
export const OBSERVE_PER_USER_DAY = 20_000;

const Body = z.object({
  events: z.array(
    z.object({
      t: z.number(),
      v: z.string(),
      k: z.string(),
      n: z.string(),
      s: z.optional(z.string()),
      ms: z.optional(z.number()),
    }),
  ),
});

const kinds = new Set<string>(CLIENT_KINDS);

/**
 * 관찰 대상 사용 기록 (ADR-0015).
 * - POST /api/observe/events: 관찰 대상인 사람의 앱이 모은 기록을 보낸다. 대상이 아니면 저장하지 않는다
 * - 관리자: 관찰 켜기·끄기, 목록, 한 사람 요약, 내보내기
 */
export function observeRoutes(app: FastifyInstance, db: Db): void {
  const repo = observeRepo(db);
  const admin = { preHandler: requireAdmin(db) };
  let day = '';
  const used = new Map<string, number>();

  app.post(
    '/api/observe/events',
    {
      preHandler: requireUser(db),
      bodyLimit: 128 * 1024,
      config: { rateLimit: { max: 20, timeWindow: '1 minute' } },
    },
    async (req, reply) => {
      const userId = req.user!.userId;
      // 대상이 아니면 받지 않는다 → 앱은 모으기를 멈추고 쌓인 것을 버린다
      if (!repo.isObserved(userId)) return { ok: true, observed: false };
      const parsed = Body.safeParse(req.body);
      if (!parsed.success) return reply.code(400).send({ error: 'bad_request' });
      const today = statDate();
      if (day !== today) {
        day = today;
        used.clear();
      }
      const now = Date.now();
      const budget = OBSERVE_PER_USER_DAY - (used.get(userId) ?? 0);
      const rows: ObserveEvent[] = [];
      for (const e of parsed.data.events.slice(0, 500)) {
        if (rows.length >= budget) break;
        if (!(e.t > now - 8 * 86_400_000 && e.t < now + 5 * 60_000)) continue;
        if (!kinds.has(e.k) || !VISIT.test(e.v) || !NAME.test(e.n)) continue;
        if (e.s !== undefined && !NAME.test(e.s)) continue;
        const ms =
          e.ms === undefined ? null : Math.max(0, Math.min(Math.round(e.ms), 86_400_000)) || 0;
        rows.push({
          at: new Date(e.t).toISOString(),
          visit: e.v,
          kind: e.k,
          name: e.n,
          screen: e.s ?? null,
          ms,
          status: null,
        });
      }
      if (rows.length) repo.addMany(userId, rows);
      used.set(userId, (used.get(userId) ?? 0) + rows.length);
      return { ok: true, observed: true };
    },
  );

  app.post<{ Params: { id: string }; Body: { on?: unknown } }>(
    '/api/admin/users/:id/observe',
    admin,
    async (req, reply) => {
      if (typeof req.body?.on !== 'boolean') return reply.code(400).send({ error: 'bad_request' });
      if (!repo.setObserved(req.params.id, req.body.on))
        return reply.code(404).send({ error: 'not_found' });
      audit(db, req.user!.userId, req.body.on ? 'observe_on' : 'observe_off', req.params.id);
      return { ok: true };
    },
  );

  app.get('/api/admin/observe', admin, async (_req, reply) => {
    reply.header('cache-control', 'no-store');
    return { keepDays: OBSERVE_KEEP_DAYS, users: repo.listObserved() };
  });

  const daysOf = (raw?: string) =>
    Math.min(OBSERVE_KEEP_DAYS, Math.max(1, Number.parseInt(raw ?? '7', 10) || 7));

  app.get<{ Params: { id: string }; Querystring: { days?: string } }>(
    '/api/admin/observe/:id',
    admin,
    async (req, reply) => {
      const user = db
        .prepare('SELECT id, nickname, observed_at FROM users WHERE id = ?')
        .get(req.params.id) as
        { id: string; nickname: string; observed_at: string | null } | undefined;
      if (!user?.observed_at) return reply.code(404).send({ error: 'not_found' });
      reply.header('cache-control', 'no-store');
      return {
        user: { id: user.id, nickname: user.nickname, observedAt: user.observed_at },
        ...repo.report(user.id, daysOf(req.query.days)),
      };
    },
  );

  app.get<{ Params: { id: string }; Querystring: { days?: string } }>(
    '/api/admin/observe/:id/export',
    admin,
    async (req, reply) => {
      if (!repo.isObserved(req.params.id)) return reply.code(404).send({ error: 'not_found' });
      reply.header('cache-control', 'no-store');
      return { events: repo.exportEvents(req.params.id, daysOf(req.query.days)) };
    },
  );
}
