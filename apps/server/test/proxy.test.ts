import { proxy } from '../../../functions/_proxy';

const env = { TP_SERVER_URL: 'https://pc.example.ts.net', TP_PROXY_SECRET: 'p'.repeat(40) };

describe('Cloudflare Pages 프록시 (ADR-0006)', () => {
  it('같은 경로로 서버에 넘기고 비밀 헤더를 붙인다 — 브라우저가 보낸 비밀 헤더는 버린다', async () => {
    const fetchMock = vi.fn(
      async (_url: URL, _init: RequestInit) =>
        new Response('{"ok":1}', { status: 302, headers: { location: '/x', 'set-cookie': 'a=1' } }),
    );
    vi.stubGlobal('fetch', fetchMock);
    const res = await proxy(
      new Request('https://trippocket.pages.dev/auth/kakao/start?x=1', {
        headers: {
          'x-tp-proxy': 'fake',
          'x-tp-origin': 'https://evil.example',
          cookie: 'sid=1',
          'cf-connecting-ip': '1.2.3.4',
        },
      }),
      env,
    );
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(String(url)).toBe('https://pc.example.ts.net/auth/kakao/start?x=1');
    const h = new Headers(init.headers);
    expect(h.get('x-tp-proxy')).toBe(env.TP_PROXY_SECRET);
    expect(h.get('cookie')).toBe('sid=1');
    // 들어온 주소는 프록시가 정한다 (브라우저가 보낸 값은 버림)
    expect(h.get('x-tp-origin')).toBe('https://trippocket.pages.dev');
    expect(h.get('x-forwarded-for')).toBe('1.2.3.4');
    expect(init.redirect).toBe('manual');
    // 리다이렉트·쿠키는 그대로 브라우저로
    expect(res.status).toBe(302);
    expect(res.headers.get('set-cookie')).toBe('a=1');
    vi.unstubAllGlobals();
  });

  it('서버 설정 전이면 503, 홈 PC가 꺼져 있으면 502', async () => {
    expect((await proxy(new Request('https://a.dev/api/me'), {})).status).toBe(503);
    vi.stubGlobal('fetch', () => Promise.reject(new Error('down')));
    expect((await proxy(new Request('https://a.dev/api/me'), env)).status).toBe(502);
    vi.unstubAllGlobals();
  });

  it('빠른 경로는 2.5초 안에 답이 없으면 다시 보내고, 느린 경로·큰 본문은 한 번만 (2026-12-21)', async () => {
    vi.useFakeTimers();
    // 신호가 끊길 때까지 응답하지 않는 터널
    const hang = (_url: URL, init: RequestInit) =>
      new Promise<Response>((_, reject) =>
        init.signal!.addEventListener('abort', () => reject(new Error('aborted'))),
      );
    const fetchMock = vi
      .fn(hang)
      .mockImplementationOnce(hang)
      .mockImplementationOnce(async () => new Response('{}', { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);
    const ok = proxy(new Request('https://a.dev/api/sync/pull'), env);
    await vi.advanceTimersByTimeAsync(2_500);
    const res = await ok;
    expect(res.status).toBe(200);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    // 진단 헤더: 두 번째 시도에 성공
    expect(res.headers.get('x-tp-hop')).toMatch(/^tries=2;ms=\d+$/);

    // 빠른 경로가 네 번 모두 멈추면 504 (2.5+2.5+2.5+8초)
    fetchMock.mockReset().mockImplementation(hang);
    const stuck = proxy(
      new Request('https://a.dev/api/sync/push', { method: 'POST', body: '{}' }),
      env,
    );
    await vi.advanceTimersByTimeAsync(15_500);
    expect((await stuck).status).toBe(504);
    expect(fetchMock).toHaveBeenCalledTimes(4);

    // 원래 오래 걸리는 경로(AI)는 두 번 실행되지 않게 한 번만, 90초까지
    fetchMock.mockClear();
    const ai = proxy(
      new Request('https://a.dev/api/v1/ai/recommend', { method: 'POST', body: '{}' }),
      env,
    );
    await vi.advanceTimersByTimeAsync(60_000);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(30_000);
    expect((await ai).status).toBe(504);
    expect(fetchMock).toHaveBeenCalledTimes(1);

    // 큰 본문은 빠른 경로여도 한 번만
    fetchMock.mockClear();
    const big = proxy(
      new Request('https://a.dev/api/trips/t1/x', {
        method: 'POST',
        body: new Uint8Array(2 * 1024 * 1024),
      }),
      env,
    );
    await vi.advanceTimersByTimeAsync(90_000);
    expect((await big).status).toBe(504);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('쓰지 않는 방식·너무 큰 본문은 홈 서버로 보내지 않는다 (2026-12-12 보안 점검)', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    expect(
      (await proxy(new Request('https://a.dev/api/me', { method: 'PROPFIND' }), env)).status,
    ).toBe(405);
    const big = new Request('https://a.dev/api/x', {
      method: 'POST',
      headers: { 'content-length': String(13 * 1024 * 1024) },
      body: 'x',
    });
    expect((await proxy(big, env)).status).toBe(413);
    expect(fetchMock).not.toHaveBeenCalled();
    vi.unstubAllGlobals();
  });
});
