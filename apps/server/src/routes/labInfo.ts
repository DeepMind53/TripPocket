import { todayIn } from '@trippocket/shared';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import * as z from 'zod/mini';
import type { Config } from '../config';
import type { Db } from '../db/database';
import { requireUser } from '../auth/session';
import { ApiPaused } from '../services/apiUsage';
import { airportParking, isParkingAirport } from '../services/airportParking';
import { heatJp } from '../services/heatJp';
import { hkBusNear } from '../services/hkBus';
import { npsAlerts } from '../services/npsAlerts';
import { usAirportDelays } from '../services/usAirports';
import { fxTrend, tourNear, wikiNear } from '../services/labMore';

const Point = z.object({
  lat: z.number().check(z.gte(-90), z.lte(90)),
  lng: z.number().check(z.gte(-180), z.lte(180)),
});
const Points = z.object({ points: z.array(Point).check(z.minLength(1), z.maxLength(30)) });

/**
 * 실험실 공개 정보 (2026-12-14) — 로그인 필요. 여행 데이터가 아니라 공공 정보라 여행 멤버십은 묻지 않는다.
 * 좌표는 여행지·일정 장소(사용자 현재 위치 아님)이고 주소에 남지 않게 본문(POST)으로만 받는다. 서버는 거리 계산에만 쓰고 저장·기록하지 않는다
 */
export function labInfoRoutes(app: FastifyInstance, config: Config, db: Db): void {
  const user = {
    preHandler: requireUser(db),
    config: { rateLimit: { max: 60, timeWindow: '1 minute' } },
  };
  /** 외부 API 실패·중지·키 없음 → 503 (앱은 그 칸만 비움) */
  const unavailable = (req: FastifyRequest, reply: FastifyReply, err: unknown) => {
    if (!(err instanceof ApiPaused)) req.log.warn({ err: String(err) }, 'lab info api failed');
    return reply.code(503).send({ error: 'unavailable' });
  };

  // 일본 더위 지수 — 여행지 좌표 하나
  app.post('/api/labs/heat-jp', user, async (req, reply) => {
    const at = Point.safeParse(req.body);
    if (!at.success) return reply.code(400).send({ error: 'bad_request' });
    try {
      return { heat: await heatJp(at.data, todayIn('Asia/Tokyo')) };
    } catch (err) {
      return unavailable(req, reply, err);
    }
  });

  // 미국 공항 지연·지상 정지 — 전체 목록 (앱이 예약한 공항으로 거른다)
  app.get('/api/labs/us-airports', user, async (req, reply) => {
    try {
      return { delays: await usAirportDelays() };
    } catch (err) {
      return unavailable(req, reply, err);
    }
  });

  // 국내 공항 주차장 — 공항 코드만
  app.get<{ Params: { airport: string } }>(
    '/api/labs/parking/:airport',
    user,
    async (req, reply) => {
      const airport = req.params.airport;
      if (!isParkingAirport(airport)) return reply.code(400).send({ error: 'bad_request' });
      if (!config.DATA_GO_KR_KEY) return reply.code(503).send({ error: 'unavailable' });
      try {
        return { lots: await airportParking(airport, config.DATA_GO_KR_KEY) };
      } catch (err) {
        return unavailable(req, reply, err);
      }
    },
  );

  // 미국 국립공원 알림 — 여행지·일정 장소 좌표 (최대 30곳)
  app.post('/api/labs/nps', user, async (req, reply) => {
    const body = Points.safeParse(req.body);
    if (!body.success) return reply.code(400).send({ error: 'bad_request' });
    if (!config.NPS_API_KEY) return reply.code(503).send({ error: 'unavailable' });
    try {
      return { alerts: await npsAlerts(body.data.points, config.NPS_API_KEY) };
    } catch (err) {
      return unavailable(req, reply, err);
    }
  });

  // 홍콩 버스 도착 — 일정 장소 좌표 하나
  app.post('/api/labs/hk-bus', user, async (req, reply) => {
    const at = Point.safeParse(req.body);
    if (!at.success) return reply.code(400).send({ error: 'bad_request' });
    try {
      return { eta: await hkBusNear(at.data) };
    } catch (err) {
      return unavailable(req, reply, err);
    }
  });

  // 국내 일정 장소 근처 관광지·음식점 (관광공사) — 장소 좌표 하나
  app.post('/api/labs/tour-near', user, async (req, reply) => {
    const at = Point.safeParse(req.body);
    if (!at.success) return reply.code(400).send({ error: 'bad_request' });
    if (!config.DATA_GO_KR_KEY) return reply.code(503).send({ error: 'unavailable' });
    try {
      return { picks: await tourNear(at.data, config.DATA_GO_KR_KEY) };
    } catch (err) {
      return unavailable(req, reply, err);
    }
  });

  // 해외 일정 장소 근처 위키백과 명소 — 장소 좌표 하나
  app.post('/api/labs/wiki-near', user, async (req, reply) => {
    const at = Point.safeParse(req.body);
    if (!at.success) return reply.code(400).send({ error: 'bad_request' });
    try {
      return { picks: await wikiNear(at.data) };
    } catch (err) {
      return unavailable(req, reply, err);
    }
  });

  // 환율 2주 흐름 — 서버에 쌓인 고시 환율 (외부 호출 없음)
  app.get<{ Params: { currency: string } }>(
    '/api/labs/fx-trend/:currency',
    user,
    async (req, reply) => {
      const cur = req.params.currency;
      if (!/^[A-Z]{3}$/.test(cur)) return reply.code(400).send({ error: 'bad_request' });
      return { days: fxTrend(db, cur) };
    },
  );
}
