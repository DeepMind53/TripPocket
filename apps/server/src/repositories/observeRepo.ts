import type { Db } from '../db/database';

/**
 * 관찰 대상 사용 기록 (ADR-0015): 관리자가 [관찰]을 켠 사람만 사람별로 남긴다.
 * - 앱에서: 접속(열기·숨김·머문 시간)·화면·시트·누른 버튼(앱 문구 키)·기능 사용·화면 오류
 * - 서버에서: API 경로 패턴(값 없음)·결과 코드·걸린 시간
 * 위치·입력 내용·검색어·장소 이름·IP는 넣지 않는다. 90일 보관, 관찰을 끄거나 탈퇴하면 지운다
 */
export const OBSERVE_KEEP_DAYS = 90;
/** 앱이 보내는 기록 종류 */
export const CLIENT_KINDS = [
  'open',
  'show',
  'hide',
  'span',
  'screen',
  'sheet',
  'tap',
  'use',
  'error',
  'online',
  'offline',
] as const;
export type ClientKind = (typeof CLIENT_KINDS)[number];

export interface ObserveEvent {
  at: string;
  visit: string | null;
  kind: string;
  name: string;
  screen: string | null;
  ms: number | null;
  status: number | null;
}

interface Row {
  name: string;
  n: number;
}

/** 한국 시각 (날짜·시) */
const kst = (iso: string) => new Date(Date.parse(iso) + 9 * 3_600_000).toISOString();
const daysAgoIso = (n: number, now = Date.now()) => new Date(now - n * 86_400_000).toISOString();

/** 특이 행동 기준 (관리자 화면에 이유와 함께 보여 준다) */
export const FLAG_RULES = {
  /** 한도(429)에 걸린 횟수 */
  limit: 3,
  /** 1분 안에 보낸 API 요청 수 */
  burst: 60,
  /** 실패(4xx, 로그인·한도 제외) 횟수와 비율 */
  errors: 20,
  errorRatio: 0.2,
  /** 새벽(01~05시) 활동 비율과 최소 횟수 */
  night: 0.3,
  nightMin: 20,
  /** 동시에 로그인한 기기 수 */
  devices: 4,
} as const;

