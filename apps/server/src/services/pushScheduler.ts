import {
  daysUntil,
  essentialKey,
  essentialsFor,
  isFlightArrival,
  todayIn,
  type ItineraryItem,
} from '@trippocket/shared';
import type { Db } from '../db/database';
import { markAlertsSent, planAlertPushes } from './alertPush';
import type { NationalKeys } from './nationalAlerts';
import { sendPush, type PushMessage, type PushKind } from './push';
import { pushLeaveRepo } from '../repositories/pushLeaveRepo';
import { planFlightPushes } from './flightPush';

interface TripData {
  id: string;
  title: string;
  startDate: string;
  endDate: string;
  timezone: string;
  destinations?: { countryCode?: string }[];
}
interface ItemData extends Pick<ItineraryItem, 'kind' | 'transport' | 'bookingId' | 'place'> {
  id: string;
  date: string | null;
  title: string;
  startTime?: string;
  done?: boolean;
}

/** 그 시간대의 지금 "HH:mm" */
const hhmmIn = (tz: string, now: Date) =>
  new Intl.DateTimeFormat('en-GB', {
    timeZone: tz,
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).format(now);
const minutes = (hm: string) => Number(hm.slice(0, 2)) * 60 + Number(hm.slice(3, 5));

export interface PlannedPush {
  userId: string;
  kind: PushKind;
  key: string;
  msg: PushMessage;
}

/**
 * 지금 보낼 알림 계산 (순수 함수에 가깝게 — DB 읽기만). 5분마다 불린다 (docs/20 G1)
 * - 출발 하루 전 (현지 09시 이후)
 * - 입국신고를 낼 수 있게 된 날 (필수 항목 fromDaysBefore, 현지 09시 이후, 아직 체크 안 함) + 출발 전날 한 번 더 (docs/35 B3)
 * - 일정 시작 30분 전 (오늘, 시작 시각 있는 일정, 안 다녀온 것)
 * - 나갈 시각 (ADR-0013): 앱이 보낸 "HH:mm"이 되면(10분 안) — 그 일정은 30분 전 알림 대신 이것만
 * 같은 알림은 push_sent로 한 번만
 */
export function planPushes(db: Db, now: Date): PlannedPush[] {
  const users = db.prepare('SELECT DISTINCT user_id FROM push_subscriptions').all() as {
    user_id: string;
  }[];
  const out: PlannedPush[] = [];
  for (const { user_id: userId } of users) {
    const trips = (
      db
        .prepare(
          `SELECT r.data_json FROM records r JOIN trip_members m ON m.trip_id = r.id
           WHERE r.table_name = 'trips' AND r.deleted_at IS NULL AND m.user_id = ?`,
        )
        .all(userId) as { data_json: string }[]
    ).map((r) => JSON.parse(r.data_json) as TripData);
    for (const trip of trips) {
      let today: string;
      let local: string;
      try {
        today = todayIn(trip.timezone, now);
        local = hhmmIn(trip.timezone, now);
      } catch {
        continue;
      }
      if (today > trip.endDate) continue;
      const left = daysUntil(trip.startDate, today);
      const base = `/trips/${trip.id}`;

      if (left === 1 && local >= '09:00')
        out.push({
          userId,
          kind: 'departure',
          key: `dep:${trip.id}:${trip.startDate}`,
          msg: {
            title: `내일 ${trip.title} 출발이에요 ✈️`,
            body: '필수 항목을 한 번 더 확인하세요',
            url: `${base}/essentials`,
          },
        });

      if (left >= 0 && local >= '09:00') {
        const checked = new Set(
          (
            db
              .prepare(
                `SELECT data_json FROM records WHERE table_name = 'checklistItems' AND trip_id = ? AND owner_user_id = ? AND deleted_at IS NULL`,
              )
              .all(trip.id, userId) as { data_json: string }[]
          )
            .map((r) => JSON.parse(r.data_json) as { list: string; text: string; checked: boolean })
            .filter((c) => c.list === 'essentials' && c.checked)
            .map((c) => c.text),
        );
        const codes = [
          ...new Set(
            (trip.destinations ?? []).flatMap((d) => (d.countryCode ? [d.countryCode] : [])),
          ),
        ];
        for (const code of codes) {
          const data = essentialsFor(code);
          for (const item of data?.items ?? []) {
            if (item.fromDaysBefore === undefined || left > item.fromDaysBefore) continue;
            if (checked.has(essentialKey(code, item.id))) continue;
            const msg = {
              title: `${item.title} 할 때예요`,
              body: left === 0 ? '오늘 출발' : `출발 ${left}일 전`,
              url: `${base}/essentials`,
            };
            out.push({ userId, kind: 'entry', key: `entry:${trip.id}:${code}:${item.id}`, msg });
            // 출발 전날에도 아직이면 한 번 더 (첫 알림이 그 전날이었던 항목만, docs/35 B3)
            if (left === 1 && item.fromDaysBefore > 1)
              out.push({
                userId,
                kind: 'entry',
                key: `entry-last:${trip.id}:${code}:${item.id}`,
                msg,
              });
          }
        }
      }

      // 여행 마지막 날 저녁: 내일 서버에서 정리될 일행 문서 중 아직 기기에 안 받은 것 (docs/35 B10)
      if (today === trip.endDate && local >= '18:00') {
        const n = (
          db
            .prepare(
              `SELECT COUNT(*) AS n FROM attachments a
               WHERE a.trip_id = ? AND a.owner_user_id != ?
                 AND NOT EXISTS (SELECT 1 FROM attachment_received x WHERE x.user_id = ? AND x.attachment_id = a.id)`,
            )
            .get(trip.id, userId, userId) as { n: number }
        ).n;
        if (n > 0)
          out.push({
            userId,
            kind: 'docs',
            key: `docs:${trip.id}:${trip.endDate}`,
            msg: {
              title: `${trip.title} 문서 ${n}개, 내일 정리돼요`,
              body: '열어서 받아 두세요',
              url: `${base}/bookings`,
            },
          });
      }

      if (today >= trip.startDate) {
        const items = (
          db
            .prepare(
              `SELECT data_json FROM records WHERE table_name = 'items' AND trip_id = ? AND deleted_at IS NULL`,
            )
            .all(trip.id) as { data_json: string }[]
        ).map((r) => JSON.parse(r.data_json) as ItemData);
        // 다녀옴은 사람마다 따로 (내 기록 itemMarks, 2026-11-25) — 이 사람이 다녀온 일정은 알리지 않는다
        const doneByMe = new Set(
          (
            db
              .prepare(
                `SELECT json_extract(data_json, '$.itemId') AS item FROM records
                 WHERE table_name = 'itemMarks' AND trip_id = ? AND owner_user_id = ? AND deleted_at IS NULL
                   AND json_extract(data_json, '$.done') = 1`,
              )
              .all(trip.id, userId) as { item: string }[]
          ).map((m) => m.item),
        );
        const leaves = new Map(
          pushLeaveRepo(db)
            .forTripDay(userId, trip.id, today)
            .map((l) => [l.itemId, l.leaveAt]),
        );
        for (const it of items) {
          if (it.date !== today || !it.startTime || it.done || doneByMe.has(it.id)) continue;
          // 비행기로 가는 도착 공항은 알리지 않는다 (2026-12-29 사용자 요청)
          if (isFlightArrival(it, items)) continue;
          const leaveAt = leaves.get(it.id);
          if (leaveAt) {
            const late = minutes(local) - minutes(leaveAt);
            if (late >= 0 && late <= 10 && it.startTime > local)
              out.push({
                userId,
                kind: 'itemSoon',
                key: `leave:${it.id}:${today}`,
                msg: {
                  title: `지금 나가면 ${it.startTime} ${it.title}에 맞춰요`,
                  body: `${leaveAt}에 나가기로 했어요`,
                  url: `${base}/go`,
                },
              });
            continue;
          }
          const diff = minutes(it.startTime) - minutes(local);
          if (diff < 0 || diff > 30) continue;
          out.push({
            userId,
            kind: 'itemSoon',
            key: `soon:${it.id}:${today}`,
            msg: {
              title: `${it.startTime} ${it.title}`,
              body: `${diff}분 뒤에 시작해요`,
              url: `${base}/plan`,
            },
          });
        }
      }
    }
  }
  return out;
}

/** 5분마다 계산해 보낸다 (여행지 특보는 30분마다). 반환값으로 멈춤 */
export function schedulePushes(
  db: Db,
  log: (m: string) => void,
  alertKeys: NationalKeys = {},
  /** 항공편 변경 알림 (docs/35 B9) — 키가 없으면 하지 않는다 */
  airlabsKey?: string,
): () => void {
  let n = 0;
  let running = false;
  const tick = async () => {
    // 지난 회차가 아직 돌고 있으면(느린 외부 API) 이번 회차는 건너뛴다
    if (running) return;
    running = true;
    try {
      for (const p of planPushes(db, new Date()))
        await sendPush(db, p.userId, p.kind, p.msg, p.key);
      if (n++ % 6 === 0) {
        const now = new Date();
        for (const p of await planAlertPushes(db, alertKeys, now))
          if ((await sendPush(db, p.userId, p.kind, p.msg, p.key)) > 0) markAlertsSent(db, p, now);
        // 항공편 변경: 30분마다 (출발 6시간 전부터)
        if (airlabsKey)
          for (const p of await planFlightPushes(db, airlabsKey, now))
            await sendPush(db, p.userId, p.kind, p.msg, p.key);
      }
      // 이틀 넘게 지난 나갈 시각 정리 (여행지 시간대 차이 여유)
      pushLeaveRepo(db).prune(new Date(Date.now() - 2 * 86_400_000).toISOString().slice(0, 10));
      // 30일 지난 발송 기록 정리
      db.prepare('DELETE FROM push_sent WHERE sent_at < ?').run(
        new Date(Date.now() - 30 * 86_400_000).toISOString(),
      );
    } catch (e) {
      log(`알림 보내기 실패: ${String(e)}`);
    } finally {
      running = false;
    }
  };
  const id = setInterval(() => void tick(), 5 * 60_000);
  id.unref();
  void tick();
  return () => clearInterval(id);
}
