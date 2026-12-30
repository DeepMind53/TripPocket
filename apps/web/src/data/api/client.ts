import { reportLimit } from '../limitNotice';
/**
 * 홈 서버 API (같은 주소의 /api — Cloudflare Pages가 홈 서버로 전달, ADR-0006).
 * 서버가 없거나 꺼져 있어도 앱은 로컬로 동작 → 오류 대신 결과 종류로 돌려준다
 */
export type ApiResult<T> =
  | { ok: true; data: T }
  | {
      ok: false;
      reason: 'unauthorized' | 'offline' | 'error' | 'limit';
      status: number;
      /** 서버 JSON 오류의 error 값 */
      code?: string;
    };

/** 서버에 닿지 못했나 — 서버가 JSON 오류(code)로 답한 404·5xx는 닿은 것 */
export const unreachable = (r: ApiResult<unknown>): boolean =>
  !r.ok && r.reason === 'offline' && !r.code;

/**
 * 응답이 오지 않으면 끊는 시간 (2026-12-20 터널 멈춤). 서버 DB만 쓰는 빠른 경로는 프록시가 2.5초씩 다시 시도하므로(합계 15.5초) 20초,
 * AI·장소·사진처럼 원래 오래 걸리는 경로는 프록시 한도(90초)보다 길게. 목록은 functions/_proxy.ts FAST_PATH와 같게
 */
const FAST_PATH =
  /^\/(api\/(sync|me|trips|usage|reviews|push|invites|public|admin|suggestions)|auth\/(providers|logout))(\/|$)/;
/** 파일 올리기는 빠른 경로여도 길게 — 느린 회선에서 10MB 문서가 20초에 끊겨 끝내 안 올라갔다 (프록시도 큰 본문은 90초) */
const timeoutFor = (path: string, body: RequestInit['body']) =>
  FAST_PATH.test(path.split('?')[0]!) && !(body instanceof Blob) ? 20_000 : 95_000;

/** 요청 하나의 시간 (동기화 진단용 — data/sync/syncDiag.ts가 동기화하는 동안만 듣는다) */
export interface ApiTiming {
  path: string;
  status: number;
  ms: number;
  /** 서버 처리 시간 (server-timing 헤더) */
  serverMs?: number;
  /** 프록시 시도 횟수·걸린 시간 (x-tp-hop 헤더) */
  hop?: string;
}
let observer: ((t: ApiTiming) => void) | null = null;
export const setApiObserver = (fn: ((t: ApiTiming) => void) | null) => {
  observer = fn;
};

export async function api<T>(path: string, init: RequestInit = {}): Promise<ApiResult<T>> {
  const started = observer ? performance.now() : 0;
  let res: Response;
  try {
    res = await fetch(path, {
      // 응답이 오지 않으면 "동기화하는 중"에 멈춰 있지 않게 끊는다
      signal: AbortSignal.timeout(timeoutFor(path, init.body)),
      ...init,
      credentials: 'same-origin',
      headers: {
        accept: 'application/json',
        ...(init.body ? { 'content-type': 'application/json' } : {}),
        ...init.headers,
      },
    });
  } catch {
    observer?.({ path, status: 0, ms: Math.round(performance.now() - started) });
    return { ok: false, reason: 'offline', status: 0 };
  }
  if (observer) {
    const dur = /dur=([\d.]+)/.exec(res.headers.get('server-timing') ?? '')?.[1];
    observer({
      path,
      status: res.status,
      ms: Math.round(performance.now() - started),
      ...(dur ? { serverMs: Math.round(Number(dur)) } : {}),
      ...(res.headers.get('x-tp-hop') ? { hop: res.headers.get('x-tp-hop')! } : {}),
    });
  }
  // 서버가 없으면 개발 서버·Pages가 앱 HTML을 돌려준다 → 서버 없음으로
  const isJson = res.headers.get('content-type')?.includes('json') ?? false;
  // 본문이 깨졌거나 받는 중에 끊기면 json()이 예외를 던진다 → 오류 결과로 (화면 로딩 표시가 안 끝나던 원인, 2026-11-17)
  if (res.ok && isJson) {
    try {
      return { ok: true, data: (await res.json()) as T };
    } catch {
      return { ok: false, reason: 'offline', status: res.status };
    }
  }
  if (res.ok) return { ok: false, reason: 'offline', status: res.status };
  if (res.status === 401) return { ok: false, reason: 'unauthorized', status: 401 };
  // 사용량 한도(503 api_paused·429 daily_limit) → 이유를 팝업으로 (data/limitNotice.ts)
  const body: unknown = isJson ? await res.json().catch(() => null) : null;
  if (res.status === 429 || res.status === 503) {
    if (reportLimit(body)) return { ok: false, reason: 'limit', status: res.status };
  }
  // 서버가 알려 준 이유 (예: prices_quota) — 화면이 이유별로 다르게 보여 줄 때
  const err = (body as { error?: unknown } | null)?.error;
  const code = typeof err === 'string' ? { code: err } : {};
  // 502 = 홈 PC 꺼짐, 503 = 서버 아직 연결 안 함, 404(HTML) = 개발 중 서버 없음
  // (우리 서버가 JSON으로 답한 502·503은 서버는 켜져 있다 — code로 구분)
  if ([0, 404, 502, 503, 504].includes(res.status))
    return { ok: false, reason: 'offline', status: res.status, ...code };
  return { ok: false, reason: 'error', status: res.status, ...code };
}
