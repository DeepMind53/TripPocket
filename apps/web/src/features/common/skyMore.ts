import type { SkyExtras } from '../../domain/skyScene';
import type { SkyColors, SkyHandle } from './skyExtras';

/**
 * 배경 더하기 (2026-12-16 사용자 요청 "분류별로 더"): 계절 별자리 · 해 질 녘 금성 · 크리스마스 썰매 · 우박 ·
 * 설날 연날리기 · 칠석/다나바타 (소원 종이 대나무 + 견우·직녀 별과 까치 다리).
 * 누르면: 별자리 선이 밝아짐 · 썰매 방울 반짝 · 연이 높이 · 소원 종이가 흔들 · 견우·직녀가 다가감
 */
const rand = (a: number, b: number) => a + Math.random() * (b - a);
const TAU = Math.PI * 2;

/** 오리온 (화면 비율, 왼쪽 위) — 별 7개 + 선 */
const ORION: readonly [number, number][] = [
  [0.14, 0.1],
  [0.3, 0.12],
  [0.19, 0.27],
  [0.22, 0.28],
  [0.25, 0.29],
  [0.13, 0.44],
  [0.32, 0.42],
];
const ORION_LINES: readonly [number, number][] = [
  [0, 2],
  [1, 4],
  [2, 3],
  [3, 4],
  [2, 5],
  [4, 6],
];
/** 여름 대삼각형 (직녀·견우·데네브) */
const SUMMER: readonly [number, number][] = [
  [0.2, 0.1],
  [0.38, 0.4],
  [0.5, 0.14],
];

interface Hail {
  x: number;
  y: number;
  vy: number;
  vx: number;
  bounces: number;
}
interface Kite {
  x: number;
  y: number;
  phase: number;
  color: string;
  boost: number;
}

