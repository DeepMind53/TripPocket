import type { FastifyInstance } from 'fastify';
import type { Db } from '../db/database';
import { requireUser } from '../auth/session';
import { audit } from './auth';
import { requireAdmin } from './admin';
import { MESSAGE_MAX, messagesRepo } from '../repositories/messagesRepo';

/** 글: 앞뒤 공백을 빼고 1~500자 */
function text(body: unknown): string | null {
  const v = (body as { body?: unknown } | null)?.body;
  if (typeof v !== 'string') return null;
  const s = v.trim();
  return s.length > 0 && s.length <= MESSAGE_MAX ? s : null;
}

/**
 * 관리자 메시지 (사용자 요청 2026-12-12): 사용자 관리에서 한 사람에게 보내고,
 * 받은 사람은 앱을 열 때 창으로 본다. 답장은 메시지마다 한 번. 90일 보관
 */
export function messageRoutes(app: FastifyInstance, db: Db): void {
  const repo = messagesRepo(db);
  const admin = { preHandler: requireAdmin(db) };
  const auth = { preHandler: requireUser(db) };

  app.get<{ Params: { id: string } }>(
    '/api/admin/users/:id/messages',
    admin,
    async (req, reply) => {
      if (!repo.userExists(req.params.id)) return reply.code(404).send({ error: 'not_found' });
      return { messages: repo.listFor(req.params.id) };
    },
  );

  app.post<{ Params: { id: string } }>(
    '/api/admin/users/:id/messages',
    { ...admin, config: { rateLimit: { max: 30, timeWindow: '1 minute' } } },
    async (req, reply) => {
      const body = text(req.body);
      if (!body) return reply.code(400).send({ error: 'bad_request' });
      if (req.params.id === req.user!.userId) return reply.code(400).send({ error: 'self' });
      if (!repo.userExists(req.params.id)) return reply.code(404).send({ error: 'not_found' });
      const message = repo.send(req.params.id, body);
      audit(db, req.user!.userId, 'message_sent', req.params.id);
      return { message };
    },
  );

  // 받은 사람: 아직 확인하지 않은 것만 (확인·답장은 내 메시지만)
  app.get('/api/me/messages', auth, async (req) => ({
    messages: repo.unread(req.user!.userId).map(({ id, body, createdAt }) => ({
      id,
      body,
      createdAt,
    })),
  }));

  app.post<{ Params: { id: string } }>('/api/me/messages/:id/read', auth, async (req, reply) => {
    if (!repo.markRead(req.user!.userId, req.params.id))
      return reply.code(404).send({ error: 'not_found' });
    return { ok: true };
  });

  app.post<{ Params: { id: string } }>(
    '/api/me/messages/:id/reply',
    { ...auth, config: { rateLimit: { max: 10, timeWindow: '1 minute' } } },
    async (req, reply) => {
      const body = text(req.body);
      if (!body) return reply.code(400).send({ error: 'bad_request' });
      const r = repo.reply(req.user!.userId, req.params.id, body);
      if (r === 'not_found') return reply.code(404).send({ error: 'not_found' });
      if (r === 'already') return reply.code(409).send({ error: 'already' });
      return { ok: true };
    },
  );
}
