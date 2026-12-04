import { useAuth } from '../authStore';
import { db } from '../db';
import { resetLocalDb } from '../dev';
import { tripRepo } from '../repositories/tripRepo';
import { syncNow, useSync } from './syncEngine';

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
});
