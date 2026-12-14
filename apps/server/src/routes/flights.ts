import { isAirportNowAirport } from '@trippocket/shared';
import type { FastifyInstance } from 'fastify';
import type { Config } from '../config';
import type { Db } from '../db/database';
import { requireUser } from '../auth/session';
import { lookupFlight } from '../services/flights';
import {
  ICN_DAYS_AFTER,
  ICN_DAYS_BEFORE,
  icnSide,
  KAC_AIRPORTS,
  kacGateCarousel,
  kacScheduleSide,
  kacSide,
  type AirportSide,
} from '../services/airportInfo';
import { airportNow } from '../services/airportNow';

/**
 * 한국공항공사 공항 한쪽: 오늘은 운항 검색(게이트), 다른 날은 운항 조회(시각·상태).
 * 어제~내일은 게이트·수하물 수취대를 더한다 — 이 부분이 실패해도 시각은 보여 준다
 */
async function kacInfo(
  key: string,
  flightNo: string,
  airport: string,
  day: string,
  io: 'dep' | 'arr',
  diff: number,
  log: { warn: (o: object, m: string) => void },
): Promise<AirportSide | null> {
  const base =
    diff === 0
      ? ((await kacSide(key, flightNo, airport, io).catch(() => null)) ??
        (await kacScheduleSide(key, flightNo, airport, day, io)))
      : await kacScheduleSide(key, flightNo, airport, day, io);
  if (!base?.scheduled || Math.abs(diff) > 1 || (base.gate && io === 'dep')) return base;
  try {
    const more = await kacGateCarousel(key, flightNo, airport, day, io, base.scheduled);
    return more ? { ...base, ...more, ...(base.gate ? { gate: base.gate } : {}) } : base;
  } catch (e) {
    log.warn({ err: String(e) }, 'kac gate failed');
    return base;
  }
}

