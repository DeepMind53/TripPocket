import { setApiObserver, type ApiTiming } from '../api/client';
import { useAuth } from '../authStore';

/**
 * 동기화 진단 (2026-12-21 사용자 요청 — "동기화하는 중"이 오래 걸리는 곳 찾기).
 * 한 번 돌 때마다 단계별 시간(올리기·받기·설정·후기·사용량)과 요청별 시간(전체·프록시 시도·서버 처리)을 모은다.
 * 관리자 계정이거나 localStorage `tp.syncDebug`가 '1'이면 콘솔에 표로 찍고, 최근 5번은 `window.tpSyncDiag()`로 본다.
 * 주소·좌표·일정 내용은 담지 않는다 (요청 경로와 시간만)
 */
export interface SyncDiagRun {
  startedAt: string;
  totalMs: number;
  result: string;
  steps: { name: string; ms: number; note?: string }[];
  requests: ApiTiming[];
}

const KEEP = 5;
const runs: SyncDiagRun[] = [];

export function startDiag(): {
  step<T>(name: string, fn: () => Promise<T>, note?: (r: T) => string): Promise<T>;
  count(key: string, n?: number): void;
  end(result: string): void;
} {
  const t0 = performance.now();
  const run: SyncDiagRun = {
    startedAt: new Date().toISOString(),
    totalMs: 0,
    result: '',
    steps: [],
    requests: [],
  };
  const counts: Record<string, number> = {};
  setApiObserver((t) => run.requests.push(t));
  return {
    async step(name, fn, note) {
      const s = performance.now();
      const n0 = run.requests.length;
      try {
        const r = await fn();
        run.steps.push({
          name,
          ms: Math.round(performance.now() - s),
          note: [note?.(r), `요청 ${run.requests.length - n0}`].filter(Boolean).join(' · '),
        });
        return r;
      } catch (e) {
        run.steps.push({ name, ms: Math.round(performance.now() - s), note: `예외 ${String(e)}` });
        throw e;
      }
    },
    count(key, n = 1) {
      counts[key] = (counts[key] ?? 0) + n;
    },
    end(result) {
      setApiObserver(null);
      run.totalMs = Math.round(performance.now() - t0);
      run.result = [result, ...Object.entries(counts).map(([k, v]) => `${k} ${v}`)].join(' · ');
      runs.push(run);
      if (runs.length > KEEP) runs.shift();
      if (verbose()) print(run);
    },
  };
}

export const recentDiag = (): readonly SyncDiagRun[] => runs;

function verbose(): boolean {
  if (useAuth.getState().me?.isAdmin) return true;
  try {
    return localStorage.getItem('tp.syncDebug') === '1';
  } catch {
    return false;
  }
}

function print(run: SyncDiagRun): void {
  console.groupCollapsed(`[sync] ${run.totalMs}ms · ${run.result}`);
  console.table(run.steps);
  console.table(
    run.requests.map((r) => ({
      path: r.path.split('?')[0],
      status: r.status,
      ms: r.ms,
      server: r.serverMs ?? '',
      // 전체 - 서버 = 기기↔Cloudflare↔터널에서 쓴 시간
      network: r.serverMs === undefined ? '' : r.ms - r.serverMs,
      hop: r.hop ?? '',
    })),
  );
  console.groupEnd();
}

// 콘솔에서 최근 기록 보기: tpSyncDiag()
declare global {
  interface Window {
    tpSyncDiag?: () => readonly SyncDiagRun[];
  }
}
if (typeof window !== 'undefined') window.tpSyncDiag = recentDiag;
