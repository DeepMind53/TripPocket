/** 값이 같은가 — 객체는 칸 순서와 상관없이, 없는 칸과 undefined는 같게 본다 */
export function sameValue(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true;
  if (typeof a !== 'object' || typeof b !== 'object' || !a || !b) return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  const [x, y] = [a as Record<string, unknown>, b as Record<string, unknown>];
  return [...new Set([...Object.keys(x), ...Object.keys(y)])].every((k) => sameValue(x[k], y[k]));
}

/**
 * 처음 연 값과 달라진 칸만. 편집 폼이 모든 칸을 저장하면 폼을 연 사이 다른 기기에서 바뀐 칸이
 * 옛 값으로 돌아간다 — 사용자가 고친 칸만 저장소에 넘긴다 (비운 칸은 undefined로 남는다)
 */
export function changedFields<T extends object>(next: T, first: object): Partial<T> {
  const old = first as Record<string, unknown>;
  return Object.fromEntries(
    Object.entries(next).filter(([k, v]) => !sameValue(v, old[k])),
  ) as Partial<T>;
}
