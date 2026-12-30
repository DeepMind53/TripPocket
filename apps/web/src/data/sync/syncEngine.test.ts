import { useAuth } from '../authStore';
import { db } from '../db';
import { resetLocalDb } from '../dev';
import { tripRepo } from '../repositories/tripRepo';
import { setTripRoles, tripRole } from '../tripRoles';
import { itemRepo } from '../repositories/itemRepo';
import {
  chooseAccountData,
  needsAccountChoice,
  pendingCount,
  syncNow,
  useSync,
} from './syncEngine';

const tokyo = {
  title: '도쿄',
  destinations: [],
  startDate: '2026-11-01',
  endDate: '2026-11-03',
  timezone: 'Asia/Tokyo',
  cover: {},
};

beforeEach(async () => {
  await resetLocalDb();
  useSync.setState({ state: 'idle', choiceFor: null });
  useAuth.setState({
    status: 'user',
    me: { id: 'u', nickname: 'n', createdAt: '', providers: [] },
  });
  // 이 기기 자료는 이 계정 것 (로그인하며 정해진 상태)
  await db.syncState.put({ key: 'userId', value: 'u' });
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  useAuth.setState({ status: 'unknown', me: null });
});

describe('동기화 엔진', () => {
  it('서버가 받은 것도 거부한 것도 없다고 하면 같은 묶음을 끝없이 보내지 않고 오류로 끝낸다', async () => {
    await tripRepo.create(tokyo);
    let pushes = 0;
    vi.stubGlobal('fetch', async (url: string) => {
      if (url.includes('/push')) pushes++;
      return Response.json({ applied: [], rejected: [] });
    });
    await syncNow();
    expect(pushes).toBe(1);
    expect(useSync.getState().state).toBe('error');
  });

  it('기기 DB 오류가 나도 "동기화 중"에 멈추지 않는다', async () => {
    await tripRepo.create(tokyo);
    vi.spyOn(db, 'transaction').mockRejectedValue(new Error('db'));
    vi.stubGlobal('fetch', async () =>
      Response.json({ applied: [{ table: 'trips', id: 'x', rev: 1 }], rejected: [] }),
    );
    await expect(syncNow()).resolves.toBeUndefined();
    expect(useSync.getState().state).toBe('error');
  });

  it('보기 전용 여행이 남은 기기에서도 [올리기]가 된다 (2026-12-16 F04)', async () => {
    const mine = await tripRepo.create(tokyo);
    const shared = await tripRepo.create({ ...tokyo, title: '오사카' });
    setTripRoles({ [shared.id]: 'viewer' });
    await expect(chooseAccountData('u2', 'upload')).resolves.toBeUndefined();
    expect((await db.trips.get(mine.id))?.dirty).toBe(1);
    setTripRoles({});
  });

  it('로그아웃하면 여행 역할을 지운다', async () => {
    setTripRoles({ t1: 'viewer' });
    vi.stubGlobal('fetch', async () => Response.json({}));
    const { logout } = await import('../authStore');
    await logout(false);
    expect(tripRole('t1')).toBeUndefined();
  });

  it('서버가 본문이 너무 크다고(413) 하면 묶음을 줄여 끝까지 올린다 (F10)', async () => {
    for (const title of ['a', 'b', 'c']) await tripRepo.create({ ...tokyo, title });
    const sizes: number[] = [];
    vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
      if (!url.includes('/push')) return Response.json({ changes: [], nextRev: 0, hasMore: false });
      const { changes } = JSON.parse(String(init?.body)) as {
        changes: { record: { id: string } }[];
      };
      sizes.push(changes.length);
      if (changes.length > 1) return new Response('{}', { status: 413 });
      return Response.json({
        applied: changes.map((c) => ({ table: 'trips', id: c.record.id, rev: 1 })),
        rejected: [],
      });
    });
    await syncNow();
    expect(sizes.slice(0, 3)).toEqual([3, 2, 1]);
    expect(await db.trips.where('dirty').equals(1).count()).toBe(0);
  });
  it('주인이 나를 내보냈다는 안내를 받으면 그 여행만 기기에서 지운다 (2026-12-16 Q2)', async () => {
    const gone = await tripRepo.create(tokyo);
    const kept = await tripRepo.create({ ...tokyo, title: '오사카' });
    await db.items.put({
      id: 'i1',
      tripId: gone.id,
      date: '2026-11-01',
      order: 'a0',
      kind: 'place',
      title: '센소지',
      createdAt: '',
      updatedAt: '',
      dirty: 0,
    } as never);
    await db.trips.toCollection().modify({ dirty: 0 });
    let pushes = 0;
    vi.stubGlobal('fetch', async (url: string) => {
      if (url.includes('/push')) pushes++;
      return Response.json({
        changes: [],
        nextRev: 1,
        hasMore: false,
        notices: [{ kind: 'removed', tripId: gone.id, from: 'A' }],
      });
    });
    await syncNow();
    expect(await db.trips.get(gone.id)).toBeUndefined();
    expect(await db.items.where('tripId').equals(gone.id).count()).toBe(0);
    expect(await db.trips.get(kept.id)).toBeDefined();
    expect(pushes).toBe(0);
  });
  it('백업 전체 바꾸기 뒤: 계정에만 있던 여행은 다시 받고, 서버가 더 새로운 행은 덮지 않는다 (점검 Q1)', async () => {
    const old = await tripRepo.create(tokyo);
    const fresh = await tripRepo.create({ ...tokyo, title: '백업에만' });
    await db.trips.update(old.id, { updatedAt: '2026-01-01T00:00:00.000Z' });
    await db.trips.update(fresh.id, { updatedAt: '2026-12-01T00:00:00.000Z' });
    // 복원 결과를 흉내: 백업 행 = 비교 전(2), 다음 받기는 처음부터
    await db.trips.toCollection().modify({ dirty: 2 });
    await db.syncState.put({ key: 'restoreMerge', value: true });
    await db.syncState.put({ key: 'ownerFill1', value: true });
    await db.syncState.put({ key: 'lastRev', value: 50 });
    const pushed: string[] = [];
    const sinces: string[] = [];
    vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
      if (url.includes('/push')) {
        const { changes } = JSON.parse(String(init?.body)) as {
          changes: { table: string; record: { id: string; title: string } }[];
        };
        pushed.push(...changes.map((c) => c.record.title));
        return Response.json({
          applied: changes.map((c) => ({ table: c.table, id: c.record.id, rev: 99 })),
          rejected: [],
        });
      }
      sinces.push(new URL(url, 'http://x').searchParams.get('since') ?? '');
      return Response.json({
        changes: [
          {
            table: 'trips',
            record: {
              ...tokyo,
              id: old.id,
              title: '서버가 새것',
              createdAt: '',
              updatedAt: '2026-06-01T00:00:00.000Z',
              rev: 10,
            },
          },
          {
            table: 'trips',
            record: {
              ...tokyo,
              id: 'srv-only',
              title: '계정에만',
              createdAt: '',
              updatedAt: '2026-06-01T00:00:00.000Z',
              rev: 11,
            },
          },
        ],
        nextRev: 11,
        hasMore: false,
      });
    });
    await syncNow();
    expect(sinces[0]).toBe('0');
    expect((await db.trips.get(old.id))?.title).toBe('서버가 새것');
    expect(await db.trips.get('srv-only')).toBeDefined();
    expect(pushed).toEqual(['백업에만']);
    expect(await db.trips.where('dirty').anyOf(1, 2).count()).toBe(0);
    expect(await db.syncState.get('restoreMerge')).toBeUndefined();
  });

  // ── 2026-12-30 전수검사 묶음 1 ──
  type Sent = { table: string; record: Record<string, unknown> & { id: string } };
  /** 받은 순서와 올린 행을 적는 가짜 서버. onPush 로 거부·끼어들기를 흉내 낸다 */
  function server(
    changes: { table: string; record: object }[] = [],
    onPush: (c: Sent) => Promise<string | void> | string | void = () => undefined,
  ) {
    const log: string[] = [];
    const sent: Sent[] = [];
    vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
      if (url.includes('/push')) {
        log.push('push');
        const applied: object[] = [];
        const rejected: object[] = [];
        for (const c of (JSON.parse(String(init?.body)) as { changes: Sent[] }).changes) {
          sent.push(c);
          const reason = await onPush(c);
          if (reason) rejected.push({ table: c.table, id: c.record.id, reason });
          else applied.push({ table: c.table, id: c.record.id, rev: 99 });
        }
        return Response.json({ applied, rejected });
      }
      if (url.includes('/pull')) {
        const since = new URL(url, 'http://x').searchParams.get('since');
        log.push(`pull ${since}`);
        return Response.json({
          changes: since === '0' ? changes : [],
          nextRev: 50,
          hasMore: false,
        });
      }
      if (url.endsWith('/api/me'))
        return Response.json({ id: 'u', nickname: 'n', createdAt: '', providers: [] });
      return Response.json({});
    });
    return { log, sent };
  }
  const synced = (id: string, updatedAt: string) =>
    db.trips.update(id, { dirty: 0, rev: 5, updatedAt } as never);

  it('다시 로그인해 [올리기]를 골라도 그사이 계정에서 더 새로 바뀐 것을 덮지 않는다', async () => {
    const stale = await tripRepo.create(tokyo);
    await synced(stale.id, '2026-01-01T00:00:00.000Z');
    const local = await tripRepo.create({ ...tokyo, title: '못 올린 것' });
    await db.syncState.clear();
    await chooseAccountData('u', 'upload');
    expect(await pendingCount()).toBe(2);
    const { log, sent } = server([
      {
        table: 'trips',
        record: {
          ...tokyo,
          id: stale.id,
          title: '다른 기기에서 고침',
          createdAt: '',
          updatedAt: '2026-06-01T00:00:00.000Z',
          rev: 9,
        },
      },
    ]);
    await syncNow();
    expect(log.slice(0, 2)).toEqual(['pull 0', 'push']);
    expect((await db.trips.get(stale.id))?.title).toBe('다른 기기에서 고침');
    expect(sent.map((c) => c.record.id)).toEqual([local.id]);
    expect(await pendingCount()).toBe(0);
  });

  it('합치는 중에는 받기부터 — 계정에 없는 여행 안에서 고친 일정이 여행보다 먼저 올라가지 않는다', async () => {
    const trip = await tripRepo.create(tokyo);
    await db.trips.update(trip.id, { dirty: 2 });
    await db.syncState.put({ key: 'restoreMerge', value: true });
    await itemRepo.create({ tripId: trip.id, date: null, kind: 'place', title: '센소지' });
    const { sent } = server();
    await syncNow();
    expect(sent.map((c) => c.table)).toEqual(['trips', 'items']);
  });

  it('서버가 거부하는 사이 또 고친 행은 새 내용으로 다시 올린다', async () => {
    const trip = await tripRepo.create(tokyo);
    let n = 0;
    const { sent } = server([], async () => {
      if (n++ > 0) return;
      await tripRepo.update(trip.id, { title: '고침' });
      return 'invalid';
    });
    await syncNow();
    expect(sent.map((c) => c.record.title)).toEqual(['도쿄', '고침']);
    expect(await pendingCount()).toBe(0);
  });

  it('7일 가까이 지나 되살린 여행은 안의 일정까지 다시 올린다 — 서버는 이미 내용을 비웠다', async () => {
    const trip = await tripRepo.create(tokyo);
    const item = await itemRepo.create({
      tripId: trip.id,
      date: null,
      kind: 'place',
      title: '센소지',
    });
    await db.items.update(item.id, { dirty: 0 });
    const deletedAt = new Date(Date.now() - 6.5 * 86_400_000).toISOString();
    await db.trips.update(trip.id, { deletedAt, dirty: 0 });
    await tripRepo.restore(trip.id);
    const { sent } = server();
    await syncNow();
    expect(sent.map((c) => c.record.id)).toEqual([trip.id, item.id]);
    expect(await db.syncState.get(`restoredTrip:${trip.id}`)).toBeUndefined();
  });

  it('바로 되살린 여행은 여행 한 줄만 올리고, 표시는 다음 동기화 때 지운다', async () => {
    const trip = await tripRepo.create(tokyo);
    const item = await itemRepo.create({ tripId: trip.id, date: null, kind: 'place', title: 'a' });
    await db.items.update(item.id, { dirty: 0 });
    await db.trips.update(trip.id, { deletedAt: new Date().toISOString(), dirty: 0 });
    await tripRepo.restore(trip.id);
    const { sent } = server();
    await syncNow();
    await syncNow();
    expect(sent.map((c) => c.record.id)).toEqual([trip.id]);
    expect(await db.syncState.get(`restoredTrip:${trip.id}`)).toBeUndefined();
  });

  it('기기 자료가 다른 계정 것이면 동기화하지 않고 먼저 묻는다', async () => {
    await tripRepo.create(tokyo);
    await db.syncState.put({ key: 'userId', value: '앞 계정' });
    const { log } = server();
    await syncNow();
    expect(log).toEqual([]);
    expect(useSync.getState().choiceFor).toBe('u');
  });

  it('여행이 없는 기기에서 계정이 바뀌면 앞 계정의 순번을 잇지 않고 처음부터 받는다', async () => {
    await db.syncState.bulkPut([
      { key: 'userId', value: '앞 계정' },
      { key: 'lastRev', value: 900 },
      { key: 'ownerFill1', value: true },
    ]);
    expect(await needsAccountChoice('u')).toBe(false);
    const { log } = server();
    await syncNow();
    expect(log[0]).toBe('pull 0');
  });
});
