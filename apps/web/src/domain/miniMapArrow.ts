/**
 * 시작점에서 처음으로 떨어진 점 쪽을 가리키는 작은 삼각형 (SVG path) — 선 위, 시작점 원 바로 바깥.
 * 모든 점이 시작점과 겹치면 없음
 */
export function startArrow(xy: readonly (readonly [number, number])[]): string | null {
  const [x0, y0] = xy[0]!;
  const next = xy.slice(1).find(([x, y]) => Math.hypot(x - x0, y - y0) >= 8);
  if (!next) return null;
  const len = Math.hypot(next[0] - x0, next[1] - y0);
  const [ux, uy] = [(next[0] - x0) / len, (next[1] - y0) / len];
  // 화살 끝은 시작점에서 10px(구간이 짧으면 구간의 4/5), 길이 5px, 폭 5px — 3px였을 땐 휴대폰에서 끝이 안 보였다
  // (2026-12-16 사용자 요청 "화살표 끝이 잘 보이게 굵게"). 밑변은 시작점 원(반지름 2.2) 바깥에
  const tip = Math.max(Math.min(10, len * 0.8), 7.8);
  const [tx, ty] = [x0 + ux * tip, y0 + uy * tip];
  const [bx, by] = [tx - ux * 5, ty - uy * 5];
  const f = (n: number) => n.toFixed(1);
  return `M${f(tx)} ${f(ty)}L${f(bx - uy * 2.5)} ${f(by + ux * 2.5)}L${f(bx + uy * 2.5)} ${f(by - ux * 2.5)}Z`;
}
