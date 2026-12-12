import type { FastifyInstance } from 'fastify';
import type { Config } from '../config';
import type { Db } from '../db/database';
import { requireUser } from '../auth/session';
import { ferryDay, lookupTrainRun, matchFerry } from '../services/transportStatus';

/**
 * 국내 교통 운행 상태 (로그인 필요, 실험실 "열차 운행 정보"·"여객선 운항 상태") — services/transportStatus.ts.
 * 여행 자료를 읽지 않고 요청에 실린 값만 쓰므로 여행 멤버 확인은 없다 (항공편 조회와 같음)
 */
export function transportRoutes(app: FastifyInstance, config: Config, db: Db): void {
  const kstDay = (offsetDays = 0) =>
    new Date(Date.now() + 9 * 3_600_000 + offsetDays * 86_400_000).toISOString().slice(0, 10);
  const isDate = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s));

  // 열차 번호 + 날짜 → 코레일 계획·운행 기록. 사흘 전 ~ 40일 뒤만
  app.get<{ Params: { no: string }; Querystring: { date?: string } }>(
    '/api/transport/train/:no',
    { preHandler: requireUser(db), config: { rateLimit: { max: 30, timeWindow: '1 minute' } } },
    async (req, reply) => {
      const key = config.DATA_GO_KR_KEY;
      if (!key) return reply.code(503).send({ error: 'not_configured' });
      const { no } = req.params;
      const date = req.query.date ?? '';
      if (!/^\d{1,5}$/.test(no) || !Number(no) || !isDate(date))
        return reply.code(400).send({ error: 'bad_request' });
      reply.header('cache-control', 'no-store');
      if (date < kstDay(-3) || date > kstDay(40)) return { run: null };
      try {
        return {
          run: await lookupTrainRun(key, date, no, kstDay()),
          checkedAt: new Date().toISOString(),
        };
      } catch (e) {
        req.log.warn({ err: String(e) }, 'train run failed');
        return reply.code(502).send({ error: 'upstream' });
      }
    },
  );

  // 오늘(한국) 여객선 운항 상태 — 예약·일정 글(q)과 맞는 운항만. q는 서버에서만 쓰고 밖으로 보내지 않는다
  app.get<{ Querystring: { date?: string; q?: string; time?: string } }>(
    '/api/transport/ferry',
    { preHandler: requireUser(db), config: { rateLimit: { max: 30, timeWindow: '1 minute' } } },
    async (req, reply) => {
      const key = config.DATA_GO_KR_KEY;
      if (!key) return reply.code(503).send({ error: 'not_configured' });
      const { date = '', q = '', time } = req.query;
      if (!isDate(date) || !q.trim() || q.length > 300 || (time && !/^\d{2}:\d{2}$/.test(time)))
        return reply.code(400).send({ error: 'bad_request' });
      reply.header('cache-control', 'no-store');
      if (date !== kstDay()) return { sailings: [] };
      try {
        return {
          sailings: matchFerry(await ferryDay(key, date), q, time),
          checkedAt: new Date().toISOString(),
        };
      } catch (e) {
        req.log.warn({ err: String(e) }, 'ferry status failed');
        return reply.code(502).send({ error: 'upstream' });
      }
    },
  );
}
