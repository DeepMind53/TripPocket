import { afterEach, describe, expect, it, vi } from 'vitest';
import { create } from 'zustand';

const state = vi.hoisted(() => ({ refresh: 0, sync: 0 }));

vi.mock('../authStore', () => {
  const useAuth = create<{ status: string; me: { id: string } | null }>(() => ({
    status: 'unknown',
    me: null,
  }));
  return {
    useAuth,
    refreshMe: vi.fn(async () => {
      state.refresh++;
      // 첫 확인은 오프라인, 그다음은 로그인됨
      useAuth.setState(
        state.refresh === 1
          ? { status: 'offline', me: null }
          : { status: 'user', me: { id: 'u1' } },
      );
    }),
  };
});

vi.mock('./syncEngine', () => ({
  useSync: create(() => ({ state: 'idle', pending: 0, choiceFor: null })),
  needsAccountChoice: vi.fn(async () => false),
  pendingCount: async () => 0,
  syncNow: vi.fn(async () => {
    state.sync++;
  }),
}));

afterEach(() => vi.useRealTimers());

describe('startSync (2026-12-16 F01)', () => {
  it('오프라인으로 연 뒤 다시 연결되면 로그인을 다시 확인하고 동기화한다', async () => {
    vi.useFakeTimers();
    const { startSync } = await import('./syncTriggers');
    startSync();
    await vi.advanceTimersByTimeAsync(0);
    expect(state.refresh).toBe(1);
    expect(state.sync).toBe(0);

    window.dispatchEvent(new Event('online'));
    await vi.advanceTimersByTimeAsync(600);
    expect(state.refresh).toBe(2);
    // "로그인됨"이 되자 구독이 동기화를 돌린다
    expect(state.sync).toBeGreaterThanOrEqual(1);
  });
});
