import { choseong } from '@trippocket/shared';

/**
 * 실험실 "초성으로 찾기" (2026-12-14): 검색어가 초성(ㄱ~ㅎ)만이면 글자의 초성과 견준다.
 * 초성만 친 것이 아니면 false — 보통 검색은 원래 방식 그대로
 */
export const isChosungQuery = (q: string): boolean => /^[ㄱ-ㅎ]+$/.test(q.replace(/\s+/g, ''));

export function matchesChosung(query: string, text: string): boolean {
  const q = query.replace(/\s+/g, '');
  if (!isChosungQuery(q)) return false;
  return choseong(text.replace(/\s+/g, '')).includes(q);
}
