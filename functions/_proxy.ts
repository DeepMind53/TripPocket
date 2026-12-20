/**
 * Cloudflare Pages Functions — 웹앱과 같은 주소(trippocket.day·pages.dev)의 /api/*, /auth/* 를 홈 서버로 전달 (ADR-0006).
 * - 브라우저는 한 주소만 보므로 로그인 쿠키(__Host-sid, SameSite=Lax)가 그대로 동작 (사파리 제3자 쿠키 차단 영향 없음)
 * - 홈 서버는 비밀 헤더가 있는 요청만 받는다 → 터널 주소로 직접 오는 요청은 거부
 * 환경 변수 (Pages 설정): TP_SERVER_URL (예: https://pc.tailnet.ts.net), TP_PROXY_SECRET
 */
export interface ProxyEnv {
  TP_SERVER_URL?: string;
  TP_PROXY_SECRET?: string;
}

const PROXY_HEADER = 'x-tp-proxy';
/** 사용자가 들어온 웹앱 주소 (주소를 옮기는 동안 여러 개 — 서버가 허용 목록과 대조해 로그인 콜백에 씀) */
const ORIGIN_HEADER = 'x-tp-origin';
/** 브라우저가 보낸 것 중 서버로 넘기지 않는 헤더 */
const DROP = [
  'host',
  PROXY_HEADER,
  ORIGIN_HEADER,
  'cf-connecting-ip',
  'x-forwarded-for',
  'x-real-ip',
];

const METHODS = new Set(['GET', 'HEAD', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS']);
/** 서버에서 가장 큰 올리기(문서 10MB) + 여유 */
const MAX_BODY = 12 * 1024 * 1024;

export async function proxy(request: Request, env: ProxyEnv): Promise<Response> {
  if (!env.TP_SERVER_URL || !env.TP_PROXY_SECRET) {
    // 서버를 아직 연결하지 않았으면 앱은 로컬 모드로 동작 (로그인 버튼만 실패)
    return Response.json({ error: 'server_not_configured' }, { status: 503 });
  }
  // 홈 PC를 지키는 첫 관문 (2026-12-12 보안 점검): 쓰지 않는 방식·너무 큰 본문은 홈 서버까지 보내지 않는다
  if (!METHODS.has(request.method)) return Response.json({ error: 'method' }, { status: 405 });
  if (Number(request.headers.get('content-length') ?? 0) > MAX_BODY)
    return Response.json({ error: 'too_large' }, { status: 413 });
  const url = new URL(request.url);
  const target = new URL(url.pathname + url.search, env.TP_SERVER_URL);

  const headers = new Headers(request.headers);
  for (const h of DROP) headers.delete(h);
  headers.set(PROXY_HEADER, env.TP_PROXY_SECRET);
  headers.set(ORIGIN_HEADER, url.origin);
  // 실제 접속 IP (요청 제한용) — Cloudflare가 알려 준 값만 믿는다
  const ip = request.headers.get('cf-connecting-ip');
  if (ip) headers.set('x-forwarded-for', ip);

  const body = ['GET', 'HEAD'].includes(request.method) ? undefined : await request.arrayBuffer();
  // 터널 중계 주소 중 하나가 접속을 받지 않으면 요청이 응답 없이 멈춘다 (2026-12-20, 절반이 100초까지 대기).
  // 홈 서버는 밀리초 안에 답하므로 헤더가 늦으면 끊고 다시 — 큰 본문(문서 올리기)은 겹쳐 올라가지 않게 한 번만 길게
  const small = (body?.byteLength ?? 0) <= RETRY_MAX_BODY;
  const tries = small ? TRIES : 1;
  const wait = small ? HEADER_TIMEOUT_MS : LONG_TIMEOUT_MS;
  let timedOut = false;
  for (let i = 0; i < tries; i++) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), wait);
    try {
      const init: RequestInit = {
        method: request.method,
        headers,
        redirect: 'manual',
        signal: ctrl.signal,
      };
      if (body) init.body = body;
      const res = await fetch(target, init);
      // 헤더가 왔으면 본문은 끝까지 받는다 (시간 제한은 헤더까지만)
      clearTimeout(timer);
      // OAuth 리다이렉트·Set-Cookie 그대로 전달
      return new Response(res.body, { status: res.status, headers: res.headers });
    } catch {
      clearTimeout(timer);
      if (!ctrl.signal.aborted) break; // 바로 실패 = 홈 PC 꺼짐
      timedOut = true;
    }
  }
  // 홈 PC가 꺼져 있음(502) 또는 터널이 답하지 않음(504) → 앱은 "동기화 대기 중"으로 보여 준다
  return timedOut
    ? Response.json({ error: 'server_timeout' }, { status: 504 })
    : Response.json({ error: 'server_unreachable' }, { status: 502 });
}

/** 홈 서버 응답 헤더를 기다리는 시간과 횟수 */
const HEADER_TIMEOUT_MS = 8_000;
const TRIES = 3;
/** 이보다 큰 본문은 다시 보내지 않는다 (서버 JSON 본문 한도 1MB) */
const RETRY_MAX_BODY = 1024 * 1024;
const LONG_TIMEOUT_MS = 90_000;

export const onRequest = (ctx: { request: Request; env: ProxyEnv }): Promise<Response> =>
  proxy(ctx.request, ctx.env);
