import { create } from 'zustand';
import { useAuth } from './authStore';
import { countUse } from '../shared/lib/usageCount';
import type { FallbackLink } from '../shared/lib/fallbackLinks';

/**
 * 사용량 한도로 서버가 거절했을 때 안내 팝업 (사용자 요청 2026-10-24).
 * - api_paused: 관리자가 멈췄거나 무료 사용량 자동 중지 (api = 외부 API id)
 * - daily_limit: 한 사람 하루 한도 (feature = ai | places_search | places_details)
 * 같은 이유는 이 기기에서 하루 한 번만 띄운다 (앱을 다시 열어도 그날은 다시 안 뜸, 2026-12-20 사용자 요청).
 * API 자동 중지(api_paused)는 서비스 전체 일이라 관리자에게만 — 한 사람 하루 한도는 본인에게 그대로
 */
export type LimitNotice =
  { kind: 'api_paused'; api: string } | { kind: 'daily_limit'; feature: string; limit?: number };

export const useLimitNotice = create<{ notice: LimitNotice | null; links: FallbackLink[] }>(() => ({
  notice: null,
  links: [],
}));

/** 지금 뜬 한도 안내에 "직접 보기" 페이지를 붙인다 (부른 쪽이 검색어 등을 알 때) */
export function attachFallback(links: FallbackLink[]): void {
  if (useLimitNotice.getState().notice) useLimitNotice.setState({ links });
}
const SHOWN_KEY = 'tp.limitShown';

/** 오늘(기기 날짜) 이미 띄운 이유 */
function shownToday(): { date: string; keys: string[] } {
  const d = new Date();
  const date = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  try {
    const saved = JSON.parse(localStorage.getItem(SHOWN_KEY) ?? 'null') as {
      date?: unknown;
      keys?: unknown;
    } | null;
    if (saved?.date === date && Array.isArray(saved.keys))
      return { date, keys: saved.keys.filter((k): k is string => typeof k === 'string') };
  } catch {
    // 저장소를 못 읽으면 처음 보는 것으로
  }
  return { date, keys: [] };
}

export function reportLimit(body: unknown): boolean {
  if (typeof body !== 'object' || body === null) return false;
  const b = body as { error?: unknown; api?: unknown; feature?: unknown; limit?: unknown };
  let notice: LimitNotice | null = null;
  if (b.error === 'api_paused') notice = { kind: 'api_paused', api: String(b.api ?? '') };
  else if (b.error === 'daily_limit')
    notice = {
      kind: 'daily_limit',
      feature: String(b.feature ?? ''),
      ...(typeof b.limit === 'number' ? { limit: b.limit } : {}),
    };
  if (!notice) return false;
  const key = notice.kind === 'api_paused' ? `p:${notice.api}` : `d:${notice.feature}`;
  // 한도에 걸린 횟수 — 유료로 더 쓰고 싶은 기능이 무엇인지 (ADR-0009)
  countUse(`limit.${key.replace(':', '.')}`);
  if (notice.kind === 'api_paused' && !useAuth.getState().me?.isAdmin) return true;
  const today = shownToday();
  if (today.keys.includes(key)) return true;
  try {
    localStorage.setItem(SHOWN_KEY, JSON.stringify({ ...today, keys: [...today.keys, key] }));
  } catch {
    // 저장이 안 되면 이번에만 띄운다
  }
  useLimitNotice.setState({ notice, links: [] });
  return true;
}

/** 시험용 */
export const resetLimitNotices = () => {
  localStorage.removeItem(SHOWN_KEY);
  useLimitNotice.setState({ notice: null, links: [] });
};
