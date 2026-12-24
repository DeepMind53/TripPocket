/**
 * 박 수 맞춤 수량 (실험실 5차 2026-12-24): 템플릿을 넣을 때 날마다 쓰는 준비물에 "×N".
 * N = 박 수 + 1, 빨래를 생각해 7까지. 2박 미만이면 그대로
 */
const DAILY = /속옷|양말|내복|티셔츠|마스크/;
export const MAX_QTY = 7;

export function nightQtyOf(nights: number): number | null {
  return nights >= 2 ? Math.min(nights + 1, MAX_QTY) : null;
}

/**
 * @param have 이미 목록에 있는 글 — 같은 준비물이 있으면 바꾸지 않는다 (겹쳐 들어가지 않게)
 */
export function withNightQty<T extends { text: string }>(
  entries: readonly T[],
  nights: number,
  have: readonly string[] = [],
): T[] {
  const n = nightQtyOf(nights);
  if (!n) return [...entries];
  const owned = new Set(have.map((h) => h.replace(/\s*×\d+$/, '')));
  return entries.map((e) =>
    DAILY.test(e.text) && !/×\d+$/.test(e.text) && !owned.has(e.text)
      ? { ...e, text: `${e.text} ×${n}` }
      : e,
  );
}