export function observeRepo(db: Db) {
  const insert = db.prepare(
    'INSERT INTO observe_events (user_id, at, visit, kind, name, screen, ms, status) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
  );
  const observedStmt = db.prepare('SELECT observed_at FROM users WHERE id = ?');
  let prunedOn = '';

  function prune(): void {
    const today = new Date().toISOString().slice(0, 10);
    if (prunedOn === today) return;
    prunedOn = today;
    db.prepare('DELETE FROM observe_events WHERE at < ?').run(daysAgoIso(OBSERVE_KEEP_DAYS));
  }

  function isObserved(userId: string): boolean {
    const row = observedStmt.get(userId) as { observed_at: string | null } | undefined;
    return !!row?.observed_at;
  }

  /** 관찰 켜기·끄기. 끄면 모은 기록도 지운다. 없는 사람이면 false */
  function setObserved(userId: string, on: boolean): boolean {
    const res = on
      ? db
          .prepare('UPDATE users SET observed_at = COALESCE(observed_at, ?) WHERE id = ?')
          .run(new Date().toISOString(), userId)
      : db.prepare('UPDATE users SET observed_at = NULL WHERE id = ?').run(userId);
    if (Number(res.changes) === 0) return false;
    if (!on) db.prepare('DELETE FROM observe_events WHERE user_id = ?').run(userId);
    return true;
  }

  function addMany(userId: string, events: ObserveEvent[]): void {
    db.exec('BEGIN');
    try {
      for (const e of events)
        insert.run(userId, e.at, e.visit, e.kind, e.name, e.screen, e.ms, e.status);
      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }
    prune();
  }

  /** 서버 요청 한 번 (관찰 대상일 때만 부른다) */
  function addApi(userId: string, route: string, status: number, ms: number): void {
    insert.run(
      userId,
      new Date().toISOString(),
      null,
      'api',
      route.slice(0, 80),
      null,
      Math.round(ms),
      status,
    );
    prune();
  }

  /** 관찰 중인 사람 목록 + 최근 7일 요약 */
  function listObserved() {
    const since = daysAgoIso(7);
    const users = db
      .prepare(
        `SELECT u.id, u.nickname, u.observed_at, u.status,
           (SELECT max(last_seen_at) FROM sessions s WHERE s.user_id = u.id) AS last_seen_at
         FROM users u WHERE u.observed_at IS NOT NULL ORDER BY u.observed_at`,
      )
      .all() as {
      id: string;
      nickname: string;
      observed_at: string;
      status: string;
      last_seen_at: string | null;
    }[];
    return users.map((u) => {
      const r = report(u.id, 7, since);
      return {
        id: u.id,
        nickname: u.nickname,
        status: u.status,
        observedAt: u.observed_at,
        lastSeenAt: u.last_seen_at,
        visits: r.totals.visits,
        activeMs: r.totals.activeMs,
        api: r.totals.api,
        flags: r.flags,
      };
    });
  }

  function eventsOf(userId: string, since: string): ObserveEvent[] {
    return db
      .prepare(
        'SELECT at, visit, kind, name, screen, ms, status FROM observe_events WHERE user_id = ? AND at >= ? ORDER BY at, id',
      )
      .all(userId, since) as unknown as ObserveEvent[];
  }

  /** 한 사람의 최근 days일 요약 (관리자 화면) */
  function report(userId: string, days: number, since = daysAgoIso(days)) {
    const events = eventsOf(userId, since);
    const app = events.filter((e) => e.kind !== 'api');
    const api = events.filter((e) => e.kind === 'api');

    const count = (list: ObserveEvent[], key: (e: ObserveEvent) => string): Row[] => {
      const m = new Map<string, number>();
      for (const e of list) m.set(key(e), (m.get(key(e)) ?? 0) + 1);
      return [...m.entries()].map(([name, n]) => ({ name, n })).sort((a, b) => b.n - a.n);
    };
    const of = (kind: string) => app.filter((e) => e.kind === kind);

    // 접속 (visit = 앱을 한 번 연 것): 처음·마지막 시각, 화면에 띄워 둔 시간 합
    const visits = new Map<
      string,
      {
        visit: string;
        start: string;
        end: string;
        activeMs: number;
        events: number;
        offline: boolean;
      }
    >();
    for (const e of app) {
      if (!e.visit) continue;
      const v = visits.get(e.visit) ?? {
        visit: e.visit,
        start: e.at,
        end: e.at,
        activeMs: 0,
        events: 0,
        offline: false,
      };
      v.end = e.at;
      v.events++;
      if (e.kind === 'span') v.activeMs += e.ms ?? 0;
      if (e.kind === 'open' && e.name === 'offline') v.offline = true;
      visits.set(e.visit, v);
    }

    // 날짜별 (한국 날짜)
    const daily = new Map<
      string,
      { date: string; activeMs: number; visits: number; api: number }
    >();
    const day = (iso: string) => {
      const d = kst(iso).slice(0, 10);
      const row = daily.get(d) ?? { date: d, activeMs: 0, visits: 0, api: 0 };
      daily.set(d, row);
      return row;
    };
    for (const v of visits.values()) day(v.start).visits++;
    for (const e of of('span')) day(e.at).activeMs += e.ms ?? 0;
    for (const e of api) day(e.at).api++;

    // 시간대 (한국 시각): 앱 활동 + API 요청
    const hours = Array.from({ length: 24 }, (_, h) => ({
      name: String(h).padStart(2, '0'),
      n: 0,
    }));
    for (const e of events) hours[Number(kst(e.at).slice(11, 13))]!.n++;

    // API: 경로별 횟수·실패·한도·평균 시간
    const apiRows = new Map<
      string,
      { name: string; n: number; e4: number; e5: number; limit: number; ms: number }
    >();
    for (const e of api) {
      const r = apiRows.get(e.name) ?? { name: e.name, n: 0, e4: 0, e5: 0, limit: 0, ms: 0 };
      r.n++;
      r.ms += e.ms ?? 0;
      const s = e.status ?? 0;
      if (s === 429) r.limit++;
      else if (s >= 500) r.e5++;
      else if (s >= 400) r.e4++;
      apiRows.set(e.name, r);
    }

    // 특이 행동
    const flags: { code: string; value: number }[] = [];
    const limit = api.filter((e) => e.status === 429).length;
    if (limit >= FLAG_RULES.limit) flags.push({ code: 'limit', value: limit });
    let burst = 0;
    for (let i = 0, j = 0; j < api.length; j++) {
      while (Date.parse(api[j]!.at) - Date.parse(api[i]!.at) > 60_000) i++;
      burst = Math.max(burst, j - i + 1);
    }
    if (burst >= FLAG_RULES.burst) flags.push({ code: 'burst', value: burst });
    const failed = api.filter(
      (e) => (e.status ?? 0) >= 400 && e.status !== 401 && e.status !== 429,
    ).length;
    if (failed >= FLAG_RULES.errors && failed / api.length >= FLAG_RULES.errorRatio)
      flags.push({ code: 'errors', value: failed });
    const night = events.filter((e) => {
      const h = Number(kst(e.at).slice(11, 13));
      return h >= 1 && h <= 5;
    }).length;
    if (night >= FLAG_RULES.nightMin && night / events.length >= FLAG_RULES.night)
      flags.push({ code: 'night', value: Math.round((night / events.length) * 100) });
    const devices = (
      db
        .prepare('SELECT COUNT(*) AS n FROM sessions WHERE user_id = ? AND expires_at > ?')
        .get(userId, new Date().toISOString()) as { n: number }
    ).n;
    if (devices >= FLAG_RULES.devices) flags.push({ code: 'devices', value: devices });

    const sorted = [...visits.values()].sort((a, b) => b.start.localeCompare(a.start));
    return {
      days,
      since,
      totals: {
        visits: visits.size,
        activeMs: of('span').reduce((a, e) => a + (e.ms ?? 0), 0),
        screens: of('screen').length,
        taps: of('tap').length,
        uses: of('use').length,
        errors: of('error').length,
        api: api.length,
        apiFailed: failed,
        limit,
        devices,
      },
      flags,
      daily: [...daily.values()].sort((a, b) => a.date.localeCompare(b.date)),
      hours,
      screens: count(of('screen'), (e) => e.name),
      sheets: count(of('sheet'), (e) => e.name),
      taps: count(of('tap'), (e) => `${e.screen ?? ''}|${e.name}`),
      uses: count(of('use'), (e) => e.name),
      api: [...apiRows.values()]
        .map((r) => ({ ...r, ms: r.n ? Math.round(r.ms / r.n) : 0 }))
        .sort((a, b) => b.n - a.n),
      visits: sorted.slice(0, 50),
      // 최근 활동 (새것부터, 머문 시간 기록은 접속 목록에 합쳐 있으므로 뺌)
      recent: events
        .filter((e) => e.kind !== 'span')
        .slice(-300)
        .reverse(),
    };
  }

  /** 내보내기: 기간 안 모든 기록 (개선 분석용) */
  function exportEvents(userId: string, days: number): ObserveEvent[] {
    return eventsOf(userId, daysAgoIso(days)).slice(-50_000);
  }

  return { isObserved, setObserved, addMany, addApi, listObserved, report, exportEvents, prune };
}
