import type { FxTarget } from '../domain/labWorld';

/**
 * 실험실 "환율 목표 알림" (2026-12-14): 목표 환율만 이 기기에 (금액 저장 없음, docs/12 — 동기화·백업 대상 아님).
 * notified = 마지막으로 알린 날짜 (하루 한 번만)
 */
export interface StoredFxTarget extends FxTarget {
  notified?: string;
}

const KEY = 'tp-fx-targets';
const MAX = 5;

const isTarget = (v: unknown): v is StoredFxTarget => {
  const o = v as Partial<StoredFxTarget> | null;
  return (
    !!o &&
    typeof o.currency === 'string' &&
    /^[A-Z]{3}$/.test(o.currency) &&
    typeof o.rate === 'number' &&
    o.rate > 0 &&
    typeof o.below === 'boolean'
  );
};

export function loadFxTargets(): StoredFxTarget[] {
  try {
    const v: unknown = JSON.parse(localStorage.getItem(KEY) ?? '[]');
    return Array.isArray(v) ? v.filter(isTarget).slice(0, MAX) : [];
  } catch {
    return [];
  }
}

export function saveFxTargets(list: readonly StoredFxTarget[]): void {
  try {
    if (list.length) localStorage.setItem(KEY, JSON.stringify(list.slice(0, MAX)));
    else localStorage.removeItem(KEY);
  } catch {
    // 저장 못 해도 이번 실행에서는 그대로
  }
}

/** 통화마다 하나 — 같은 통화는 바꾼다 */
export function putFxTarget(t: FxTarget): StoredFxTarget[] {
  const next = [t, ...loadFxTargets().filter((x) => x.currency !== t.currency)].slice(0, MAX);
  saveFxTargets(next);
  return next;
}

export const hasFxTargets = (): boolean => loadFxTargets().length > 0;
