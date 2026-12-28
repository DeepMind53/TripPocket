import { flightPointTimeZone } from '@trippocket/shared';
import type { Db } from '../db/database';
import { airlabsStatus, type FlightStatus } from './publicInfo';
import type { PlannedPush } from './pushScheduler';

/**
 * 항공편 변경 알림 (docs/35 B9, 2026-12-05): 출발 6시간 전부터 출발까지, 30분마다(스케줄러) 그 편 상태를 보고
 * 지연(15분 이상 늘어남)·게이트 변경·결항만 알린다. 처음 본 상태는 기억만 (이미 늦어진 편이면 그 지연은 알림).
 * 같은 편을 여러 사람이 예약했어도 조회는 한 번 (airlabsStatus 10분 캐시). AirLabs 사용량은 guardApi가 95%에서 멈춘다
 */
const WINDOW_MIN = 6 * 60;
const DELAY_STEP = 15;

interface Watch {
  status: string;
  delay: number;
  gate: string | null;
}

/** 그 시간대의 "YYYY-MM-DD HH:mm" */
const localNow = (tz: string, now: Date) => {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat('en-CA', {
      timeZone: tz,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    })
      .formatToParts(now)
      .map((x) => [x.type, x.value]),
  );
  return `${p.year}-${p.month}-${p.day} ${p.hour}:${p.minute}`;
};
const toMin = (ymdhm: string) =>
  Date.UTC(+ymdhm.slice(0, 4), +ymdhm.slice(5, 7) - 1, +ymdhm.slice(8, 10)) / 60_000 +
  +ymdhm.slice(11, 13) * 60 +
  +ymdhm.slice(14, 16);

/** 상태 변화 → 알림 문구. 지연과 게이트가 함께 바뀌면 둘 다 (순수 함수, 테스트용으로 내보냄) */
export function flightChanges(
  flightNo: string,
  prev: Watch | undefined,
  cur: FlightStatus,
): { title: string; body: string; kind: 'cancel' | 'delay' | 'gate' }[] {
  const delay = cur.depDelay ?? 0;
  if (cur.status === 'cancelled' && prev?.status !== 'cancelled')
    return [{ kind: 'cancel', title: `${flightNo} 결항`, body: '항공사 안내를 확인하세요' }];
  const out: ReturnType<typeof flightChanges> = [];
  if (delay >= DELAY_STEP && delay - (prev?.delay ?? 0) >= DELAY_STEP)
    out.push({
      kind: 'delay',
      title: `${flightNo} ${delay}분 지연`,
      body:
        cur.depTime && cur.depEstimated
          ? `${cur.depTime.slice(11, 16)} → ${cur.depEstimated.slice(11, 16)}`
          : '항공사 안내를 확인하세요',
    });
  if (prev?.gate && cur.depGate && prev.gate !== cur.depGate)
    out.push({
      kind: 'gate',
      title: `${flightNo} 게이트 변경`,
      body: `${prev.gate} → ${cur.depGate}`,
    });
  return out;
}

export async function planFlightPushes(db: Db, key: string, now: Date): Promise<PlannedPush[]> {
  const rows = db
    .prepare(
      `SELECT DISTINCT s.user_id, b.id AS booking_id, b.data_json AS booking, t.data_json AS trip
       FROM push_subscriptions s
       JOIN trip_members m ON m.user_id = s.user_id
       JOIN records b ON b.table_name = 'bookings' AND b.trip_id = m.trip_id AND b.deleted_at IS NULL
         AND json_extract(b.data_json, '$.kind') = 'flight'
         AND json_extract(b.data_json, '$.details.flightNo') IS NOT NULL
       JOIN records t ON t.table_name = 'trips' AND t.id = m.trip_id AND t.deleted_at IS NULL`,
    )
    .all() as { user_id: string; booking_id: string; booking: string; trip: string }[];
  const out: PlannedPush[] = [];
  for (const row of rows) {
    const b = JSON.parse(row.booking) as {
      start: { date: string; time?: string; place?: string; timezone?: string };
      details: { flightNo: string };
    };
    const trip = JSON.parse(row.trip) as { id: string; timezone: string };
    if (!b.start.time) continue;
    let left: number;
    try {
      left =
        toMin(`${b.start.date} ${b.start.time}`) -
        toMin(localNow(flightPointTimeZone(b.start, trip.timezone), now));
    } catch {
      continue;
    }
    if (left < 0 || left > WINDOW_MIN) continue;
    const flightNo = b.details.flightNo.replace(/\s+/g, '').toUpperCase();
    const cur = await airlabsStatus(flightNo, key).catch(() => null);
    if (!cur) continue;
    const prev = db
      .prepare('SELECT status, delay, gate FROM flight_watch WHERE user_id = ? AND booking_id = ?')
      .get(row.user_id, row.booking_id) as Watch | undefined;
    const changes = flightChanges(flightNo, prev, cur);
    // 지연은 '마지막으로 알린 값'을 기억한다 — 10분씩 늘어도 15분이 쌓이면 알리고, 줄면 따라 내린다 (2026-12-28)
    const delay = cur.depDelay ?? 0;
    const known = changes.some((c) => c.kind === 'delay')
      ? delay
      : Math.min(prev?.delay ?? 0, delay);
    db.prepare(
      `INSERT INTO flight_watch (user_id, booking_id, status, delay, gate, updated_at) VALUES (?, ?, ?, ?, ?, ?)
       ON CONFLICT (user_id, booking_id) DO UPDATE SET status = excluded.status, delay = excluded.delay,
         gate = COALESCE(excluded.gate, flight_watch.gate), updated_at = excluded.updated_at`,
    ).run(row.user_id, row.booking_id, cur.status, known, cur.depGate || null, now.toISOString());
    for (const { kind, title, body } of changes)
      out.push({
        userId: row.user_id,
        kind: 'flight',
        // 게이트는 몇 번이고 바뀐다 (1→2→1→2) — 바뀔 때마다 알리도록 시각까지
        key: `flight:${row.booking_id}:${title}${kind === 'gate' ? `:${now.toISOString()}` : ''}`,
        msg: { title, body, url: `/trips/${trip.id}/bookings` },
      });
  }
  return out;
}
