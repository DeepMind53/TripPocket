/**
 * 시작점에서 처음으로 떨어진 점 쪽을 가리키는 작은 삼각형 (SVG path) — 선 위, 시작점 원 바로 바깥.
 * 모든 점이 시작점과 겹치면 없음
 */
export function startArrow(xy: readonly (readonly [number, number])[]): string | null {
  const [x0, y0] = xy[0]!;
  const next = xy.slice(1).find(([x, y]) => Math.hypot(x - x0, y - y0) >= 6);
  if (!next) return null;
  const len = Math.hypot(next[0] - x0, next[1] - y0);
  const [ux, uy] = [(next[0] - x0) / len, (next[1] - y0) / len];
  // 화살 끝은 시작점에서 6.5px(구간이 짧으면 구간의 3/4), 길이 3px, 폭 2.4px
  const tip = Math.min(6.5, len * 0.75);
  const [tx, ty] = [x0 + ux * tip, y0 + uy * tip];
  const [bx, by] = [tx - ux * 3, ty - uy * 3];
  const f = (n: number) => n.toFixed(1);
  return `M${f(tx)} ${f(ty)}L${f(bx - uy * 1.2)} ${f(by + ux * 1.2)}L${f(bx + uy * 1.2)} ${f(by - ux * 1.2)}Z`;
}
