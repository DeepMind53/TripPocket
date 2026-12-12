import { KR_SIGUNGU } from '@trippocket/shared';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import type { Config } from '../config';
import type { Db } from '../db/database';
import { requireUser } from '../auth/session';
import { ApiPaused } from '../services/apiUsage';
import { beachKr } from '../services/beachKr';
import { crowdKr } from '../services/crowdKr';
import { airportBus, BUS_AIRPORTS } from '../services/airportBus';

/** 표에 있는 시군구 코드만 (아무 숫자로 외부 호출을 늘리지 못하게) */
const SIGUNGU = new Set(KR_SIGUNGU.split('\n').map((l) => l.slice(0, 5)));

/**
 * 국내 공공데이터 (실험실, 2026-12-12) — 로그인 필요. 여행 데이터가 아니라 공공 정보라 여행 멤버십은 묻지 않는다.
 * 받는 값은 공공 코드(해수욕장 번호·시군구 코드·공항 코드)·날짜뿐 — 좌표·장소 이름·사용자 정보 없음
 */
export function krInfoRoutes(app: FastifyInstance, config: Config, db: Db): void {
  const user = {
    preHandler: requireUser(db),
    config: { rateLimit: { max: 60, timeWindow: '1 minute' } },
  };
  /** 외부 API 실패·중지·키 없음 → 503 (앱은 그 칸만 비움) */
  const unavailable = (req: FastifyRequest, reply: FastifyReply, err: unknown) => {
    if (!(err instanceof ApiPaused)) req.log.warn({ err: String(err) }, 'kr info api failed');
    return reply.code(503).send({ error: 'unavailable' });
  };
  const key = config.DATA_GO_KR_KEY;

  // 기상청 해수욕장 날씨: 번호(1~999)·날짜
  app.get<{ Querystring: { num?: string; date?: string } }>(
    '/api/info/beach-kr',
    user,
    async (req, reply) => {
      const num = Number(req.query.num);
      const date = req.query.date ?? '';
      if (!Number.isInteger(num) || num < 1 || num > 999 || !/^\d{4}-\d{2}-\d{2}$/.test(date))
        return reply.code(400).send({ error: 'bad_request' });
      if (!key) return reply.code(503).send({ error: 'unavailable' });
      try {
        return { beach: await beachKr(num, date, key) };
      } catch (err) {
        return unavailable(req, reply, err);
      }
    },
  );

  // 한국관광공사 관광지 집중률 예측: 시군구 코드 → 그 시군구 관광지 × 30일
  app.get<{ Querystring: { signgu?: string } }>('/api/info/crowd-kr', user, async (req, reply) => {
    const signgu = req.query.signgu ?? '';
    if (!SIGUNGU.has(signgu)) return reply.code(400).send({ error: 'bad_request' });
    if (!key) return reply.code(503).send({ error: 'unavailable' });
    try {
      return { crowd: await crowdKr(signgu, key) };
    } catch (err) {
      return unavailable(req, reply, err);
    }
  });

  // 공항 버스 노선: 국내 공항 코드 (인천 + 한국공항공사 14곳)
  app.get<{ Params: { iata: string } }>('/api/info/airport-bus/:iata', user, async (req, reply) => {
    const iata = req.params.iata.toUpperCase();
    if (!BUS_AIRPORTS.includes(iata)) return reply.code(400).send({ error: 'bad_request' });
    if (!key) return reply.code(503).send({ error: 'unavailable' });
    try {
      return { routes: await airportBus(iata, key) };
    } catch (err) {
      return unavailable(req, reply, err);
    }
  });
}
