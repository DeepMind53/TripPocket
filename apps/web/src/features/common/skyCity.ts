import type { SkyExtras } from '../../domain/skyScene';
import type { SkyColors, SkyHandle } from './skyExtras';

/**
 * 도시·공통 배경 그리기 (2026-12-15 사용자 요청 "아이디어 더 다양하게 · 도시별 · 공통 배경") — weatherEngine이 부른다.
 * 공통: 해 뜰 녘·질 녘 노을 · 은하수 · 인공위성 · 여행 첫날·마지막 날 비행기 · 나비·잠자리 · 반딧불이 · 갈매기 · 야자수
 * 도시·명절: 불꽃놀이 · 레이저 쇼 · 에펠탑 반짝임 · 항구 불빛 · 열기구 · 핼러윈 박쥐 · 디왈리 등잔 · 홀리 색가루 ·
 *   빙등 · 종이 등 줄
 * 누르면: 불꽃이 그 자리에서 · 반딧불이·나비가 흩어짐 · 갈매기 날갯짓 · 비행기 한 바퀴 · 열기구 불꽃 · 색가루 팡 · 등이 흔들 ·
 *   레이저 색 바꿈
 */
const rand = (a: number, b: number) => a + Math.random() * (b - a);
const TAU = Math.PI * 2;

interface Mover {
  x: number;
  y: number;
  vx: number;
  vy: number;
  phase: number;
  boost: number;
}
interface Spark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  color: string;
}
interface Rocket {
  x: number;
  y: number;
  vy: number;
  top: number;
  color: string;
}
interface Puff {
  x: number;
  y: number;
  r: number;
  life: number;
  color: string;
}