/** 편명으로 항공편 불러오기 (로그인 필요, 사람당 분당 10회) — services/flights.ts (AviationStack + 한국공항공사) */
export function flightRoutes(app: FastifyInstance, config: Config, db: Db): void {
  app.get<{ Params: { flightNo: string } }>(
    '/api/flights/:flightNo',
    { preHandler: requireUser(db), config: { rateLimit: { max: 10, timeWindow: '1 minute' } } },
    async (req, reply) => {
      if (!config.AVIATIONSTACK_KEY && !config.DATA_GO_KR_KEY)
        return reply.code(503).send({ error: 'not_configured' });
      const flightNo = req.params.flightNo.replace(/\s+/g, '').toUpperCase();
      // 항공사 코드 2자(숫자 섞일 수 있음) + 편 번호 1~4자리
      if (!/^[A-Z0-9]{2}\d{1,4}[A-Z]?$/.test(flightNo))
        return reply.code(400).send({ error: 'bad_flight_no' });
      const info = await lookupFlight(
        { aviationstack: config.AVIATIONSTACK_KEY, kac: config.DATA_GO_KR_KEY },
        flightNo,
      );
      if (!info) return reply.code(404).send({ error: 'not_found' });
      return info;
    },
  );

  // 국내 공항 터미널·체크인 카운터·게이트·수하물 수취대 (공공데이터포털, 사용자 요청 2026-11-02).
  // 값은 바뀔 수 있어 저장하지 않는다 — 앱이 확인 시각과 함께 보여 주고 전날 다시 확인하라고 안내
  const cache = new Map<string, { exp: number; value: AirportSide | null }>();
  const kstToday = () => new Date(Date.now() + 9 * 3_600_000).toISOString().slice(0, 10);
  const dayDiff = (a: string, b: string) =>
    Math.round((Date.parse(a) - Date.parse(b)) / 86_400_000);
  app.get<{
    Params: { flightNo: string };
    Querystring: { date?: string; from?: string; to?: string; arrDate?: string };
  }>(
    '/api/flights/:flightNo/airport',
    { preHandler: requireUser(db), config: { rateLimit: { max: 20, timeWindow: '1 minute' } } },
    async (req, reply) => {
      const key = config.DATA_GO_KR_KEY;
      if (!key) return reply.code(503).send({ error: 'not_configured' });
      const flightNo = req.params.flightNo.replace(/\s+/g, '').toUpperCase();
      const { date = '', from = '', to = '' } = req.query;
      const arrDate = req.query.arrDate || date;
      const iata = /^[A-Z]{3}$/;
      if (
        !/^[A-Z0-9]{2}\d{1,4}[A-Z]?$/.test(flightNo) ||
        !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
        !/^\d{4}-\d{2}-\d{2}$/.test(arrDate) ||
        (from && !iata.test(from)) ||
        (to && !iata.test(to))
      )
        return reply.code(400).send({ error: 'bad_request' });
      const today = kstToday();
      /** 한쪽 공항: 인천·한국공항공사 모두 3일 전~6일 후. 범위 밖이면 언제부터 되는지 */
      const side = async (
        airport: string,
        day: string,
        io: 'dep' | 'arr',
      ): Promise<{ info?: AirportSide | null; from?: string } | null> => {
        const diff = dayDiff(day, today);
        const icn = airport === 'ICN';
        if (!icn && !KAC_AIRPORTS.has(airport)) return null;
        if (diff > ICN_DAYS_AFTER || diff < -ICN_DAYS_BEFORE)
          return {
            from: new Date(Date.parse(day) - ICN_DAYS_AFTER * 86_400_000)
              .toISOString()
              .slice(0, 10),
          };
        const k = `${airport}|${flightNo}|${day}|${io}`;
        const hit = cache.get(k);
        if (hit && hit.exp > Date.now()) return { info: hit.value };
        try {
          const info = icn
            ? await icnSide(key, flightNo, day, io)
            : await kacInfo(key, flightNo, airport, day, io, diff, req.log);
          cache.set(k, { exp: Date.now() + 10 * 60_000, value: info });
          if (cache.size > 300) cache.delete(cache.keys().next().value!);
          return { info };
        } catch (e) {
          req.log.warn({ err: String(e) }, 'airport info failed');
          return { info: null };
        }
      };
      const [dep, arr] = await Promise.all([
        from ? side(from, date, 'dep') : null,
        to ? side(to, arrDate, 'arr') : null,
      ]);
      reply.header('cache-control', 'no-store');
      return { checkedAt: new Date().toISOString(), dep, arr };
    },
  );

  // 출발 날 공항 지금 정보 (docs/33 §2.1 K1, 실험실 airportNow, 2026-12-12): 인천 출국장 대기·편명별 카운터,
  // 한국공항공사 소요시간·혼잡도. 공항 코드와 편명만 받는다. 값은 서버가 2~10분만 보관
  app.get<{ Querystring: { airport?: string; flight?: string } }>(
    '/api/flights/airport-now',
    { preHandler: requireUser(db), config: { rateLimit: { max: 20, timeWindow: '1 minute' } } },
    async (req, reply) => {
      const key = config.DATA_GO_KR_KEY;
      const airport = (req.query.airport ?? '').toUpperCase();
      const flight = req.query.flight?.replace(/\s+/g, '').toUpperCase() || undefined;
      if (!isAirportNowAirport(airport) || (flight && !/^[A-Z0-9]{2}\d{1,4}[A-Z]?$/.test(flight)))
        return reply.code(400).send({ error: 'bad_request' });
      if (!key) return reply.code(503).send({ error: 'not_configured' });
      try {
        const now = await airportNow(key, airport, flight);
        reply.header('cache-control', 'no-store');
        return now;
      } catch (e) {
        req.log.warn({ err: String(e) }, 'airport now failed');
        return reply.code(503).send({ error: 'unavailable' });
      }
    },
  );
}
