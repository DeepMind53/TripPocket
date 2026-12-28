import { openDb, type Db } from '../src/db/database';
import { flightChanges, planFlightPushes } from '../src/services/flightPush';

describe('항공편 변경 알림 (docs/35 B9)', () => {
  it('지연 15분 이상 늘어남·게이트 변경·결항만', () => {
    const cur = {
      status: 'scheduled',
      depTime: '2026-12-05 10:20',
      depEstimated: '2026-12-05 11:00',
    };
    expect(flightChanges('KE703', undefined, { ...cur, depDelay: 40 })).toEqual([
      { kind: 'delay', title: 'KE703 40분 지연', body: '10:20 → 11:00' },
    ]);
    expect(
      flightChanges(
        'KE703',
        { status: 'scheduled', delay: 40, gate: null },
        { ...cur, depDelay: 45 },
      ),
    ).toEqual([]);
    expect(
      flightChanges(
        'KE703',
        { status: 'scheduled', delay: 0, gate: '23' },
        { ...cur, depGate: '41' },
      ),
    ).toEqual([{ kind: 'gate', title: 'KE703 게이트 변경', body: '23 → 41' }]);
    // 지연과 게이트가 함께 바뀌면 둘 다 (2026-12-28)
    expect(
      flightChanges(
        'KE703',
        { status: 'scheduled', delay: 0, gate: '23' },
        { ...cur, depDelay: 40, depGate: '41' },
      ).map((c) => c.kind),
    ).toEqual(['delay', 'gate']);
    expect(flightChanges('KE703', undefined, { ...cur, depGate: '41' })).toEqual([]);
    expect(flightChanges('KE703', undefined, { status: 'cancelled' })).toEqual([
      { kind: 'cancel', title: 'KE703 결항', body: '항공사 안내를 확인하세요' },
    ]);
  });

  describe('출발 6시간 안의 예약만 본다', () => {
    let db: Db;
    const calls: string[] = [];
    let live: Record<string, unknown> = {};
    beforeEach(() => {
      db = openDb(':memory:');
      calls.length = 0;
      live = {};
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
            ...live,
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

    /** 조회 결과를 10분 기억하므로 편명을 바꿔 가며 새로 묻게 한다 */
    const reload = (start: object, no: string) =>
      db
        .prepare("UPDATE records SET data_json = ? WHERE id = 'b'")
        .run(JSON.stringify({ kind: 'flight', start, details: { flightNo: no } }));
    const at = new Date('2026-12-05T00:00:00Z');
    const start = { date: '2026-12-05', time: '13:00', place: 'ICN' };

    it('10분씩 늘어도 15분이 쌓이면 알리고, 게이트는 바뀔 때마다 알린다 (2026-12-28)', async () => {
      const seen: string[] = [];
      const keys: string[] = [];
      const steps: [number, string][] = [
        [10, '1'],
        [20, '1'],
        [30, '2'],
        [40, '1'],
        [40, '2'],
      ];
      for (const [i, [delay, gate]] of steps.entries()) {
        live = { dep_delayed: delay, dep_gate: gate };
        reload(start, `ZE10${i}`);
        const out = await planFlightPushes(db, 'k', new Date(at.getTime() + i * 1_800_000));
        seen.push(out.map((p) => p.msg.title.slice(6)).join('+'));
        keys.push(...out.filter((p) => p.msg.title.includes('게이트')).map((p) => p.key));
      }
      expect(seen).toEqual([
        '',
        '20분 지연',
        '게이트 변경',
        '40분 지연+게이트 변경',
        '게이트 변경',
      ]);
      expect(new Set(keys).size).toBe(3);
    });

    it('유럽 여행이라도 인천 출발은 한국 시각, 파리 출발은 파리 시각으로 6시간을 센다 (2026-12-28)', async () => {
      db.prepare("UPDATE records SET data_json = ? WHERE id = 't'").run(
        JSON.stringify({ id: 't', timezone: 'Europe/Paris' }),
      );
      reload(start, 'ZE201');
      expect(await planFlightPushes(db, 'k', at)).toHaveLength(1);
      // 파리 13:00 = 12:00Z → 00:00Z에는 12시간 전, 08:00Z에는 4시간 전
      reload({ ...start, place: 'CDG' }, 'ZE202');
      calls.length = 0;
      await planFlightPushes(db, 'k', at);
      expect(calls).toEqual([]);
      await planFlightPushes(db, 'k', new Date('2026-12-05T08:00:00Z'));
      expect(calls).toHaveLength(1);
    });
  });
});