export function createCitySky(
  c: CanvasRenderingContext2D,
  extras: SkyExtras,
  colors: SkyColors,
  dims: { w: () => number; h: () => number; floor: () => number },
  night: boolean,
): SkyHandle {
  const W = dims.w;
  const H = dims.h;
  const F = dims.floor;
  const palette = [colors.red, colors.yellow, colors.purple, colors.aurora, colors.lantern];
  const fest = extras.festival;

  // ── 만들기 ──
  const milky = extras.milkyWay
    ? Array.from({ length: 140 }, () => {
        const f = Math.random();
        return {
          f,
          off: (Math.random() - 0.5) * (0.05 + Math.random() * 0.08),
          r: rand(0.4, 1.2),
          phase: rand(0, TAU),
        };
      })
    : [];
  let sat: Mover | null = null;
  let nextSat = rand(6, 20);
  let plane: Mover | null = null;
  let nextPlane = rand(1, 4);
  let loop = 0;
  const flies: Mover[] = extras.fireflies
    ? Array.from({ length: 16 }, () => ({
        x: rand(0, W()),
        y: rand(F() * 0.45, F() - 10),
        vx: 0,
        vy: 0,
        phase: rand(0, TAU),
        boost: 0,
      }))
    : [];
  const bugs: Mover[] = extras.bugs
    ? Array.from({ length: extras.bugs === 'butterfly' ? 3 : 4 }, () => ({
        x: rand(0, W()),
        y: rand(H() * 0.3, F() * 0.85),
        vx: rand(-30, 30),
        vy: 0,
        phase: rand(0, TAU),
        boost: 0,
      }))
    : [];
  const gulls: Mover[] = [];
  let nextGull = rand(1, 5);
  const balloons: Mover[] = extras.balloons
    ? Array.from({ length: 5 }, (_, i) => ({
        x: (i + 0.5) * (W() / 5) + rand(-20, 20),
        y: rand(H() * 0.2, F() * 0.7),
        vx: rand(3, 7),
        vy: -rand(3, 8),
        phase: rand(0.7, 1.2),
        boost: 0,
      }))
    : [];
  const bats: Mover[] = [];
  let nextBat = 1;
  const sparks: Spark[] = [];
  const rockets: Rocket[] = [];
  let nextRocket = 0.5;
  const puffs: Puff[] = [];
  let nextPuff = 1;
  let lanternSwing = 0;
  let laserHue = 0;

  const burst = (x: number, y: number, color: string) => {
    if (sparks.length > 260) return;
    const n = 26;
    for (let k = 0; k < n; k++) {
      const a = (k / n) * TAU;
      const v = rand(60, 110);
      sparks.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: rand(1, 1.5), color });
    }
  };
  const launch = (x?: number) =>
    rockets.push({
      x: x ?? rand(W() * 0.15, W() * 0.85),
      y: F(),
      vy: -rand(260, 340),
      top: rand(H() * 0.12, H() * 0.35),
      color: palette[Math.floor(Math.random() * palette.length)]!,
    });

  // ── 움직이기 ──
  function step(dt: number, t: number) {
    const w = W();
    const floor = F();
    if (extras.satellite) {
      nextSat -= dt;
      if (sat) {
        sat.x += sat.vx * dt;
        sat.y += sat.vy * dt;
        if (sat.x > w + 10) sat = null;
      } else if (nextSat <= 0) {
        sat = {
          x: -10,
          y: rand(H() * 0.08, H() * 0.3),
          vx: rand(14, 22),
          vy: rand(-2, 2),
          phase: 0,
          boost: 0,
        };
        nextSat = rand(40, 80);
      }
    }
    if (extras.plane) {
      nextPlane -= dt;
      if (plane) {
        plane.x += (plane.vx + plane.boost) * dt;
        plane.boost *= 1 - Math.min(1, dt);
        if (loop > 0) loop = Math.max(0, loop - dt / 1.6);
        if (plane.x > w + 60) plane = null;
      } else if (nextPlane <= 0) {
        plane = {
          x: -60,
          y: rand(H() * 0.1, H() * 0.22),
          vx: rand(36, 48),
          vy: 0,
          phase: 0,
          boost: 0,
        };
        nextPlane = rand(25, 45);
      }
    }
    for (const f of flies) {
      f.x += (Math.sin(t * 0.7 + f.phase) * 14 + f.vx) * dt;
      f.y += (Math.cos(t * 0.9 + f.phase * 1.3) * 10 + f.vy) * dt;
      f.vx *= 1 - Math.min(1, dt * 1.5);
      f.vy *= 1 - Math.min(1, dt * 1.5);
      if (f.x < -10) f.x = w + 10;
      if (f.x > w + 10) f.x = -10;
      f.y = Math.max(H() * 0.3, Math.min(floor - 6, f.y));
    }
    for (const b of bugs) {
      const flutter = extras.bugs === 'butterfly' ? Math.sin(t * 3 + b.phase) * 30 : 0;
      b.x += (b.vx + b.boost * Math.sign(b.vx || 1)) * dt;
      b.y += (Math.sin(t * 1.1 + b.phase) * 18 + flutter * 0.3 - b.boost * 0.3) * dt;
      b.boost *= 1 - Math.min(1, dt);
      if (Math.random() < dt * 0.3) b.vx = rand(-40, 40);
      if (b.x < -20) b.x = w + 20;
      if (b.x > w + 20) b.x = -20;
      b.y = Math.max(H() * 0.15, Math.min(floor - 20, b.y));
    }
    if (extras.seagulls) {
      nextGull -= dt;
      if (nextGull <= 0 && gulls.length < 3) {
        const dir = Math.random() < 0.5 ? 1 : -1;
        gulls.push({
          x: dir === 1 ? -30 : w + 30,
          y: rand(H() * 0.12, H() * 0.4),
          vx: dir * rand(28, 45),
          vy: 0,
          phase: rand(0, TAU),
          boost: 0,
        });
        nextGull = rand(6, 14);
      }
      for (let i = gulls.length - 1; i >= 0; i--) {
        const g = gulls[i]!;
        g.x += g.vx * (1 + g.boost) * dt;
        g.y += (Math.sin(t * 0.8 + g.phase) * 8 - g.boost * 30) * dt;
        g.boost *= 1 - Math.min(1, dt * 0.8);
        if (g.x < -40 || g.x > w + 40) gulls.splice(i, 1);
      }
    }
    for (const b of balloons) {
      b.x += b.vx * dt;
      b.y += (b.vy - b.boost * 20) * dt;
      b.boost *= 1 - Math.min(1, dt * 0.7);
      if (b.x > w + 40) b.x = -40;
      if (b.y < -60) b.y = floor;
    }
    if (fest === 'bats') {
      nextBat -= dt;
      if (nextBat <= 0 && bats.length < 4) {
        bats.push({
          x: -20,
          y: rand(H() * 0.08, H() * 0.3),
          vx: rand(60, 90),
          vy: 0,
          phase: rand(0, TAU),
          boost: 0,
        });
        nextBat = rand(2, 6);
      }
      for (let i = bats.length - 1; i >= 0; i--) {
        const b = bats[i]!;
        b.x += b.vx * dt;
        b.y += Math.sin(t * 4 + b.phase) * 40 * dt;
        if (b.x > w + 30) bats.splice(i, 1);
      }
    }
    if (fest === 'fireworks') {
      nextRocket -= dt;
      if (nextRocket <= 0) {
        launch();
        nextRocket = rand(1.2, 3);
      }
    }
    for (let i = rockets.length - 1; i >= 0; i--) {
      const r = rockets[i]!;
      r.y += r.vy * dt;
      if (r.y <= r.top) {
        burst(r.x, r.y, r.color);
        rockets.splice(i, 1);
      }
    }
    for (let i = sparks.length - 1; i >= 0; i--) {
      const s = sparks[i]!;
      s.vy += 50 * dt;
      s.vx *= 1 - Math.min(1, dt * 0.9);
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.life -= dt;
      if (s.life <= 0) sparks.splice(i, 1);
    }
    if (fest === 'holi') {
      nextPuff -= dt;
      if (nextPuff <= 0) {
        puffs.push({
          x: rand(0, w),
          y: rand(floor * 0.5, floor - 20),
          r: 10,
          life: 2.5,
          color: palette[Math.floor(Math.random() * palette.length)]!,
        });
        nextPuff = rand(1.5, 3.5);
      }
    }
    for (let i = puffs.length - 1; i >= 0; i--) {
      const p = puffs[i]!;
      p.r += dt * 40;
      p.life -= dt;
      if (p.life <= 0) puffs.splice(i, 1);
    }
    lanternSwing *= 1 - Math.min(1, dt * 0.7);
  }

  // ── 그리기 (뒤) ──
  function back(t: number) {
    if (extras.glow) drawGlow();
    if (milky.length) drawMilky(t);
    if (sat) dot(sat.x, sat.y, 1.6, colors.star, 0.8);
    if (extras.laser) drawLaser(t);
    for (const b of balloons) drawBalloon(b);
    for (const g of gulls) drawGull(g, t);
    for (const b of bats) drawBat(b, t);
    if (plane) drawPlane(plane, t);
    c.globalAlpha = 1;
  }

  function dot(x: number, y: number, r: number, color: string, a: number) {
    c.globalAlpha = a;
    c.fillStyle = color;
    c.beginPath();
    c.arc(x, y, r, 0, TAU);
    c.fill();
  }

  function drawGlow() {
    const floor = F();
    const g = c.createLinearGradient(0, floor * 0.35, 0, floor);
    g.addColorStop(0, 'transparent');
    g.addColorStop(0.6, extras.glow === 'dusk' ? colors.red : colors.yellow);
    g.addColorStop(1, colors.lantern);
    c.globalAlpha = 0.16;
    c.fillStyle = g;
    c.fillRect(0, floor * 0.35, W(), floor * 0.65);
  }

  function drawMilky(t: number) {
    const w = W();
    const h = H();
    // 왼쪽 아래 → 오른쪽 위로 비스듬한 띠
    for (const s of milky) {
      const x = s.f * w;
      const y = h * (0.5 - s.f * 0.42) + s.off * h;
      dot(x, y, s.r, colors.star, 0.4 + Math.sin(t * 1.5 + s.phase) * 0.15);
    }
  }

  function drawLaser(t: number) {
    const w = W();
    const floor = F();
    c.lineWidth = 2;
    c.lineCap = 'round';
    for (let k = 0; k < 5; k++) {
      const x0 = w * (0.15 + k * 0.17);
      const a = -Math.PI / 2 + Math.sin(t * 0.8 + k * 1.3) * 0.5;
      const len = floor * 0.8;
      c.globalAlpha = 0.22;
      c.strokeStyle = palette[(k + laserHue) % palette.length]!;
      c.beginPath();
      c.moveTo(x0, floor);
      c.lineTo(x0 + Math.cos(a) * len, floor + Math.sin(a) * len);
      c.stroke();
    }
  }

  function drawBalloon(b: Mover) {
    const s = 12 * b.phase;
    c.globalAlpha = 0.55;
    c.fillStyle = palette[Math.floor(b.x + b.phase * 10) % palette.length] ?? colors.red;
    c.beginPath();
    c.arc(b.x, b.y, s, Math.PI * 0.85, Math.PI * 2.15);
    c.lineTo(b.x + s * 0.35, b.y + s * 1.25);
    c.lineTo(b.x - s * 0.35, b.y + s * 1.25);
    c.closePath();
    c.fill();
    c.fillStyle = colors.ink;
    c.fillRect(b.x - s * 0.28, b.y + s * 1.45, s * 0.56, s * 0.4);
    if (b.boost > 0.1) dot(b.x, b.y + s * 1.3, 3 * b.boost, colors.lantern, 0.8);
  }

  function drawGull(g: Mover, t: number) {
    const flap = Math.sin(t * (4 + g.boost * 8) + g.phase) * 4;
    const d = Math.sign(g.vx);
    c.globalAlpha = 0.55;
    c.strokeStyle = colors.ink;
    c.lineWidth = 1.5;
    c.lineCap = 'round';
    c.beginPath();
    c.moveTo(g.x - 11 * d, g.y - 1 + flap);
    c.quadraticCurveTo(g.x - 5 * d, g.y - 7 + flap * 0.5, g.x, g.y);
    c.quadraticCurveTo(g.x + 5 * d, g.y - 7 + flap * 0.5, g.x + 11 * d, g.y - 1 + flap);
    c.stroke();
  }

  function drawBat(b: Mover, t: number) {
    const flap = Math.sin(t * 14 + b.phase) * 5;
    c.globalAlpha = 0.6;
    c.fillStyle = colors.ink;
    c.beginPath();
    c.moveTo(b.x, b.y);
    c.quadraticCurveTo(b.x - 6, b.y - 6 - flap, b.x - 13, b.y - 2 - flap);
    c.quadraticCurveTo(b.x - 9, b.y + 1, b.x - 6, b.y + 3);
    c.lineTo(b.x, b.y + 2);
    c.lineTo(b.x + 6, b.y + 3);
    c.quadraticCurveTo(b.x + 9, b.y + 1, b.x + 13, b.y - 2 - flap);
    c.quadraticCurveTo(b.x + 6, b.y - 6 - flap, b.x, b.y);
    c.fill();
  }

  /** 작은 여객기 + 비행운. 밤엔 깜빡이는 불빛만 */
  function drawPlane(p: Mover, t: number) {
    const ang = loop > 0 ? -(1 - loop) * TAU : 0;
    const ly = loop > 0 ? Math.sin((1 - loop) * TAU) * -30 : 0;
    const x = p.x;
    const y = p.y + ly;
    if (!night) {
      const g = c.createLinearGradient(x - 140, y, x - 10, y);
      g.addColorStop(0, 'transparent');
      g.addColorStop(1, colors.star);
      c.globalAlpha = 0.5;
      c.strokeStyle = g;
      c.lineWidth = 2;
      c.beginPath();
      c.moveTo(x - 140, p.y + 1);
      c.lineTo(x - 12, y + 1);
      c.stroke();
    }
    c.save();
    c.translate(x, y);
    c.rotate(ang);
    c.globalAlpha = 0.6;
    c.fillStyle = colors.ink;
    c.beginPath();
    c.ellipse(0, 0, 11, 2.2, 0, 0, TAU);
    c.moveTo(1, 0);
    c.lineTo(-4, -7);
    c.lineTo(-1, 0);
    c.lineTo(-4, 7);
    c.closePath();
    c.moveTo(-8, 0);
    c.lineTo(-11, -4);
    c.lineTo(-10, 0);
    c.fill();
    if (night && Math.sin(t * 6) > 0.4) dot(0, 0, 1.8, colors.red, 0.9);
    c.restore();
  }

  // ── 그리기 (앞) ──
  function front(t: number) {
    if (extras.harbor) drawHarbor(t);
    if (extras.palms) drawPalms(t);
    if (extras.sparkle) drawTower(t);
    if (fest === 'paperLantern') drawPaperLanterns(t);
    if (fest === 'iceLights') drawIce(t);
    if (fest === 'diya') drawDiyas(t);
    for (const r of rockets) dot(r.x, r.y, 1.6, r.color, 0.8);
    for (const s of sparks) dot(s.x, s.y, 1.6, s.color, Math.min(1, s.life));
    for (const p of puffs) {
      const g = c.createRadialGradient(p.x, p.y, 0, p.x, p.y, p.r);
      g.addColorStop(0, p.color);
      g.addColorStop(1, 'transparent');
      c.globalAlpha = 0.35 * Math.min(1, p.life);
      c.fillStyle = g;
      c.fillRect(p.x - p.r, p.y - p.r, p.r * 2, p.r * 2);
    }
    for (const f of flies) {
      const on = Math.max(0, Math.sin(t * 2 + f.phase * 3));
      if (on > 0.05) {
        const g = c.createRadialGradient(f.x, f.y, 0, f.x, f.y, 7);
        g.addColorStop(0, colors.yellow);
        g.addColorStop(1, 'transparent');
        c.globalAlpha = Math.min(1, 0.95 * on);
        c.fillStyle = g;
        c.fillRect(f.x - 7, f.y - 7, 14, 14);
      }
    }
    for (const b of bugs) (extras.bugs === 'butterfly' ? drawButterfly : drawDragonfly)(b, t);
    c.globalAlpha = 1;
  }

  function drawHarbor(t: number) {
    const w = W();
    const floor = F();
    for (let k = 0; k < 9; k++) {
      const x = (k + 0.5) * (w / 9);
      c.globalAlpha = 0.18 + Math.sin(t * 2 + k) * 0.06;
      c.fillStyle = palette[k % palette.length]!;
      for (let j = 0; j < 4; j++) {
        const y = floor - 4 - j * 5;
        const wob = Math.sin(t * 3 + k + j) * 3;
        c.fillRect(x - 6 + wob, y, 12 - j * 2, 2);
      }
    }
  }

  function drawPalms(t: number) {
    const floor = F();
    for (const [x0, dir] of [
      [-6, 1],
      [W() + 6, -1],
    ] as const) {
      const top = floor - 120;
      const sway = Math.sin(t * 0.9 + x0) * 4;
      c.globalAlpha = 0.28;
      c.strokeStyle = colors.ink;
      c.lineWidth = 5;
      c.lineCap = 'round';
      c.beginPath();
      c.moveTo(x0, floor);
      c.quadraticCurveTo(x0 + dir * 18, floor - 60, x0 + dir * 22 + sway, top);
      c.stroke();
      c.fillStyle = colors.ink;
      for (let k = 0; k < 5; k++) {
        const a = -Math.PI / 2 + (k - 2) * 0.55 + Math.sin(t + k) * 0.05;
        const ex = x0 + dir * 22 + sway + Math.cos(a) * 42 * dir;
        const ey = top + Math.sin(a) * 30 + 22;
        c.beginPath();
        c.moveTo(x0 + dir * 22 + sway, top);
        c.quadraticCurveTo((x0 + dir * 22 + sway + ex) / 2, top - 14, ex, ey);
        c.quadraticCurveTo((x0 + dir * 22 + sway + ex) / 2, top - 4, x0 + dir * 22 + sway, top);
        c.fill();
      }
    }
  }

  /** 에펠탑 실루엣 + 반짝이 (밤 매시 정각 5분) */
  function drawTower(t: number) {
    const x = W() * 0.16;
    const floor = F();
    const hgt = 130;
    c.globalAlpha = 0.25;
    c.fillStyle = colors.ink;
    c.beginPath();
    c.moveTo(x - 30, floor);
    c.quadraticCurveTo(x - 8, floor - hgt * 0.45, x - 2, floor - hgt);
    c.lineTo(x + 2, floor - hgt);
    c.quadraticCurveTo(x + 8, floor - hgt * 0.45, x + 30, floor);
    c.lineTo(x + 16, floor);
    c.quadraticCurveTo(x, floor - 30, x - 16, floor);
    c.closePath();
    c.fill();
    for (let k = 0; k < 22; k++) {
      const f = (k * 0.618) % 1;
      const yy = floor - f * hgt;
      const half = 30 * (1 - f) ** 1.6;
      const xx = x + Math.sin(k * 12.9) * half;
      if (Math.sin(t * 9 + k * 2.3) > 0.3) dot(xx, yy, 1.4, colors.star, 0.95);
    }
  }

  function drawPaperLanterns(t: number) {
    const w = W();
    const n = Math.max(5, Math.round(w / 60));
    c.globalAlpha = 0.35;
    c.strokeStyle = colors.ink;
    c.lineWidth = 0.8;
    c.beginPath();
    for (let x = 0; x <= w; x += 8) c.lineTo(x, 40 + Math.sin((x / w) * Math.PI) * 18);
    c.stroke();
    for (let k = 0; k < n; k++) {
      const x = ((k + 0.5) / n) * w;
      const y = 40 + Math.sin((x / w) * Math.PI) * 18;
      const sw = Math.sin(t * 1.4 + k) * (0.06 + lanternSwing * 0.35);
      c.save();
      c.translate(x, y);
      c.rotate(sw);
      const col = palette[k % palette.length]!;
      const g = c.createRadialGradient(0, 14, 1, 0, 14, 22);
      g.addColorStop(0, col);
      g.addColorStop(1, 'transparent');
      c.globalAlpha = 0.45;
      c.fillStyle = g;
      c.fillRect(-22, -8, 44, 44);
      c.globalAlpha = 0.6;
      c.fillStyle = col;
      c.beginPath();
      c.ellipse(0, 14, 8, 10, 0, 0, TAU);
      c.fill();
      c.restore();
    }
  }

  function drawIce(t: number) {
    const w = W();
    const floor = F();
    const blocks = [0.08, 0.3, 0.55, 0.8];
    blocks.forEach((fx, k) => {
      const x = fx * w;
      const bw = 34 + (k % 2) * 16;
      const bh = 40 + ((k * 7) % 3) * 18;
      c.globalAlpha = 0.22 + Math.sin(t * 1.2 + k) * 0.08;
      c.fillStyle = palette[(k + Math.floor(t / 3)) % palette.length]!;
      c.beginPath();
      c.moveTo(x, floor);
      c.lineTo(x + bw * 0.15, floor - bh);
      c.lineTo(x + bw * 0.5, floor - bh - 14);
      c.lineTo(x + bw * 0.85, floor - bh);
      c.lineTo(x + bw, floor);
      c.closePath();
      c.fill();
    });
  }

  function drawDiyas(t: number) {
    const w = W();
    const floor = F();
    for (let x = 20; x < w; x += 46) {
      c.globalAlpha = 0.6;
      c.fillStyle = colors.maple;
      c.beginPath();
      c.ellipse(x, floor - 4, 8, 4, 0, 0, Math.PI);
      c.fill();
      const fl = 0.8 + Math.sin(t * 11 + x) * 0.2;
      const g = c.createRadialGradient(x, floor - 10, 0, x, floor - 10, 14);
      g.addColorStop(0, colors.lantern);
      g.addColorStop(1, 'transparent');
      c.globalAlpha = 0.75 * fl;
      c.fillStyle = g;
      c.fillRect(x - 14, floor - 24, 28, 28);
    }
  }

  function drawButterfly(b: Mover, t: number) {
    const open = Math.abs(Math.sin(t * 9 + b.phase));
    c.globalAlpha = 0.6;
    c.fillStyle = b.phase > 3 ? colors.yellow : colors.purple;
    for (const d of [-1, 1]) {
      c.beginPath();
      c.ellipse(b.x + d * 4 * open, b.y - 2, 4 * open + 0.5, 5, d * 0.4, 0, TAU);
      c.ellipse(b.x + d * 3 * open, b.y + 3, 3 * open + 0.4, 3, -d * 0.4, 0, TAU);
      c.fill();
    }
  }

  function drawDragonfly(b: Mover, t: number) {
    const d = b.vx < 0 ? -1 : 1;
    c.globalAlpha = 0.55;
    c.strokeStyle = colors.red;
    c.lineWidth = 1.6;
    c.beginPath();
    c.moveTo(b.x - 10 * d, b.y);
    c.lineTo(b.x + 4 * d, b.y);
    c.stroke();
    c.globalAlpha = 0.3 + Math.abs(Math.sin(t * 30)) * 0.2;
    c.fillStyle = colors.star;
    for (const s of [-1, 1]) {
      c.beginPath();
      c.ellipse(b.x + 1 * d, b.y + s * 4, 2, 6, s * 0.3, 0, TAU);
      c.fill();
    }
  }

  // ── 누르기 ──
  function tap(x: number, y: number): boolean {
    if (plane && Math.hypot(x - plane.x, y - plane.y) < 30) {
      loop = 1;
      plane.boost = 30;
      return true;
    }
    for (const b of balloons) {
      if (Math.hypot(x - b.x, y - b.y) < 24) {
        b.boost = 1;
        return true;
      }
    }
    for (const g of gulls) {
      if (Math.hypot(x - g.x, y - g.y) < 28) {
        g.boost = 1.5;
        return true;
      }
    }
    if (fest === 'paperLantern' && y < 90) {
      lanternSwing = 1;
      return true;
    }
    let hit = false;
    for (const m of [...flies, ...bugs]) {
      const d = Math.hypot(m.x - x, m.y - y);
      if (d < 100) {
        m.vx += ((m.x - x) / (d || 1)) * 80;
        m.vy += ((m.y - y) / (d || 1)) * 80;
        m.boost = 60;
        hit = true;
      }
    }
    if (hit) return true;
    if (fest === 'holi' && y > F() * 0.3) {
      for (let k = 0; k < 3; k++)
        puffs.push({
          x: x + rand(-20, 20),
          y: y + rand(-20, 20),
          r: 8,
          life: 2,
          color: palette[Math.floor(Math.random() * palette.length)]!,
        });
      return true;
    }
    if (extras.laser) {
      laserHue++;
      return true;
    }
    // 불꽃놀이 밤: 누른 곳 위로 불꽃 (새해·축제엔 하늘 어디서나)
    if (fest === 'fireworks') {
      burst(x, y, palette[Math.floor(Math.random() * palette.length)]!);
      return true;
    }
    return false;
  }

  return { step, back, front, tap };
}
