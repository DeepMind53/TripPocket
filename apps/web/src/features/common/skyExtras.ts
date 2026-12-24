import type { Moon, SkyExtras } from '../../domain/skyScene';

/**
 * 밤하늘·나라별 배경 그리기 (2026-12-15 사용자 요청) — weatherEngine이 부른다. canvas 2D만, 라이브러리 없음.
 * - 달: 실제 모양(초승·반달·볼록·보름·삭), 남반구는 좌우 반대. 구름 낀 밤엔 흐리게, 안개면 달무리
 *   누르면: 보름 = 토끼가 방아를 찧고(한 번 더 누르면 깡충) · 초승·그믐 = 달끝에 매달린 별이 별똥별로 ·
 *   반달·볼록 = 달 위에서 자던 고양이가 깨서 꼬리를 흔들고 달이 배처럼 흔들림 · 삭 = 별자리 선이 이어진다
 * - 별·별똥별(유성우 땐 자주)·오로라(누르면 밝아짐)
 * - 꽃잎(벚꽃·매화)·단풍이 천천히 떨어진다 (누르면 맴돈다)
 * - 명절: 추석·대보름 큰 달 · 천등 · 러이끄라통 물 위 등불 · 설 붉은 등 · 12월 줄 전구 · 송끄란 물줄기
 * - 날씨: 비 그친 낮 무지개 · 33°C 아지랑이 · -5°C 서리
 */
export interface SkyLayer {
  night: boolean;
  /** 해·달 높이 0~1 (domain/skyScene skyHeight) — 없으면 가장 높이 */
  height?: number | undefined;
  /** 그릴 달 (낮·비·눈이면 null) */
  moon: Moon | null;
  /** 구름 뒤라 흐리게 */
  moonDim: boolean;
  /** 안개: 달무리 */
  moonHalo: boolean;
  /** 남반구 — 밝은 쪽이 반대 */
  southern: boolean;
  /** 맑은 밤 별 */
  stars: boolean;
  extras: SkyExtras;
}

export interface SkyColors {
  moon: string;
  moonShade: string;
  star: string;
  /** 별 테두리 — 밝은 화면에서도 노란 별이 보이게 */
  starEdge: string;
  aurora: string;
  auroraAlt: string;
  lantern: string;
  red: string;
  petal: string;
  plum: string;
  yellow: string;
  purple: string;
  maple: string;
  mapleAlt: string;
  rainbow: readonly string[];
  frost: string;
  heat: string;
  ink: string;
  water: string;
}

export interface SkyHandle {
  step: (dt: number, t: number) => void;
  /** 구름 뒤 (달·별·오로라·무지개) */
  back: (t: number) => void;
  /** 앞 (꽃잎·등불·전구·서리·아지랑이) */
  front: (t: number) => void;
  tap: (x: number, y: number) => boolean;
}

const rand = (a: number, b: number) => a + Math.random() * (b - a);

interface Star {
  x: number;
  y: number;
  r: number;
  phase: number;
  /** 별 모양 기울기 */
  rot: number;
}
interface Meteor {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
}
interface Petal {
  x: number;
  y: number;
  vx: number;
  vy: number;
  rot: number;
  spin: number;
  phase: number;
  size: number;
  alt: boolean;
  swirl: number;
}
interface Lantern {
  x: number;
  y: number;
  v: number;
  phase: number;
  size: number;
  boost: number;
}

/** 북두칠성 (달 왼쪽 아래 하늘, 화면 비율) */
const DIPPER: readonly [number, number][] = [
  [0.18, 0.2],
  [0.27, 0.22],
  [0.35, 0.26],
  [0.43, 0.3],
  [0.45, 0.4],
  [0.57, 0.42],
  [0.6, 0.31],
];

/**
 * 해·달의 세로 자리: 높이 1 → 위(화면 10%), 0 → 바닥 선 바로 위 (2026-12-17 사용자 요청 — 해 뜰 때·질 때는
 * 가장 아래, 한낮에 가장 높이. 해가 지면 해는 사라지고 달이 바닥에서 떠오른다). min = 위쪽 최소 px, r = 반지름
 */
export function skyY(
  height: number | undefined,
  h: number,
  min: number,
  floor: number,
  r: number,
): number {
  const top = Math.max(min, h * 0.1);
  const low = Math.max(top, floor - r - 6);
  return top + (1 - (height ?? 1)) * (low - top);
}

