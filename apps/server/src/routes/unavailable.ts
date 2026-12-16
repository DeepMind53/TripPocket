import type { FastifyReply, FastifyRequest } from 'fastify';
import { ApiPaused } from '../services/apiUsage';

/** 외부 API 실패 → 503 unavailable. 관리자가 멈춘 API(ApiPaused)는 로그에 남기지 않는다 */
export function unavailable(label: string) {
  return (req: FastifyRequest, reply: FastifyReply, err: unknown) => {
    if (!(err instanceof ApiPaused)) req.log.warn({ err: String(err) }, `${label} api failed`);
    return reply.code(503).send({ error: 'unavailable' });
  };
}
