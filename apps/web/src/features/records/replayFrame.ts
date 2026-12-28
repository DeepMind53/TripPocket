/** 지도 출처 (OpenFreeMap 이용 조건) — 저장하는 그림·동영상 아래에도 넣는다 */
export const MAP_CREDIT = '© OpenFreeMap © OpenMapTiles © OpenStreetMap';

/** 지도 그림 + 아래 띠(여행 이름·지도 출처)를 한 장에 그린다 (2026-12-23 사용자 요청) */
export function drawFramed(
  ctx: CanvasRenderingContext2D,
  src: HTMLCanvasElement,
  title: string,
  /** 지도와 띠 사이에 더 그릴 것 (동영상의 동선) */
  over?: () => void,
): void {
  const { width: w, height: h } = ctx.canvas;
  ctx.drawImage(src, 0, 0, w, h);
  over?.();
  const s = w / 360;
  const bar = Math.round(34 * s);
  ctx.fillStyle = 'rgba(255,255,255,0.88)';
  ctx.fillRect(0, h - bar, w, bar);
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#1b2433';
  ctx.font = `600 ${Math.round(13 * s)}px system-ui, sans-serif`;
  ctx.textAlign = 'left';
  ctx.fillText(title, 10 * s, h - bar / 2, w * 0.45);
  ctx.fillStyle = '#5a6b85';
  ctx.font = `400 ${Math.round(9 * s)}px system-ui, sans-serif`;
  ctx.textAlign = 'right';
  ctx.fillText(MAP_CREDIT, w - 10 * s, h - bar / 2, w * 0.5);
}

/** 한 장짜리 (이미지 저장) */
export function framedCanvas(src: HTMLCanvasElement, title: string): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = src.width;
  c.height = src.height;
  const ctx = c.getContext('2d');
  if (ctx) drawFramed(ctx, src, title);
  return c;
}
