/**
 * 기능 사용 횟수 세기 (ADR-0009) — 기기에만 모아 두고 data/usageStats.ts가 동기화 뒤에 보낸다.
 * 이름은 정해진 영문 이름뿐: 입력 내용·장소·위치·id는 넣지 않는다
 */
const KEY = 'tp-usage';
export type Counts = Record<string, Record<string, number>>;

/** 한국 날짜 — 서버 통계와 같은 기준 */
export const usageToday = () => new Date(Date.now() + 9 * 3_600_000).toISOString().slice(0, 10);

export function loadUsage(): Counts {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? '{}') as Counts;
  } catch {
    return {};
  }
}
export function saveUsage(c: Counts): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(c));
  } catch {
    // 저장 못 하면 이번 횟수는 버린다
  }
}

/** 공유 링크·초대 주소 뒤 조각은 비밀 토큰이다 — 통계 이름에 넣지 않는다 (/s/:shareId, /invite/:token) */
const TOKEN_AFTER = new Set(['s', 'invite']);

/** 화면 경로 → 통계 이름 ("/trips/0192…/day" → "screen:/trips/:id/day") */
export function screenName(pathname: string): string {
  const segs = pathname.split('/');
  const path = segs
    .map((s, i) =>
      /^[0-9a-f-]{16,}$/i.test(s) || /^\d+$/.test(s) || (i === 2 && TOKEN_AFTER.has(segs[1] ?? ''))
        ? ':id'
        : s,
    )
    .join('/');
  return `screen:${path === '' ? '/' : path}`.slice(0, 60);
}

/** 센 기능을 함께 받을 곳 (관찰 기록, ADR-0015 — 관찰 대상일 때만 연결) */
let listener: ((name: string) => void) | null = null;
export function onCountUse(fn: ((name: string) => void) | null): void {
  listener = fn;
}

export function countUse(name: string, n = 1): void {
  if (!/^[a-z][a-zA-Z0-9_.:/-]{0,59}$/.test(name)) return;
  listener?.(name);
  const c = loadUsage();
  const d = (c[usageToday()] ??= {});
  // 그날 처음 쓴 기능이면 "쓴 기기 수"도 하나 (몇 명이 쓰는지 — 횟수와 따로, 2026-11-02)
  const reach = `reach.${name}`.slice(0, 60);
  if (!d[name] && !d[reach]) d[reach] = 1;
  d[name] = (d[name] ?? 0) + n;
  saveUsage(c);
}
