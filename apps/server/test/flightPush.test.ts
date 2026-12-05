import { openDb, type Db } from '../src/db/database';
import { flightChange, planFlightPushes } from '../src/services/flightPush';

describe('항공편 변경 알림 (docs/35 B9)', () => {
  it('지연 15분 이상 늘어남·게이트 변경·결항만', () => {
    const cur = {
      status: 'scheduled',
      depTime: '2026-12-05 10:20',
      depEstimated: '2026-12-05 11:00',
    };
    expect(flightChange('KE703', undefined, { ...cur, depDelay: 40 })).toEqual({
      title: 'KE703 40분 지연',
      body: '10:20 → 11:00',
    });
    expect(
      flightChange(
        'KE703',
        { status: 'scheduled', delay: 40, gate: null },
        { ...cur, depDelay: 45 },
      ),
    ).toBeNull();
    expect(
      flightChange(
        'KE703',
        { status: 'scheduled', delay: 0, gate: '23' },
        { ...cur, depGate: '41' },
      ),
    ).toEqual({
      title: 'KE703 게이트 변경',
      body: '23 → 41',
    });
    expect(flightChange('KE703', undefined, { ...cur, depGate: '41' })).toBeNull();
    expect(flightChange('KE703', undefined, { status: 'cancelled' })).toEqual({
      title: 'KE703 결항',
      body: '항공사 안내를 확인하세요',
    });
  });

  describe('출발 6시간 안의 예약만 본다', () => {
    let db: Db;
    const calls: string[] = [];
    beforeEach(() => {
      db = openDb(':memory:');
      calls.length = 0;
      db.prepare("INSERT INTO users (id, nickname, created_at) VALUES ('u', 'u', 'x')").run();
      db.prepare(
        "INSERT INTO push_subscriptions (user_id, endpoint, p256dh, auth, prefs_json, created_at) VALUES ('u', 'https://e', 'p', 'a', '{}', 'x')",
      ).run();
      db.prepare(
        "INSERT INTO trip_members (trip_id, user_id, role, created_at) VALUES ('t', 'u', 'owner', 'x')",
      ).run();
      const rec = (table: string, id: string, data: object) =>
        db
          .prepare(
            'INSERT INTO records (table_name, id, trip_id, owner_user_id, data_json, updated_at, rev) VALUES (?, ?, ?, ?, ?, ?, 1)',
          )
          .run(table, id, 't', 'u', JSON.stringify(data), 'x');
      rec('trips', 't', { id: 't', timezone: 'Asia/Seoul' });
      rec('bookings', 'b', {
        kind: 'flight',
        start: { date: '2026-12-05', time: '13:00' },
        details: { flightNo: 'KE 703' },
      });
      vi.stubGlobal('fetch', async (url: string) => {
        calls.push(url);
        return Response.json({
          response: {
            status: 'scheduled',
            dep_delayed: 30,
            dep_time: '2026-12-05 13:00',
            dep_estimated: '2026-12-05 13:30',
          },
        });
      });
    });
    afterEach(() => {
      vi.unstubAllGlobals();
      db.close();
    });

    it('6시간 전이면 조회해 지연을 알리고, 같은 상태는 다시 알리지 않는다', async () => {
      // 한국 05:00 → 8시간 전: 조회하지 않음
      expect(await planFlightPushes(db, 'k', new Date('2026-12-04T20:00:00Z'))).toEqual([]);
      expect(calls).toEqual([]);
      // 한국 09:00 → 4시간 전
      const first = await planFlightPushes(db, 'k', new Date('2026-12-05T00:00:00Z'));
      expect(first.map((p) => [p.kind, p.msg.title, p.msg.body])).toEqual([
        ['flight', 'KE703 30분 지연', '13:00 → 13:30'],
      ]);
      expect(calls[0]).toContain('flight_iata=KE703');
      expect(await planFlightPushes(db, 'k', new Date('2026-12-05T00:30:00Z'))).toEqual([]);
    });
  });
});
