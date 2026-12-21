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
  // 터널 중계 주소 중 하나가 접속을 받지 않으면 요청이 응답 없이 멈춘다 (2026-12-20·21, 절반 넘게).
  // 서버 DB만 쓰는 빠른 경로는 헤더가 늦으면 짧게 끊고 다시 (서버는 98%가 0.1초 안에 답함).
  // AI·장소·사진처럼 원래 오래 걸리는 경로·큰 본문은 두 번 실행되지 않게 한 번만 길게
  const fast = FAST_PATH.test(url.pathname) && (body?.byteLength ?? 0) <= RETRY_MAX_BODY;
  const waits = fast ? FAST_WAITS_MS : [LONG_TIMEOUT_MS];
  const started = Date.now();
  let timedOut = false;
  for (let i = 0; i < waits.length; i++) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), waits[i]);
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
      // OAuth 리다이렉트·Set-Cookie 그대로 전달 + 진단용: 몇 번째 시도에 몇 ms 걸렸는지 (앱 동기화 진단이 읽음)
      const out = new Headers(res.headers);
      out.set(HOP_HEADER, `tries=${i + 1};ms=${Date.now() - started}`);
      return new Response(res.body, { status: res.status, headers: out });
    } catch {
      clearTimeout(timer);
      if (!ctrl.signal.aborted) break; // 바로 실패 = 홈 PC 꺼짐
      timedOut = true;
    }
  }
  const hop = { [HOP_HEADER]: `tries=${waits.length};ms=${Date.now() - started}` };
  // 홈 PC가 꺼져 있음(502) 또는 터널이 답하지 않음(504) → 앱은 "동기화 대기 중"으로 보여 준다
  return timedOut
    ? Response.json({ error: 'server_timeout' }, { status: 504, headers: hop })
    : Response.json({ error: 'server_unreachable' }, { status: 502, headers: hop });
}

/** 진단 헤더 (비밀 아님): tries=시도 횟수;ms=프록시에서 걸린 시간 */
export const HOP_HEADER = 'x-tp-hop';
/**
 * 서버 DB만 쓰는 빠른 경로 — 외부 API를 기다리지 않으므로 늦으면 터널 문제로 본다.
 * 알림 보내기(sendPush)는 기다리지 않고 보내므로 공유·제안도 빠르다
 */
const FAST_PATH =
  /^\/(api\/(sync|me|trips|usage|reviews|push|invites|public|admin|suggestions)|auth\/(providers|logout))(\/|$)/;
/** 빠른 경로가 헤더를 기다리는 시간 — 마지막은 조금 길게 (합계 15.5초, 앱 시간 제한 30초 안) */
const FAST_WAITS_MS = [2_500, 2_500, 2_500, 8_000];
/** 이보다 큰 본문은 다시 보내지 않는다 (서버 JSON 본문 한도 1MB) */
const RETRY_MAX_BODY = 1024 * 1024;
const LONG_TIMEOUT_MS = 90_000;

export const onRequest = (ctx: { request: Request; env: ProxyEnv }): Promise<Response> =>
  proxy(ctx.request, ctx.env);