export function createSkyMore(
  c: CanvasRenderingContext2D,
  x: SkyExtras,
  colors: SkyColors,
  dims: { w: () => number; h: () => number; floor: () => number },
): SkyHandle {
  const W = dims.w;
  const H = dims.h;
  const F = dims.floor;
  let starBoost = 0;
  let sleigh: { x: number; y: number } | null = null;
  let nextSleigh = rand(2, 6);
  let jingle = 0;
  const hail: Hail[] = [];
  const kites: Kite[] =
    x.festival === 'kites'
      ? [colors.red, colors.yellow, colors.purple].map((color, i) => ({
          x: 0.2 + i * 0.3,
          y: 0.2 + (i % 2) * 0.12,
          phase: rand(0, TAU),
          color,
          boost: 0,
        }))
      : [];
  let paperSwing = 0;
  /** 견우·직녀가 다가가는 정도 0~1 */
  let meet = 0;

  function step(dt: number) {
    starBoost = Math.max(0, starBoost - dt * 0.4);
    jingle = Math.max(0, jingle - dt);
    paperSwing *= 1 - Math.min(1, dt * 0.7);
    meet = Math.max(0, meet - dt * 0.08);
    if (x.santa) {
      nextSleigh -= dt;
      if (sleigh) {
        sleigh.x -= 55 * dt;
        sleigh.y += Math.sin(sleigh.x / 40) * 6 * dt;
        if (sleigh.x < -120) sleigh = null;
      } else if (nextSleigh <= 0) {
        sleigh = { x: W() + 40, y: rand(H() * 0.12, H() * 0.24) };
        nextSleigh = rand(14, 24);
      }
    }
    if (x.hail) {
      if (hail.length < 40 && Math.random() < dt * 25)
        hail.push({ x: rand(0, W()), y: -10, vy: rand(380, 520), vx: rand(-20, 20), bounces: 0 });
      for (let i = hail.length - 1; i >= 0; i--) {
        const h = hail[i]!;
        h.vy += 900 * dt;
        h.x += h.vx * dt;
        h.y += h.vy * dt;
        if (h.y >= F() - 2) {
          h.y = F() - 2;
          h.vy = -h.vy * 0.35;
          h.vx = rand(-60, 60);
          if (++h.bounces > 2) hail.splice(i, 1);
        }
      }
    }
    for (const k of kites) k.boost = Math.max(0, k.boost - dt * 0.3);
  }

  function back(t: number) {
    if (x.constellation) drawConstellation(t);
    if (x.eveningStar) drawEveningStar(t);
    if (x.festival === 'tanabata') drawLovers(t);
    if (sleigh) drawSleigh(sleigh, t);
    c.globalAlpha = 1;
  }

  function front(t: number) {
    for (const k of kites) drawKite(k, t);
    if (x.festival === 'tanabata') drawBamboo(t);
    // 우박: 얼음 알갱이 (밝은 화면에서도 보이게 테두리)
    c.lineWidth = 1;
    for (const h of hail) {
      dot(h.x, h.y, 2.8, colors.frost, 0.9);
      c.globalAlpha = 0.5;
      c.strokeStyle = colors.ink;
      c.stroke();
    }
    c.globalAlpha = 1;
  }

  function dot(px: number, py: number, r: number, color: string, a: number) {
    c.globalAlpha = a;
    c.fillStyle = color;
    c.beginPath();
    c.arc(px, py, r, 0, TAU);
    c.fill();
  }

  function drawConstellation(t: number) {
    const pts = (x.constellation === 'orion' ? ORION : SUMMER).map(
      ([px, py]) => [px * W(), py * H()] as const,
    );
    const lines: readonly [number, number][] =
      x.constellation === 'orion'
        ? ORION_LINES
        : [
            [0, 1],
            [1, 2],
            [2, 0],
          ];
    c.globalAlpha = 0.3 + starBoost * 0.4;
    c.strokeStyle = colors.star;
    c.lineWidth = 0.8;
    c.beginPath();
    for (const [a, b] of lines) {
      c.moveTo(pts[a]![0], pts[a]![1]);
      c.lineTo(pts[b]![0], pts[b]![1]);
    }
    c.stroke();
    pts.forEach(([px, py], i) =>
      dot(px, py, 1.8 + (i % 3 === 0 ? 0.6 : 0), colors.star, 0.6 + Math.sin(t * 2 + i) * 0.2),
    );
  }

  /** 저녁별: 반짝이는 네 갈래 별 (2026-12-17 사용자 요청 — 둥근 점은 별로 보이지 않았다) */
  function drawEveningStar(t: number) {
    const px = W() * 0.12;
    const py = F() * 0.62;
    const twinkle = 1 + Math.sin(t * 1.5) * 0.12;
    const long = 11 * twinkle;
    const short = 5 * twinkle;
    c.globalAlpha = 0.85;
    c.fillStyle = colors.star;
    c.beginPath();
    // 오목한 네 갈래 별 — 꼭짓점 사이를 가운데 쪽으로 휘게
    for (let k = 0; k < 4; k++) {
      const a = (k / 4) * Math.PI * 2 - Math.PI / 2;
      const tip = [px + Math.cos(a) * long, py + Math.sin(a) * long] as const;
      if (k === 0) c.moveTo(tip[0], tip[1]);
      else c.lineTo(tip[0], tip[1]);
      const mid = a + Math.PI / 4;
      c.quadraticCurveTo(
        px + Math.cos(mid) * short * 0.35,
        py + Math.sin(mid) * short * 0.35,
        px + Math.cos(a + Math.PI / 2) * long,
        py + Math.sin(a + Math.PI / 2) * long,
      );
    }
    c.closePath();
    c.fill();
    c.globalAlpha = 1;
  }

  /** 견우·직녀 별과 그 사이 까치 다리 (누르면 다가감) */
  function drawLovers(t: number) {
    const gap = 1 - meet * 0.6;
    const cx = W() * 0.45;
    const cy = H() * 0.2;
    const half = W() * 0.22 * gap;
    const a = [cx - half, cy] as const;
    const b = [cx + half, cy + 20] as const;
    for (const [px, py] of [a, b]) {
      const g = c.createRadialGradient(px, py, 0, px, py, 12);
      g.addColorStop(0, colors.star);
      g.addColorStop(1, 'transparent');
      c.globalAlpha = 0.8;
      c.fillStyle = g;
      c.fillRect(px - 12, py - 12, 24, 24);
      dot(px, py, 2.6, colors.star, 1);
    }
    // 까치 다리: 작은 V자 새들이 둥글게
    c.strokeStyle = colors.ink;
    c.lineWidth = 1.2;
    for (let k = 1; k < 8; k++) {
      const f = k / 8;
      const px = a[0] + (b[0] - a[0]) * f;
      const py = a[1] + (b[1] - a[1]) * f - Math.sin(f * Math.PI) * 26;
      const flap = Math.sin(t * 8 + k) * 2;
      c.globalAlpha = 0.45;
      c.beginPath();
      c.moveTo(px - 5, py - 2 + flap);
      c.lineTo(px, py);
      c.lineTo(px + 5, py - 2 + flap);
      c.stroke();
    }
  }

  /** 대나무 가지와 색 소원 종이 (왼쪽 아래) */
  function drawBamboo(t: number) {
    const x0 = 14;
    const floor = F();
    c.globalAlpha = 0.45;
    c.strokeStyle = colors.ink;
    c.lineWidth = 3;
    c.beginPath();
    c.moveTo(x0, floor);
    c.quadraticCurveTo(x0 + 10, floor - 120, x0 + 40, floor - 210);
    c.stroke();
    const papers = [colors.red, colors.yellow, colors.purple, colors.aurora, colors.lantern];
    for (let k = 0; k < 7; k++) {
      const f = 0.25 + k * 0.1;
      const px = x0 + 10 + f * 30 + (k % 2 ? 16 : -4);
      const py = floor - f * 210;
      const sw = Math.sin(t * 1.8 + k) * (0.1 + paperSwing * 0.5);
      c.save();
      c.translate(px, py);
      c.rotate(sw);
      c.globalAlpha = 0.6;
      c.fillStyle = papers[k % papers.length]!;
      c.fillRect(-3, 0, 6, 18);
      c.restore();
    }
  }

  function drawSleigh(s: { x: number; y: number }, t: number) {
    c.globalAlpha = 0.55;
    c.fillStyle = colors.ink;
    // 순록 두 마리
    for (let k = 0; k < 2; k++) {
      const rx = s.x - 34 - k * 26;
      const bob = Math.sin(t * 6 + k) * 2;
      c.beginPath();
      c.ellipse(rx, s.y + bob, 9, 3.5, 0, 0, TAU);
      c.fill();
      c.fillRect(rx - 12, s.y - 6 + bob, 3, 6);
      c.strokeStyle = colors.ink;
      c.lineWidth = 1;
      c.beginPath();
      c.moveTo(rx - 11, s.y - 6 + bob);
      c.lineTo(rx - 15, s.y - 11 + bob);
      c.moveTo(rx - 11, s.y - 6 + bob);
      c.lineTo(rx - 8, s.y - 11 + bob);
      for (const lx of [-6, 4]) {
        c.moveTo(rx + lx, s.y + 2 + bob);
        c.lineTo(rx + lx + Math.sin(t * 10 + k) * 2, s.y + 7 + bob);
      }
      c.stroke();
    }
    // 고삐
    c.beginPath();
    c.moveTo(s.x - 4, s.y);
    c.lineTo(s.x - 26, s.y);
    c.stroke();
    // 썰매 + 선물 자루
    c.beginPath();
    c.moveTo(s.x - 4, s.y - 2);
    c.lineTo(s.x + 18, s.y - 2);
    c.lineTo(s.x + 22, s.y - 10);
    c.lineTo(s.x + 24, s.y + 5);
    c.lineTo(s.x - 2, s.y + 5);
    c.closePath();
    c.fill();
    dot(s.x + 12, s.y - 7, 5, colors.red, 0.7);
    if (jingle > 0)
      for (let k = 0; k < 6; k++)
        dot(s.x + rand(-40, 30), s.y + rand(-14, 14), 1.4, colors.yellow, jingle);
  }

  function drawKite(k: Kite, t: number) {
    const kx = k.x * W() + Math.sin(t * 0.7 + k.phase) * 14;
    const ky = (k.y - k.boost * 0.1) * H() + Math.cos(t * 0.9 + k.phase) * 8;
    // 연줄 (아래로)
    c.globalAlpha = 0.3;
    c.strokeStyle = colors.ink;
    c.lineWidth = 0.7;
    c.beginPath();
    c.moveTo(kx, ky + 12);
    c.quadraticCurveTo(kx + 30, ky + 160, kx + 10, F());
    c.stroke();
    // 방패연 모양 (네모 + 가운데 구멍)
    c.save();
    c.translate(kx, ky);
    c.rotate(Math.sin(t * 1.3 + k.phase) * 0.15);
    c.globalAlpha = 0.65;
    c.fillStyle = k.color;
    c.fillRect(-11, -14, 22, 28);
    c.globalCompositeOperation = 'destination-out';
    c.beginPath();
    c.arc(0, 0, 4, 0, TAU);
    c.fill();
    c.globalCompositeOperation = 'source-over';
    // 꼬리
    c.globalAlpha = 0.5;
    c.strokeStyle = k.color;
    c.lineWidth = 2;
    c.beginPath();
    c.moveTo(-6, 14);
    for (let s = 1; s <= 5; s++) c.lineTo(-6 + Math.sin(t * 4 + s) * 5, 14 + s * 9);
    c.stroke();
    c.restore();
  }

  function tap(px: number, py: number): boolean {
    if (sleigh && Math.abs(px - sleigh.x + 20) < 60 && Math.abs(py - sleigh.y) < 24) {
      jingle = 1.2;
      return true;
    }
    for (const k of kites) {
      if (Math.hypot(px - k.x * W(), py - k.y * H()) < 30) {
        k.boost = 1;
        return true;
      }
    }
    if (x.festival === 'tanabata') {
      if (px < 90 && py > F() - 230) paperSwing = 1;
      else meet = 1;
      return true;
    }
    if (x.constellation && py < H() * 0.5) {
      starBoost = 1;
      return false; // 별똥별도 같이 (뒤 레이어가 받는다)
    }
    return false;
  }

  return { step, back, front, tap };
}
