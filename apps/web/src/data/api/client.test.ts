import { afterEach, describe, expect, it, vi } from 'vitest';
import { api, setApiObserver, type ApiTiming } from './client';

/** api()는 예외를 던지지 않는다 — 부르는 화면이 try/finally 없이도 로딩 표시를 끝낼 수 있게 */
describe('api', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('네트워크 오류 → offline', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')));
    await expect(api('/api/x')).resolves.toMatchObject({ ok: false, reason: 'offline' });
  });

  it('JSON이라더니 본문이 깨짐 → 예외 대신 offline', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response('{"broken', {
          status: 200,
          headers: { 'content-type': 'application/json' },
        }),
      ),
    );
    await expect(api('/api/x')).resolves.toMatchObject({ ok: false, reason: 'offline' });
  });

  it('응답이 오지 않으면 시간 제한 신호로 끊겨 offline (멈춤 방지, 2026-12-20)', async () => {
    const fetchMock = vi.fn(
      (_p: string, init: RequestInit) =>
        new Promise<Response>((_, reject) =>
          init.signal!.addEventListener('abort', () =>
            reject(new DOMException('t', 'TimeoutError')),
          ),
        ),
    );
    vi.stubGlobal('fetch', fetchMock);
    const ctrl = new AbortController();
    const pending = api('/api/x', { signal: ctrl.signal });
    // 기본 시간 제한 신호가 붙고, 부르는 쪽 신호가 있으면 그것을 쓴다
    expect(fetchMock.mock.calls[0]![1].signal).toBe(ctrl.signal);
    ctrl.abort();
    await expect(pending).resolves.toMatchObject({ ok: false, reason: 'offline' });
    void api('/api/y');
    expect(fetchMock.mock.calls[1]![1].signal).toBeInstanceOf(AbortSignal);
  });

  it('진단 관찰자: 걸린 시간·서버 처리 시간·프록시 시도를 알려 준다 (2026-12-21)', async () => {
    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockResolvedValue(
          Response.json(
            { a: 1 },
            { headers: { 'server-timing': 'app;dur=12', 'x-tp-hop': 'tries=2;ms=2600' } },
          ),
        ),
    );
    const seen: ApiTiming[] = [];
    setApiObserver((t) => seen.push(t));
    await api('/api/sync/pull?since=3');
    setApiObserver(null);
    await api('/api/x');
    expect(seen).toHaveLength(1);
    expect(seen[0]).toMatchObject({
      path: '/api/sync/pull?since=3',
      status: 200,
      serverMs: 12,
      hop: 'tries=2;ms=2600',
    });
  });

  it('정상 JSON', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(Response.json({ a: 1 })));
    await expect(api<{ a: number }>('/api/x')).resolves.toEqual({ ok: true, data: { a: 1 } });
  });
});