export function createSky(
  c: CanvasRenderingContext2D,
  layer: SkyLayer,
  colors: SkyColors,
  dims: { w: () => number; h: () => number; floor: () => number },
): SkyHandle {
  const { extras, moon } = layer;
  const big = extras.festival === 'harvestMoon';
  const moonPos = () => ({
    x: dims.w() * 0.8,
    y: skyY(layer.height, dims.h(), 48, dims.floor(), big ? 34 : 24),
    r: big ? 34 : 24,
  });

  // ── 만들기 ──
  // 점 대신 다섯 꼭지 별 (2026-12-24 사용자 요청: 미세먼지와 구분), 크기도 키움
  const stars: Star[] = layer.stars
    ? Array.from({ length: 34 }, () => ({
        x: Math.random(),
        y: Math.random() * 0.55,
        r: rand(2.2, 4.2),
        phase: rand(0, 6.28),
        rot: rand(-0.3, 0.3),
      }))
    : [];
  const meteors: Meteor[] = [];
  let nextMeteor = extras.meteors === 'many' ? rand(1, 3) : rand(8, 20);
  const leafy = extras.blossom || extras.maple;
  const newPetal = (anywhere: boolean): Petal => ({
    x: rand(-20, dims.w() + 20),
    y: anywhere ? rand(-dims.h() * 0.2, dims.floor()) : rand(-40, -10),
    vx: rand(6, 22),
    vy: rand(22, 42),
    rot: rand(0, 6.28),
    spin: rand(-2, 2),
    phase: rand(0, 6.28),
    size:
      (extras.maple && !extras.blossom) || extras.blossom === 'ginkgo'
        ? rand(6, 9)
        : extras.blossom === 'camellia'
          ? rand(5, 7)
          : extras.blossom === 'lavender'
            ? rand(2.5, 3.5)
            : rand(3.5, 5.5),
    alt: Math.random() < 0.4,
    swirl: 0,
  });
  const petals: Petal[] = leafy
    ? Array.from({ length: extras.maple ? 12 : 22 }, () => newPetal(true))
    : [];
  const skyLanterns: Lantern[] = [];
  let nextLantern = 0.5;
  const krathongs: Lantern[] =
    extras.festival === 'krathong'
      ? Array.from({ length: 4 }, (_, i) => ({
          x: (i / 4) * dims.w() + rand(0, 40),
          y: 0,
          v: rand(8, 14),
          phase: rand(0, 6.28),
          size: rand(0.85, 1.1),
          boost: 0,
        }))
      : [];
  const redLanterns = extras.festival === 'redLantern' ? [0.12, 0.88] : [];
  let redSwing = 0;
  let twinkleBurst = 0;
  const jets: { side: 1 | -1; t: number; boost: number }[] =
    extras.festival === 'songkran'
      ? [
          { side: 1, t: 0, boost: 0 },
          { side: -1, t: 1.2, boost: 0 },
        ]
      : [];
  let auroraBoost = 0;
  // 달 장면
  let rabbit = extras.festival === 'harvestMoon' ? 9999 : 0;
  let hop = 0;
  let catAwake = 0;
  let rock = 0;
  let hanging: 'on' | 'falling' | 'gone' = 'on';
  let hangT = 0;
  let fallStar: Meteor | null = null;
  let dipper = 0;

  // ── 움직이기 ──
  function step(dt: number, t: number) {
    const w = dims.w();
    const floor = dims.floor();
    // 별똥별
    if (extras.meteors !== 'none') {
      nextMeteor -= dt;
      if (nextMeteor <= 0) {
        meteors.push({
          x: rand(w * 0.1, w * 0.9),
          y: rand(10, dims.h() * 0.25),
          vx: rand(-260, -180),
          vy: rand(90, 140),
          life: 0.9,
        });
        nextMeteor = extras.meteors === 'many' ? rand(2, 5) : rand(18, 40);
      }
    }
    for (let i = meteors.length - 1; i >= 0; i--) {
      const m = meteors[i]!;
      m.x += m.vx * dt;
      m.y += m.vy * dt;
      m.life -= dt;
      if (m.life <= 0) meteors.splice(i, 1);
    }
    if (fallStar) {
      fallStar.x += fallStar.vx * dt;
      fallStar.y += fallStar.vy * dt;
      fallStar.life -= dt;
      if (fallStar.life <= 0) {
        fallStar = null;
        hanging = 'gone';
        hangT = 4;
      }
    }
    if (hanging === 'gone') {
      hangT -= dt;
      if (hangT <= 0) hanging = 'on';
    }
    // 꽃잎·단풍
    for (const p of petals) {
      if (p.swirl > 0) {
        p.swirl -= dt;
        p.vx = Math.cos(t * 4 + p.phase) * 90;
        p.vy = Math.sin(t * 4 + p.phase) * 60 + 20;
      } else {
        p.vx += (rand(6, 22) - p.vx) * Math.min(1, dt);
        p.vy += (rand(22, 42) - p.vy) * Math.min(1, dt);
      }
      p.x += (p.vx + Math.sin(t * 1.4 + p.phase) * 14) * dt;
      p.y += p.vy * dt;
      p.rot += p.spin * dt;
      if (p.y > floor || p.x > w + 30) Object.assign(p, newPetal(false));
    }
    // 천등: 천천히 떠오른다
    if (extras.festival === 'skyLantern') {
      nextLantern -= dt;
      if (nextLantern <= 0 && skyLanterns.length < 7) {
        skyLanterns.push({
          x: rand(w * 0.08, w * 0.92),
          y: floor + 20,
          v: rand(16, 28),
          phase: rand(0, 6.28),
          size: rand(0.7, 1.2),
          boost: 0,
        });
        nextLantern = rand(2.5, 5);
      }
      for (let i = skyLanterns.length - 1; i >= 0; i--) {
        const l = skyLanterns[i]!;
        l.y -= (l.v + l.boost) * dt;
        l.x += Math.sin(t * 0.6 + l.phase) * 6 * dt;
        l.boost *= 1 - Math.min(1, dt * 0.6);
        if (l.y < -40) skyLanterns.splice(i, 1);
      }
    }
    for (const k of krathongs) {
      k.x += (k.v + k.boost) * dt;
      k.boost *= 1 - Math.min(1, dt);
      if (k.x > w + 30) k.x = -30;
    }
    for (const j of jets) {
      j.t += dt;
      j.boost *= 1 - Math.min(1, dt);
    }
    redSwing *= 1 - Math.min(1, dt * 0.7);
    twinkleBurst = Math.max(0, twinkleBurst - dt);
    auroraBoost = Math.max(0, auroraBoost - dt * 0.3);
    if (rabbit > 0) rabbit -= dt;
    if (hop > 0) hop = Math.max(0, hop - dt);
    if (catAwake > 0) catAwake = Math.max(0, catAwake - dt);
    rock = Math.max(0, rock - dt * 0.25);
    if (dipper > 0) dipper = Math.max(0, dipper - dt);
  }

  // ── 그리기 (뒤) ──
  function back(t: number) {
    if (extras.rainbow) drawRainbow();
    if (extras.aurora) drawAurora(t);
    for (const s of stars) {
      // 밝게 (2026-12-17): 0.45±0.3 → 0.7±0.25
      const tw = 0.7 + Math.sin(t * 2 + s.phase) * 0.25 + (dipper > 0 ? 0.25 : 0);
      c.globalAlpha = Math.min(1, Math.max(0.35, tw));
      c.fillStyle = colors.star;
      // 반짝일 때 살짝 커졌다 작아진다
      const r = s.r * (0.85 + Math.sin(t * 2 + s.phase) * 0.15);
      const x = s.x * dims.w();
      const y = s.y * dims.h();
      c.beginPath();
      for (let k = 0; k < 10; k++) {
        const a = -Math.PI / 2 + s.rot + (k * Math.PI) / 5;
        const rr = k % 2 ? r * 0.42 : r;
        c.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
      }
      c.closePath();
      c.fill();
      c.lineWidth = 0.8;
      c.strokeStyle = colors.starEdge;
      c.stroke();
    }
    for (const m of meteors) drawMeteor(m);
    if (fallStar) drawMeteor(fallStar);
    if (dipper > 0) drawDipper();
    if (moon) drawMoon(t);
    c.globalAlpha = 1;
  }

  function drawMeteor(m: Meteor) {
    const len = 0.12;
    const g = c.createLinearGradient(m.x, m.y, m.x - m.vx * len, m.y - m.vy * len);
    g.addColorStop(0, colors.star);
    g.addColorStop(1, 'transparent');
    c.globalAlpha = Math.min(1, m.life * 2);
    c.strokeStyle = g;
    c.lineWidth = 2.2;
    c.lineCap = 'round';
    c.beginPath();
    c.moveTo(m.x, m.y);
    c.lineTo(m.x - m.vx * len, m.y - m.vy * len);
    c.stroke();
  }

  function drawDipper() {
    const k = Math.min(1, dipper / 1.5);
    const shown = Math.min(DIPPER.length, Math.floor((6 - dipper) * 3) + 1);
    const pts = DIPPER.map(([x, y]) => [x * dims.w(), y * dims.h()] as const);
    c.globalAlpha = 0.5 * k;
    c.strokeStyle = colors.star;
    c.lineWidth = 1;
    c.beginPath();
    pts.slice(0, shown).forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
    if (shown === DIPPER.length) c.lineTo(pts[3]![0], pts[3]![1]);
    c.stroke();
    c.fillStyle = colors.star;
    for (const [x, y] of pts) {
      c.globalAlpha = 0.9 * k;
      c.beginPath();
      c.arc(x, y, 2.2, 0, Math.PI * 2);
      c.fill();
    }
  }

  /** 밝은 부분 모양: 오른쪽 가장자리 반원 + 명암 경계 반타원 (차오르는 북반구 기준, 아니면 좌우 반전) */
  function litPath(x: number, y: number, r: number, m: Moon) {
    const flip = m.waxing !== layer.southern ? 1 : -1;
    const rx = r * Math.abs(1 - 2 * m.lit);
    const bulge = m.lit < 0.5 ? 1 : -1;
    c.beginPath();
    for (let k = 0; k <= 24; k++) {
      const a = -Math.PI / 2 + (k / 24) * Math.PI;
      const px = x + flip * r * Math.cos(a);
      const py = y + r * Math.sin(a);
      if (k === 0) c.moveTo(px, py);
      else c.lineTo(px, py);
    }
    for (let k = 24; k >= 0; k--) {
      const a = -Math.PI / 2 + (k / 24) * Math.PI;
      c.lineTo(x + flip * bulge * rx * Math.cos(a), y + r * Math.sin(a));
    }
    c.closePath();
  }

  function drawMoon(t: number) {
    const m = moon!;
    const p = moonPos();
    const sway = Math.sin(t * 1.6) * (0.05 + rock * 0.18);
    const alpha = layer.moonDim ? 0.5 : 1;
    c.save();
    c.translate(p.x, p.y);
    c.rotate(sway);
    // 빛무리 (보름·명절은 크게, 안개면 달무리)
    const glowR = p.r * (layer.moonHalo ? 3.4 : big ? 3 : 2.2) * (0.4 + m.lit * 0.6);
    const glow = c.createRadialGradient(0, 0, p.r * 0.8, 0, 0, glowR);
    glow.addColorStop(0, colors.moon);
    glow.addColorStop(1, 'transparent');
    c.globalAlpha = alpha * (layer.moonHalo ? 0.35 : 0.25);
    c.fillStyle = glow;
    c.fillRect(-glowR, -glowR, glowR * 2, glowR * 2);
    // 어두운 부분은 아주 흐리게 (지구조)
    c.globalAlpha = alpha * 0.3;
    c.fillStyle = colors.moonShade;
    c.beginPath();
    c.arc(0, 0, p.r, 0, Math.PI * 2);
    c.fill();
    // 테두리 — 그믐·초승에도 달 자리가 보이게 (2026-12-17 사용자 요청 "달이 보이도록")
    c.globalAlpha = alpha * 0.7;
    c.strokeStyle = colors.moon;
    c.lineWidth = 1.5;
    c.stroke();
    if (m.phase !== 'new') {
      c.globalAlpha = alpha * (extras.eclipse ? 0.5 : 0.9);
      // 개기월식 밤은 붉은 달
      c.fillStyle = extras.eclipse ? colors.red : colors.moon;
      litPath(0, 0, p.r, m);
      c.fill();
      // 바다 무늬
      if (m.lit > 0.6) {
        c.save();
        litPath(0, 0, p.r, m);
        c.clip();
        c.globalAlpha = alpha * 0.12;
        c.fillStyle = colors.moonShade;
        for (const [dx, dy, rr] of [
          [-0.3, -0.25, 0.22],
          [0.15, -0.35, 0.16],
          [0.25, 0.2, 0.2],
          [-0.15, 0.3, 0.14],
        ] as const) {
          c.beginPath();
          c.arc(dx * p.r, dy * p.r, rr * p.r, 0, Math.PI * 2);
          c.fill();
        }
        c.restore();
      }
    }
    // 장면
    if (m.phase === 'full' && rabbit > 0) drawRabbit(p.r, t);
    if ((m.phase === 'quarter' || m.phase === 'gibbous') && !layer.moonDim) drawCat(p.r, t);
    if (m.phase === 'crescent' && hanging === 'on') drawHangingStar(p.r, m, t);
    c.restore();
  }

  /** 달 안의 토끼: 절구에 방아를 찧는다. hop이면 깡충 */
  function drawRabbit(r: number, t: number) {
    const s = r / 26;
    const jump = hop > 0 ? -Math.sin((1 - hop / 0.8) * Math.PI) * 10 * s : 0;
    const pound = Math.abs(Math.sin(t * 5));
    c.save();
    c.translate(-4 * s, 4 * s + jump);
    c.globalAlpha = 0.55;
    c.fillStyle = colors.ink;
    // 몸·머리·귀
    c.beginPath();
    c.ellipse(-6 * s, 4 * s, 7 * s, 6 * s, 0, 0, Math.PI * 2);
    c.ellipse(-2 * s, -4 * s, 4.2 * s, 3.8 * s, 0, 0, Math.PI * 2);
    c.ellipse(-3.5 * s, -11 * s, 1.4 * s, 4.5 * s, -0.25, 0, Math.PI * 2);
    c.ellipse(0 * s, -11 * s, 1.4 * s, 4.5 * s, 0.25, 0, Math.PI * 2);
    c.fill();
    // 절구
    c.beginPath();
    c.moveTo(6 * s, 6 * s);
    c.lineTo(16 * s, 6 * s);
    c.lineTo(14 * s, 12 * s);
    c.lineTo(8 * s, 12 * s);
    c.closePath();
    c.fill();
    // 공이 (위아래로)
    c.strokeStyle = colors.ink;
    c.lineWidth = 1.6 * s;
    c.lineCap = 'round';
    const top = -6 * s + pound * 7 * s;
    c.beginPath();
    c.moveTo(2 * s, -1 * s);
    c.lineTo(11 * s, top);
    c.moveTo(9 * s, top);
    c.lineTo(13 * s, top);
    c.stroke();
    c.restore();
  }

  /** 반달 위에서 자는 고양이 — 깨면 꼬리를 흔들고 Zz가 멈춘다 */
  function drawCat(r: number, t: number) {
    const s = r / 24;
    c.save();
    c.translate(0, -r - 4 * s);
    c.globalAlpha = 0.6;
    c.fillStyle = colors.ink;
    c.beginPath();
    c.ellipse(0, 0, 9 * s, 4.5 * s, 0, 0, Math.PI * 2);
    c.ellipse(-8 * s, -2 * s, 3.8 * s, 3.4 * s, 0, 0, Math.PI * 2);
    c.moveTo(-11 * s, -4 * s);
    c.lineTo(-10 * s, -8 * s);
    c.lineTo(-8 * s, -5 * s);
    c.moveTo(-7 * s, -5 * s);
    c.lineTo(-5 * s, -8.5 * s);
    c.lineTo(-4.6 * s, -4 * s);
    c.fill();
    c.strokeStyle = colors.ink;
    c.lineWidth = 1.6 * s;
    c.lineCap = 'round';
    const wag = catAwake > 0 ? Math.sin(t * 10) * 5 * s : Math.sin(t * 1.2) * 1.5 * s;
    c.beginPath();
    c.moveTo(8 * s, 1 * s);
    c.quadraticCurveTo(14 * s, -2 * s, 13 * s + wag, -8 * s);
    c.stroke();
    if (catAwake <= 0) {
      c.globalAlpha = 0.45;
      c.font = `${Math.round(7 * s)}px sans-serif`;
      const zy = -10 * s - ((t * 6) % 8) * s;
      c.fillText('z', -14 * s, zy);
      c.fillText('Z', -18 * s, zy - 6 * s);
    }
    c.restore();
  }

  /** 초승·그믐달 아래 끝에 실로 매달린 작은 별 */
  function drawHangingStar(r: number, m: Moon, t: number) {
    const flip = m.waxing !== layer.southern ? 1 : -1;
    const tipX = flip * r * 0.35;
    const tipY = r * 0.92;
    const swing = Math.sin(t * 2.2) * 6;
    const sx = tipX + swing;
    const sy = tipY + 16;
    c.globalAlpha = 0.5;
    c.strokeStyle = colors.star;
    c.lineWidth = 0.8;
    c.beginPath();
    c.moveTo(tipX, tipY);
    c.lineTo(sx, sy);
    c.stroke();
    starShape(sx, sy + 3, 4.5);
  }

  function starShape(x: number, y: number, r: number) {
    c.globalAlpha = 0.9;
    c.fillStyle = colors.star;
    c.beginPath();
    for (let k = 0; k < 10; k++) {
      const a = -Math.PI / 2 + (k * Math.PI) / 5;
      const rr = k % 2 ? r * 0.45 : r;
      c.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
    }
    c.closePath();
    c.fill();
  }

  function drawAurora(t: number) {
    const w = dims.w();
    const h = dims.h();
    for (const [k, color] of [
      [0, colors.aurora],
      [1, colors.auroraAlt],
    ] as const) {
      c.globalAlpha = 0.26 + auroraBoost * 0.2 - k * 0.05;
      c.fillStyle = color;
      c.beginPath();
      const base = h * (0.16 + k * 0.07);
      c.moveTo(0, base);
      for (let x = 0; x <= w; x += 16) {
        c.lineTo(x, base + Math.sin(x / 70 + t * 0.5 + k) * 18 + Math.sin(x / 23 + t) * 5);
      }
      for (let x = w; x >= 0; x -= 16) {
        c.lineTo(x, base - 50 + Math.sin(x / 90 + t * 0.4 + k) * 22);
      }
      c.closePath();
      c.fill();
    }
  }

  function drawRainbow() {
    const w = dims.w();
    const cx = w * 0.3;
    const cy = dims.h() * 0.55;
    const R = Math.max(w, dims.h()) * 0.55;
    c.lineWidth = 7;
    colors.rainbow.forEach((col, i) => {
      c.globalAlpha = 0.16;
      c.strokeStyle = col;
      c.beginPath();
      c.arc(cx, cy, R - i * 7, Math.PI * 1.05, Math.PI * 1.75);
      c.stroke();
    });
  }

  // ── 그리기 (앞) ──
  function front(t: number) {
    for (const p of petals) drawPetal(p);
    for (const l of skyLanterns) drawSkyLantern(l, t);
    for (const k of krathongs) drawKrathong(k, t);
    for (const x of redLanterns) drawRedLantern(x, t);
    if (extras.festival === 'twinkle') drawLights(t);
    for (const j of jets) drawJet(j);
    if (extras.heat) drawHeat(t);
    if (extras.frost) drawFrost();
    c.globalAlpha = 1;
  }

  function drawPetal(p: Petal) {
    c.save();
    c.translate(p.x, p.y);
    c.rotate(p.rot);
    if (extras.blossom === 'ginkgo' && !(extras.maple && p.alt)) {
      // 은행잎: 부채꼴 (단풍과 섞이면 반은 단풍)
      c.globalAlpha = 0.65;
      c.fillStyle = colors.yellow;
      c.beginPath();
      c.moveTo(0, p.size * 0.6);
      c.arc(0, p.size * 0.6, p.size, -Math.PI * 0.85, -Math.PI * 0.15);
      c.closePath();
      c.fill();
    } else if (extras.maple && (!extras.blossom || extras.blossom === 'ginkgo')) {
      // 단풍잎: 다섯 갈래
      c.globalAlpha = 0.6;
      c.fillStyle = p.alt ? colors.mapleAlt : colors.maple;
      c.beginPath();
      for (let k = 0; k < 10; k++) {
        const a = -Math.PI / 2 + (k * Math.PI) / 5;
        const rr = k % 2 ? p.size * 0.45 : p.size;
        c.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
      }
      c.closePath();
      c.fill();
    } else {
      // 꽃잎: 끝이 살짝 갈라진 타원
      c.globalAlpha = 0.65;
      c.fillStyle = petalColor(p.alt);
      c.beginPath();
      c.ellipse(0, 0, p.size, p.size * 0.62, 0, 0, Math.PI * 2);
      c.fill();
    }
    c.restore();
  }

  /** 꽃마다 꽃잎 색 */
  function petalColor(alt: boolean): string {
    switch (extras.blossom) {
      case 'plum':
        return alt ? colors.plum : colors.petal;
      case 'tulip':
        return alt ? colors.yellow : colors.red;
      case 'jacaranda':
        return colors.purple;
      case 'marigold':
        return alt ? colors.yellow : colors.maple;
      case 'canola':
        return colors.yellow;
      case 'hydrangea':
        return alt ? colors.aurora : colors.purple;
      case 'lavender':
        return colors.purple;
      case 'camellia':
        return colors.red;
      case 'cosmos':
        return alt ? colors.plum : colors.petal;
      case 'azalea':
        return alt ? colors.purple : colors.plum;
      default:
        return colors.petal;
    }
  }

  function drawSkyLantern(l: Lantern, t: number) {
    const s = 10 * l.size;
    const flick = 0.85 + Math.sin(t * 9 + l.phase) * 0.15;
    const g = c.createRadialGradient(l.x, l.y, 1, l.x, l.y, s * 2.4);
    g.addColorStop(0, colors.lantern);
    g.addColorStop(1, 'transparent');
    c.globalAlpha = 0.5 * flick;
    c.fillStyle = g;
    c.fillRect(l.x - s * 2.4, l.y - s * 2.4, s * 4.8, s * 4.8);
    c.globalAlpha = 0.8;
    c.fillStyle = colors.lantern;
    c.beginPath();
    c.moveTo(l.x - s * 0.55, l.y - s * 0.7);
    c.lineTo(l.x + s * 0.55, l.y - s * 0.7);
    c.lineTo(l.x + s * 0.45, l.y + s * 0.7);
    c.lineTo(l.x - s * 0.45, l.y + s * 0.7);
    c.closePath();
    c.fill();
  }

  function drawKrathong(k: Lantern, t: number) {
    const y = dims.floor() - 6 + Math.sin(t * 1.5 + k.phase) * 2;
    const s = 9 * k.size;
    c.globalAlpha = 0.3;
    c.strokeStyle = colors.water;
    c.lineWidth = 1;
    c.beginPath();
    c.ellipse(k.x, y + 3, s * 1.8, 2.5, 0, 0, Math.PI * 2);
    c.stroke();
    // 연꽃 받침
    c.globalAlpha = 0.65;
    c.fillStyle = colors.maple;
    c.beginPath();
    for (let i = -2; i <= 2; i++) {
      c.moveTo(k.x + i * s * 0.35, y);
      c.lineTo(k.x + i * s * 0.35 - s * 0.2, y - s * 0.6);
      c.lineTo(k.x + i * s * 0.35 + s * 0.2, y - s * 0.6);
    }
    c.fill();
    // 촛불
    const flick = 0.8 + Math.sin(t * 12 + k.phase) * 0.2;
    const g = c.createRadialGradient(k.x, y - s, 0, k.x, y - s, s * 1.6);
    g.addColorStop(0, colors.lantern);
    g.addColorStop(1, 'transparent');
    c.globalAlpha = 0.5 * flick;
    c.fillStyle = g;
    c.fillRect(k.x - s * 1.6, y - s * 2.6, s * 3.2, s * 3.2);
  }

  function drawRedLantern(fx: number, t: number) {
    const x = fx * dims.w();
    const swing = Math.sin(t * 1.3 + fx * 7) * (0.06 + redSwing * 0.4);
    c.save();
    c.translate(x, 70);
    c.rotate(swing);
    c.globalAlpha = 0.55;
    c.strokeStyle = colors.ink;
    c.lineWidth = 1;
    c.beginPath();
    c.moveTo(0, -70);
    c.lineTo(0, 0);
    c.stroke();
    c.globalAlpha = 0.6;
    c.fillStyle = colors.red;
    c.beginPath();
    c.ellipse(0, 14, 13, 15, 0, 0, Math.PI * 2);
    c.fill();
    c.fillRect(-7, -2, 14, 3);
    c.fillRect(-7, 28, 14, 3);
    c.strokeStyle = colors.lantern;
    c.beginPath();
    c.moveTo(0, 31);
    c.lineTo(0, 42);
    c.stroke();
    c.restore();
  }

  function drawLights(t: number) {
    const w = dims.w();
    const cols = [colors.red, colors.lantern, colors.aurora, colors.star];
    c.globalAlpha = 0.35;
    c.strokeStyle = colors.ink;
    c.lineWidth = 0.8;
    c.beginPath();
    for (let x = 0; x <= w; x += 8) c.lineTo(x, 52 + Math.sin((x / w) * Math.PI * 3) * 10);
    c.stroke();
    let i = 0;
    for (let x = 14; x < w; x += 34, i++) {
      const y = 56 + Math.sin((x / w) * Math.PI * 3) * 10;
      const on = 0.4 + 0.6 * Math.max(0, Math.sin(t * 2.5 + i * 1.7)) + twinkleBurst;
      c.globalAlpha = Math.min(1, 0.45 + on * 0.5);
      c.fillStyle = cols[i % cols.length]!;
      c.beginPath();
      c.ellipse(x, y, 2.6, 3.6, 0, 0, Math.PI * 2);
      c.fill();
    }
  }

  function drawJet(j: { side: 1 | -1; t: number; boost: number }) {
    const w = dims.w();
    const floor = dims.floor();
    const x0 = j.side === 1 ? 0 : w;
    const reach = w * (0.35 + j.boost * 0.3) * j.side;
    const phase = (j.t % 3) / 3;
    if (phase > 0.7 && j.boost < 0.1) return;
    c.globalAlpha = 0.35;
    c.fillStyle = colors.water;
    for (let k = 0; k < 14; k++) {
      const f = k / 14;
      const x = x0 + reach * f;
      const y = floor - 40 - Math.sin(f * Math.PI) * 120 * (0.8 + j.boost);
      c.beginPath();
      c.arc(x, y, 2.2, 0, Math.PI * 2);
      c.fill();
    }
  }

  function drawHeat(t: number) {
    const w = dims.w();
    const floor = dims.floor();
    c.globalAlpha = 0.18;
    c.strokeStyle = colors.heat;
    c.lineWidth = 1.2;
    for (let k = 0; k < 4; k++) {
      const y = floor - 12 - k * 14;
      c.beginPath();
      for (let x = 0; x <= w; x += 10) c.lineTo(x, y + Math.sin(x / 22 + t * 3 + k) * 3);
      c.stroke();
    }
  }

  function drawFrost() {
    const w = dims.w();
    c.globalAlpha = 0.35;
    c.strokeStyle = colors.frost;
    c.lineWidth = 1;
    for (const [x0, dir] of [
      [0, 1],
      [w, -1],
    ] as const) {
      for (let k = 0; k < 6; k++) {
        const a = (k / 6) * (Math.PI / 2);
        const len = 26 + (k % 2) * 14;
        const ex = x0 + dir * Math.cos(a) * len;
        const ey = Math.sin(a) * len;
        c.beginPath();
        c.moveTo(x0, 0);
        c.lineTo(ex, ey);
        // 작은 가지
        c.moveTo(x0 + dir * Math.cos(a) * len * 0.6, Math.sin(a) * len * 0.6);
        c.lineTo(x0 + dir * Math.cos(a + 0.4) * len * 0.8, Math.sin(a + 0.4) * len * 0.8);
        c.stroke();
      }
    }
  }

  // ── 누르기 ──
  function tap(x: number, y: number): boolean {
    if (moon) {
      const p = moonPos();
      if (Math.hypot(x - p.x, y - p.y) <= p.r + 18) {
        if (moon.phase === 'full') {
          if (rabbit > 0) hop = 0.8;
          rabbit = Math.max(rabbit, 10);
        } else if (moon.phase === 'crescent') {
          if (hanging === 'on') {
            const flip = moon.waxing !== layer.southern ? 1 : -1;
            fallStar = {
              x: p.x + flip * p.r * 0.35,
              y: p.y + p.r + 18,
              vx: -flip * 200 - 60,
              vy: 150,
              life: 1.4,
            };
            hanging = 'falling';
          }
        } else if (moon.phase === 'new') {
          dipper = 6;
        } else {
          catAwake = 4;
          rock = 1;
        }
        return true;
      }
    }
    for (const l of skyLanterns) {
      if (Math.hypot(x - l.x, y - l.y) < 22) {
        l.boost = 90;
        return true;
      }
    }
    for (const k of krathongs) {
      if (Math.abs(x - k.x) < 24 && Math.abs(y - dims.floor()) < 34) {
        k.boost = 60;
        return true;
      }
    }
    if (redLanterns.length && y < 130) {
      redSwing = 1;
      return true;
    }
    if (extras.festival === 'twinkle' && y < 90) {
      twinkleBurst = 1.2;
      return true;
    }
    for (const j of jets) {
      if ((j.side === 1 && x < dims.w() * 0.35) || (j.side === -1 && x > dims.w() * 0.65)) {
        if (y > dims.floor() - 180) {
          j.boost = 1;
          j.t = 0;
          return true;
        }
      }
    }
    if (petals.length) {
      let hit = false;
      for (const p of petals)
        if (Math.hypot(p.x - x, p.y - y) < 110) {
          p.swirl = 1.6;
          hit = true;
        }
      if (hit) return true;
    }
    if (extras.aurora && y < dims.h() * 0.3) {
      auroraBoost = 1;
      return true;
    }
    // 맑은 밤: 누른 곳에서 별똥별
    if (extras.meteors !== 'none' && y < dims.h() * 0.5) {
      meteors.push({ x, y, vx: rand(-260, -180), vy: rand(90, 140), life: 0.9 });
      return true;
    }
    return false;
  }

  return { step, back, front, tap };
}
