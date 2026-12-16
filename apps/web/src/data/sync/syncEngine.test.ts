import { useAuth } from '../authStore';
import { db } from '../db';
import { resetLocalDb } from '../dev';
import { tripRepo } from '../repositories/tripRepo';
import { setTripRoles, tripRole } from '../tripRoles';
import { chooseAccountData, syncNow, useSync } from './syncEngine';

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
});
