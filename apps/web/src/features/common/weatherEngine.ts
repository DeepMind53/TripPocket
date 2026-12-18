import {
  addSnow,
  seaLife,
  snowmanScale,
  snowmanStage,
  SNOWMAN_STEPS,
  waterRise,
  type RainKind,
  type Season,
  type Sky,
} from '../../domain/weatherBackdrop';
import { createCitySky } from './skyCity';
import { createLandmark } from './skyLandmarks';
import { createSkyMore } from './skyMore';
import { createSky, skyY, type SkyColors, type SkyLayer } from './skyExtras';

/**
 * 날씨 배경 그림판 (실험실 weatherBackdrop, 2026-12-13 사용자 요청) — 라이브러리 없이 canvas 2D만.
 * - 맑음: 해(자외선이 강하면 크게, 선글라스), 가끔 새 떼. 해를 누르면 빛살이 빙글
 * - 구름: 뭉게구름이 흘러간다. 누르면 그 아래로 잠깐 비
 * - 안개: 띠가 천천히 지나간다. 누른 곳은 잠깐 걷힌다
 * - 비: 빗방울이 바닥에 튄다. 보통 비·폭우는 물이 점점 차오르고(폭우는 더 빨리, 빗방울도 많이)
 *   물 높이에 따라 공기 방울·물고기·상어가 나온다. 빗방울이 물에 떨어지면 동그란 물결. 물을 누르면 첨벙, 물고기가 달아난다.
 *   이슬비·잠깐 오는 비는 물이 차지 않고 바닥에 튀기만
 * - 뇌우: 먹구름 아래 가끔 번개, 빈 곳을 누르면 거기로 번개
 * - 눈: 눈꽃이 바닥에 쌓이고, 오래 보면 눈사람이 생겨 점점 커진다. 눈사람을 누르면 부서지고 다시 만들어진다
 * - 바람: 계절마다 꽃잎·잎·낙엽·바람 줄, 그리고 가끔 우산·모자·봉지·종이·풍선이 바람 따라 천천히 날아간다(누르면 휙)
 * - 미세먼지: 뿌연 막과 날리는 모래 알갱이, 가끔 마른 덤불이 굴러간다. 누르면 알갱이가 흩어진다
 * 화면이 안 보이면 멈추고, 움직임 줄이기면 한 장만 그린다(누르기 없음)
 */
export interface WeatherScene {
  sky: Sky;
  wind: boolean;
  season: Season;
  uv: boolean;
  dust: boolean;
  rain: RainKind;
  /** 밤하늘·나라·도시 요소 (2026-12-15) — 없으면 예전처럼 해만 */
  layer?: SkyLayer | undefined;
}

export interface WeatherColors {
  snow: string;
  snowFill: string;
  snowEdge: string;
  rain: string;
  water: string;
  ink: string;
  carrot: string;
  scarf: string;
  stick: string;
  leaf: string;
  leafAlt: string;
  petal: string;
  flash: string;
  sun: string;
  cloud: string;
  cloudDark: string;
  fog: string;
  dust: string;
  fish: string;
  fishAlt: string;
  shark: string;
  thingA: string;
  thingB: string;
}

export interface WeatherHandle {
  stop: () => void;
  /** 화면 좌표를 눌렀다 — 무언가 반응했으면 true */
  tap: (x: number, y: number) => boolean;
}

/** 화면을 옮겨 다녀도 쌓인 눈·눈사람·차오른 물은 그대로 (같은 날씨일 때만, 앱을 닫으면 처음부터) */
const memory = {
  key: '',
  pile: null as Float32Array | null,
  snowSec: 0,
  manSec: 0,
  water: 0,
};
const PILE_BINS = 48;
const PILE_MAX = 30;

type Pt = [number, number];
interface Flake {
  x: number;
  y: number;
  r: number;
  vy: number;
  phase: number;
  rot: number;
  spin: number;
}
interface Drop {
  x: number;
  y: number;
  len: number;
  vy: number;
}
interface Bit {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  kind: 'drop' | 'ring' | 'chunk' | 'puff';
  r: number;
}
interface Cloud {
  x: number;
  y: number;
  s: number;
  v: number;
  rainT: number;
}
interface Band {
  y: number;
  x: number;
  v: number;
  len: number;
  thick: number;
}
interface Grain {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  phase: number;
}
interface Leaf {
  x: number;
  y: number;
  vx: number;
  phase: number;
  rot: number;
  spin: number;
  size: number;
  alt: boolean;
}
type ThingKind = 'umbrella' | 'hat' | 'bag' | 'paper' | 'balloon';
interface Thing {
  kind: ThingKind;
  x: number;
  y: number;
  vx: number;
  rot: number;
  spin: number;
  phase: number;
  boost: number;
}
interface Fish {
  x: number;
  y: number;
  dir: 1 | -1;
  v: number;
  size: number;
  alt: boolean;
  phase: number;
  flee: number;
}
interface Birds {
  x: number;
  y: number;
  v: number;
  n: number;
}

const rand = (a: number, b: number) => a + Math.random() * (b - a);
const pick = <T>(xs: readonly T[]): T => xs[Math.floor(Math.random() * xs.length)]!;

// 초당 30장까지만 (120Hz 화면에서 4배 덜 그림) — 늘 켜진 뒤 배경이 스크롤·누르기를 느리게 하지 않게 (2026-12-14)
const FRAME_MS = 1000 / 30 - 2;
/** 3분 넘게 안 만지면 초당 10장 — 켜 두기만 한 화면의 배터리 (2026-12-16 점검 Q9) */
const IDLE_AFTER_MS = 3 * 60_000;
const IDLE_FRAME_MS = 1000 / 10 - 2;
const TOUCH_EVENTS = ['pointerdown', 'keydown', 'wheel', 'scroll', 'touchmove'] as const;

/** 다음 장까지 기다릴 시간 (ms) */
export function frameGap(now: number, touchedAt: number): number {
  return now - touchedAt > IDLE_AFTER_MS ? IDLE_FRAME_MS : FRAME_MS;
}

/** 넓게 깔리는 배경 그림의 진하기 (2026-12-16 사용자 요청 "50% 투명") */
export const SOFT = 0.5;

export function startWeather(
  canvas: HTMLCanvasElement,
  scene: WeatherScene,
  colors: WeatherColors,
  skyColors: SkyColors,
  floorOf: () => number,
  /** 제목 줄 아래 끝 (화면 좌표) — 그 아래부터 그린다 (2026-12-15 사용자 요청 "위가 잘림") */
  ceilOf: () => number,
  reduced: boolean,
): WeatherHandle {
  const none: WeatherHandle = { stop: () => undefined, tap: () => false };
  const ctx = canvas.getContext('2d');
  if (!ctx) return none;
  const c = ctx;
  // 넓게 깔리는 것(도시·랜드마크·구름·안개·비·물·먼지)은 반쯤 투명하게 — 진해서 글이 안 보였다
  // (2026-12-16 사용자 요청 "전반적으로 연하게, 특징적인 부분만 지금처럼"). 해·달·새·번개·눈사람·꽃잎·작은 것들은 그대로.
  // 그리기마다 globalAlpha를 정해 쓰므로, 그 값에 SOFT를 곱해 넘긴다
  let fade = 1;
  let proto: object | null = Object.getPrototypeOf(c) as object | null;
  while (proto && !Object.getOwnPropertyDescriptor(proto, 'globalAlpha'))
    proto = Object.getPrototypeOf(proto) as object | null;
  const alpha = proto ? Object.getOwnPropertyDescriptor(proto, 'globalAlpha') : undefined;
  if (alpha?.get && alpha.set) {
    const { get, set } = alpha;
    Object.defineProperty(c, 'globalAlpha', {
      configurable: true,
      get: () => (get.call(c) as number) / fade,
      set: (v: number) => set.call(c, v * fade),
    });
  }
  const softly = (draw: () => void) => {
    fade = SOFT;
    c.globalAlpha = 1;
    draw();
    fade = 1;
    c.globalAlpha = 1;
  };
  const sky = scene.sky;
  const snowing = sky === 'snow' || sky === 'sleet';
  const raining = sky === 'drizzle' || sky === 'rain' || sky === 'sleet' || sky === 'storm';
  const storm = sky === 'storm';
  const heavy = scene.rain === 'heavy';
  const light = scene.rain === 'light' || sky === 'drizzle';
  // 진눈깨비는 눈이 쌓이지 않는다
  const piling = sky === 'snow';
  const rise = raining ? waterRise(scene.rain) : 0;

  // 날씨가 바뀌면 쌓인 것을 비운다
  const key = `${sky}|${scene.rain}`;
  if (memory.key !== key) {
    memory.key = key;
    memory.pile = null;
    memory.snowSec = 0;
    memory.manSec = 0;
    memory.water = 0;
  }
  const pile = piling ? (memory.pile ??= new Float32Array(PILE_BINS)) : null;

  let w = 0;
  /** 그림 높이 = 화면 높이 - 제목 줄 (모든 그림은 제목 줄 아래 끝을 0으로) */
  let h = 0;
  let vh = 0;
  let top = 0;
  let floor = 0;
  const resize = () => {
    // 은은한 뒷배경이라 1.5배면 충분 — 2배(4배 픽셀)는 늘 켜진 뒤로 배터리만 더 쓴다 (2026-12-14)
    const dpr = Math.min(1.5, window.devicePixelRatio || 1);
    w = window.innerWidth;
    vh = window.innerHeight;
    top = Math.max(0, Math.min(vh * 0.3, ceilOf()));
    h = vh - top;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(vh * dpr);
    c.setTransform(dpr, 0, 0, dpr, 0, top * dpr);
    floor = Math.min(h, floorOf() - top);
  };
  resize();
  const waterMax = () => floor * 0.55;
  /** 빗방울이 닿는 곳: 물이 차 있으면 물 위 */
  const surface = () => floor - memory.water;

  const drift = scene.wind ? 70 : 14;
  const windX = scene.wind ? 160 : 40;
  const area = (w * h) / 8000;

  // ── 만들기 ──
  const newFlake = (anywhere: boolean): Flake => {
    const r = rand(1.6, 4.4);
    return {
      x: rand(-20, w + 20),
      y: anywhere ? rand(-h, floor) : rand(-40, -8),
      r,
      vy: 16 + r * 9 + rand(0, 10),
      phase: rand(0, 6.28),
      rot: rand(0, 1),
      spin: rand(-0.6, 0.6),
    };
  };
  const newDrop = (anywhere: boolean): Drop => ({
    x: rand(-40, w + 20),
    y: anywhere ? rand(-h, floor) : rand(-60, -10),
    len: light ? rand(4, 6) : rand(7, 12) * (heavy ? 1.2 : 1),
    vy: rand(560, 820) * (heavy ? 1.25 : light ? 0.6 : 1),
  });
  const newLeaf = (anywhere: boolean): Leaf => ({
    x: anywhere ? rand(-40, w) : rand(-80, -20),
    y: rand(h * 0.08, floor * 0.9),
    vx: rand(120, 230),
    phase: rand(0, 6.28),
    rot: rand(0, 6.28),
    spin: rand(-3, 3),
    size: rand(6, 10),
    alt: Math.random() < 0.4,
  });
  const newThing = (): Thing => ({
    kind: pick(['umbrella', 'hat', 'bag', 'paper', 'balloon'] as const),
    x: -50,
    y: rand(h * 0.15, floor * 0.75),
    vx: rand(38, 62),
    rot: rand(-0.4, 0.4),
    spin: rand(-0.5, 0.5),
    phase: rand(0, 6.28),
    boost: 0,
  });
  const newFish = (shark: boolean): Fish => {
    const dir = Math.random() < 0.5 ? 1 : -1;
    return {
      x: dir === 1 ? -40 : w + 40,
      y: 0.3 + Math.random() * 0.6,
      dir,
      v: shark ? rand(28, 40) : rand(22, 45),
      size: shark ? rand(34, 44) : rand(8, 13),
      alt: Math.random() < 0.5,
      phase: rand(0, 6.28),
      flee: 0,
    };
  };

  const flakes: Flake[] = snowing
    ? Array.from({ length: Math.min(90, Math.round(area * (sky === 'sleet' ? 0.4 : 1))) }, () =>
        newFlake(true),
      )
    : [];
  const dropCount = heavy ? 170 : light ? 45 : sky === 'sleet' ? 50 : 95;
  const drops: Drop[] = raining
    ? Array.from({ length: Math.min(dropCount, Math.round(area * (heavy ? 2.4 : 1.3))) }, () =>
        newDrop(true),
      )
    : [];
  const bits: Bit[] = [];
  const cloudCount =
    sky === 'partly' ? 2 : sky === 'cloud' || storm ? 5 : raining ? 4 : snowing ? 3 : 0;
  const clouds: Cloud[] = Array.from({ length: cloudCount }, (_, i) => ({
    x: ((i + Math.random() * 0.6) / Math.max(1, cloudCount)) * (w + 120) - 60,
    y: rand(h * 0.08, h * (cloudCount > 3 ? 0.42 : 0.3)),
    s: rand(0.8, 1.35),
    v: rand(5, 12) * (scene.wind ? 3 : 1),
    rainT: 0,
  }));
  const bands: Band[] =
    sky === 'fog'
      ? Array.from({ length: 5 }, (_, i) => ({
          y: h * (0.15 + i * 0.17) + rand(-20, 20),
          x: rand(-w, w),
          v: rand(6, 16) * (i % 2 ? -1 : 1),
          len: rand(w * 0.9, w * 1.6),
          thick: rand(50, 90),
        }))
      : [];
  /** 안개를 누른 곳 (잠깐 걷힘) */
  const clears: { x: number; y: number; t: number }[] = [];
  const grains: Grain[] = scene.dust
    ? Array.from({ length: Math.min(160, Math.round(area * 2)) }, () => ({
        x: rand(0, w),
        y: rand(0, floor),
        vx: rand(25, 70) * (scene.wind ? 2.5 : 1),
        vy: 0,
        r: rand(0.6, 2),
        phase: rand(0, 6.28),
      }))
    : [];
  const leaves: Leaf[] =
    scene.wind && !(snowing && scene.season === 'winter')
      ? Array.from({ length: scene.season === 'winter' ? 18 : 12 }, () => newLeaf(true))
      : [];
  const things: Thing[] = [];
  let nextThing = rand(1, 4);
  const fish: Fish[] = [];
  let shark: Fish | null = null;
  let nextShark = rand(4, 10);
  const birds: Birds[] = [];
  let nextBirds = rand(3, 8);
  let weed: { x: number; rot: number } | null = null;
  let nextWeed = rand(4, 10);
  const night = scene.layer?.night ?? false;
  // 밤엔 해 대신 달 (skyExtras)
  const showSun = !night && (sky === 'clear' || sky === 'partly' || scene.uv);
  const dims = { w: () => w, h: () => h, floor: () => floor };
  const layers = scene.layer
    ? [
        ...(scene.layer.extras.landmark
          ? [createLandmark(c, scene.layer.extras.landmark, skyColors, dims, night)]
          : []),
        createSkyMore(c, scene.layer.extras, skyColors, dims),
        createSky(c, scene.layer, skyColors, dims),
        createCitySky(c, scene.layer.extras, skyColors, dims, night),
      ]
    : [];
  let sunSpin = 0;
  let nextBolt = rand(3, 7);
  let bolt: { pts: Pt[]; branch: Pt[]; t: number } | null = null;

  const pileAt = (x: number) => {
    if (!pile) return 0;
    const i = Math.max(0, Math.min(PILE_BINS - 1, Math.floor((x / w) * PILE_BINS)));
    return pile[i] ?? 0;
  };
  // 높이: 한낮이면 맨 위, 해 뜰 때·질 때는 바닥 선 바로 위 (2026-12-17 사용자 요청). 해가 지면 그리지 않는다(밤)
  const sunPos = () => {
    const r = scene.uv ? 34 : 20;
    return { x: w * 0.82, y: skyY(scene.layer?.height, h, 44, floor, r), r };
  };
  const manPos = () => {
    const x = w * 0.17;
    return { x, ground: floor - pileAt(x), k: snowmanScale(memory.manSec) };
  };

  function splash(x: number, y: number, n: number, up: number, ring: boolean) {
    if (bits.length > 160) return;
    if (ring) bits.push({ x, y, vx: 0, vy: 0, life: 0.4, kind: 'ring', r: 1 });
    for (let k = 0; k < n; k++)
      bits.push({
        x,
        y: y - 1,
        vx: rand(-70, 70) * up,
        vy: rand(-170, -90) * up,
        life: 0.45,
        kind: 'drop',
        r: 1.3,
      });
  }

  function makeBolt(at?: number): { pts: Pt[]; branch: Pt[]; t: number } {
    const pts: Pt[] = [];
    let x = at ?? rand(w * 0.15, w * 0.85);
    const end = floor * rand(0.4, 0.65);
    for (let y = 0; y < end; y += 20) {
      pts.push([x, y]);
      x += rand(-16, 16);
    }
    const from = pts[Math.floor(pts.length / 2)] ?? [x, end / 2];
    const branch: Pt[] = [from];
    let bx = from[0];
    for (let y = from[1]; y < from[1] + end * 0.3; y += 18) {
      bx += rand(4, 18) * (from[0] > w / 2 ? -1 : 1);
      branch.push([bx, y]);
    }
    return { pts, branch, t: 0 };
  }

  // ── 움직이기 ──
  function step(dt: number) {
    const t = performance.now() / 1000;
    if (pile) {
      memory.snowSec += dt;
      memory.manSec += dt;
      for (const f of flakes) {
        f.y += f.vy * dt;
        f.x += (Math.sin(t * 1.3 + f.phase) * 16 + drift) * dt;
        f.rot += f.spin * dt;
        if (f.y >= floor - pileAt(f.x)) {
          if (f.x > 0 && f.x < w) addSnow(pile, f.x, w, 3.2 * (f.r / 3), PILE_MAX);
          Object.assign(f, newFlake(false));
        } else if (f.x > w + 30) f.x = -20;
      }
      for (let i = 1; i < PILE_BINS - 1; i++) {
        const a = pile[i - 1]!;
        const b = pile[i]!;
        const cc = pile[i + 1]!;
        pile[i] = b + ((a + cc) / 2 - b) * Math.min(1, dt * 0.8);
      }
    } else {
      for (const f of flakes) {
        f.y += f.vy * dt;
        f.x += (Math.sin(t * 1.3 + f.phase) * 16 + drift) * dt;
        if (f.y >= surface()) Object.assign(f, newFlake(false));
      }
    }
    // 물이 차오른다 (화면 높이의 55%까지)
    if (rise > 0) memory.water = Math.min(waterMax(), memory.water + rise * dt);
    const top = surface();
    for (const d of drops) {
      d.y += d.vy * dt;
      d.x += windX * dt;
      if (d.y >= top) {
        // 물 위면 동그란 물결 + 작은 튐, 바닥이면 튀는 물방울
        if (memory.water > 4) splash(d.x, top, Math.random() < 0.4 ? 1 : 0, 0.5, true);
        else splash(d.x, top, light ? 1 : Math.random() < 0.5 ? 2 : 3, light ? 0.5 : 1, true);
        Object.assign(d, newDrop(false));
      }
    }
    // 누른 구름 아래 잠깐 비
    for (const cl of clouds) {
      cl.x += cl.v * dt;
      if (cl.x - 90 * cl.s > w) cl.x = -90 * cl.s;
      if (cl.rainT > 0) {
        cl.rainT -= dt;
        if (Math.random() < dt * 30)
          bits.push({
            x: cl.x + rand(-40, 50) * cl.s,
            y: cl.y + 14 * cl.s,
            vx: 0,
            vy: 380,
            life: 2,
            kind: 'drop',
            r: 1.4,
          });
      }
    }
    for (let i = bits.length - 1; i >= 0; i--) {
      const b = bits[i]!;
      b.life -= dt;
      if (b.kind === 'ring') b.r += dt * 60;
      else if (b.kind === 'puff') {
        // 공기 방울: 흔들리며 올라가고 물 위에 닿으면 사라진다 (크기는 그대로)
        b.vx = Math.sin(t * 4 + b.y / 20) * 8;
        b.x += b.vx * dt;
        b.y += b.vy * dt;
      } else {
        b.vy += 900 * dt;
        b.x += b.vx * dt;
        b.y += b.vy * dt;
        const ground = pile ? floor - pileAt(b.x) : top;
        if (b.y >= ground) {
          // 눈덩이 조각은 쌓인 눈으로
          if (b.kind === 'chunk' && pile && b.x > 0 && b.x < w)
            addSnow(pile, b.x, w, b.r, PILE_MAX);
          if (b.kind === 'drop' && b.vy > 300) splash(b.x, ground, 0, 0, true);
          b.life = 0;
        }
      }
      if (b.life <= 0) bits.splice(i, 1);
    }
    for (const b of bands) {
      b.x += b.v * dt;
      if (b.v > 0 && b.x - b.len / 2 > w) b.x = -b.len / 2;
      if (b.v < 0 && b.x + b.len / 2 < 0) b.x = w + b.len / 2;
    }
    for (let i = clears.length - 1; i >= 0; i--) {
      clears[i]!.t -= dt;
      if (clears[i]!.t <= 0) clears.splice(i, 1);
    }
    for (const g of grains) {
      g.x += g.vx * dt;
      g.y += (Math.sin(t * 3 + g.phase) * 14 + g.vy) * dt;
      g.vy *= 1 - Math.min(1, dt * 2);
      if (g.x > w + 4 || g.y < -4 || g.y > floor) {
        g.x = -4;
        g.y = rand(0, floor);
        g.vy = 0;
      }
    }
    if (scene.dust) {
      nextWeed -= dt;
      if (weed) {
        weed.x += 60 * dt;
        weed.rot += 3 * dt;
        if (weed.x > w + 30) weed = null;
      } else if (nextWeed <= 0) {
        weed = { x: -30, rot: 0 };
        nextWeed = rand(12, 22);
      }
    }
    for (const l of leaves) {
      l.x += l.vx * dt;
      l.y += (Math.sin(t * 2 + l.phase) * 40 + 18) * dt;
      l.rot += l.spin * dt;
      if (l.x > w + 40 || l.y > floor) Object.assign(l, newLeaf(false));
    }
    // 바람에 날아가는 물건 (한 번에 2개까지, 천천히)
    if (scene.wind) {
      nextThing -= dt;
      if (nextThing <= 0 && things.length < 2) {
        things.push(newThing());
        nextThing = rand(5, 10);
      }
      for (let i = things.length - 1; i >= 0; i--) {
        const o = things[i]!;
        o.x += (o.vx + o.boost) * dt;
        o.y += (Math.sin(t * 1.2 + o.phase) * 22 + (o.kind === 'balloon' ? -8 : 4)) * dt;
        o.rot += (o.spin + o.boost / 200) * dt;
        o.boost *= 1 - Math.min(1, dt * 0.8);
        if (o.x > w + 60 || o.y < -60) things.splice(i, 1);
      }
    }
    // 물속 생물
    if (memory.water > 0) {
      const life = seaLife(memory.water);
      while (fish.length < life.fish) fish.push(newFish(false));
      if (life.shark) {
        nextShark -= dt;
        if (!shark && nextShark <= 0) shark = newFish(true);
      }
      for (const f of [...fish, ...(shark ? [shark] : [])]) {
        f.x += f.dir * (f.v + f.flee) * dt;
        f.flee *= 1 - Math.min(1, dt * 1.5);
        if ((f.dir === 1 && f.x > w + 60) || (f.dir === -1 && f.x < -60)) {
          if (f === shark) {
            shark = null;
            nextShark = rand(10, 18);
          } else Object.assign(f, newFish(false));
        }
      }
      if (life.bubbles && Math.random() < dt * 3)
        bits.push({
          x: rand(10, w - 10),
          y: floor - 4,
          vx: 0,
          vy: -rand(20, 40),
          life: memory.water / 30,
          kind: 'puff',
          r: rand(1.5, 3),
        });
    }
    for (const l of layers) l.step(dt, t);
    // 맑은 날 새 떼 (밤엔 없음)
    if (!night && (sky === 'clear' || sky === 'partly')) {
      nextBirds -= dt;
      if (nextBirds <= 0 && birds.length === 0) {
        birds.push({
          x: -40,
          y: rand(h * 0.12, h * 0.35),
          v: rand(40, 60),
          n: 3 + Math.floor(rand(0, 3)),
        });
        nextBirds = rand(14, 24);
      }
      for (let i = birds.length - 1; i >= 0; i--) {
        birds[i]!.x += birds[i]!.v * dt;
        if (birds[i]!.x > w + 80) birds.splice(i, 1);
      }
    }
    if (sunSpin > 0) sunSpin = Math.max(0, sunSpin - dt * 2.5);
    if (storm) {
      nextBolt -= dt;
      if (bolt) {
        bolt.t += dt;
        if (bolt.t > 0.45) bolt = null;
      } else if (nextBolt <= 0) {
        bolt = makeBolt();
        nextBolt = rand(6, 13);
      }
    }
  }

  // ── 그리기 ──
  function draw() {
    // 변환과 상관없이 그림판 전체를 지운다 (크기가 어긋나도 남는 자국이 없게)
    c.save();
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.clearRect(0, 0, canvas.width, canvas.height);
    c.restore();
    const t = performance.now() / 1000;
    softly(() => {
      for (const l of layers) l.back(t);
      if (bands.length) drawFog();
    });
    if (showSun) drawSun(t);
    for (const b of birds) drawBirds(b, t);
    softly(() => {
      for (const cl of clouds) drawCloud(cl);
    });
    if (bolt) drawBolt(bolt);
    softly(() => {
      // 물 (물속 생물은 물 뒤에 흐리게 보이도록 먼저)
      if (memory.water > 0) drawWater(t);
      drawDrops();
      drawBits();
      drawFlakes();
    });
    if (pile) {
      drawPile();
      const m = manPos();
      drawSnowman(m.x, m.ground, m.k);
    }
    for (const l of leaves) drawLeaf(l);
    for (const o of things) drawThing(o);
    softly(() => {
      if (scene.dust) drawDust();
      for (const l of layers) l.front(t);
    });
  }

  function drawFog() {
    for (const b of bands) {
      const g = c.createRadialGradient(b.x, b.y, 0, b.x, b.y, b.len / 2);
      g.addColorStop(0, colors.fog);
      g.addColorStop(1, 'transparent');
      c.save();
      c.translate(b.x, b.y);
      c.scale(1, b.thick / b.len);
      c.translate(-b.x, -b.y);
      c.fillStyle = g;
      c.globalAlpha = 0.6;
      c.beginPath();
      c.arc(b.x, b.y, b.len / 2, 0, Math.PI * 2);
      c.fill();
      c.restore();
    }
    // 누른 곳은 걷힌다
    c.globalCompositeOperation = 'destination-out';
    for (const k of clears) {
      const g = c.createRadialGradient(k.x, k.y, 0, k.x, k.y, 80);
      g.addColorStop(0, `rgba(0,0,0,${Math.min(1, k.t / 1.5)})`);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      c.fillStyle = g;
      c.fillRect(k.x - 80, k.y - 80, 160, 160);
    }
    c.globalCompositeOperation = 'source-over';
    c.globalAlpha = 1;
  }

  function drawSun(t: number) {
    const big = scene.uv;
    const { x, y, r } = sunPos();
    const pulse = big ? 1 + Math.sin(t * 1.4) * 0.08 : 1;
    const glow = c.createRadialGradient(x, y, r * 0.6, x, y, r * (big ? 3.4 : 2.4) * pulse);
    glow.addColorStop(0, colors.sun);
    glow.addColorStop(1, 'transparent');
    c.globalAlpha = big ? 0.45 : 0.3;
    c.fillStyle = glow;
    c.fillRect(x - r * 4, y - r * 4, r * 8, r * 8);
    c.globalAlpha = big ? 0.7 : 0.5;
    c.strokeStyle = colors.sun;
    c.lineCap = 'round';
    c.lineWidth = big ? 3 : 2;
    const rays = big ? 12 : 8;
    const turn = t * (big ? 0.25 : 0.12) + sunSpin * sunSpin * 6;
    c.beginPath();
    for (let k = 0; k < rays; k++) {
      const a = (k / rays) * Math.PI * 2 + turn;
      const r1 = r + 6;
      const r2 = r + (big ? 18 : 11) + (k % 2 ? 0 : big ? 7 : 3);
      c.moveTo(x + Math.cos(a) * r1, y + Math.sin(a) * r1);
      c.lineTo(x + Math.cos(a) * r2, y + Math.sin(a) * r2);
    }
    c.stroke();
    c.globalAlpha = big ? 0.9 : 0.7;
    c.fillStyle = colors.sun;
    c.beginPath();
    c.arc(x, y, r, 0, Math.PI * 2);
    c.fill();
    if (big) {
      // 자외선이 강한 날: 선글라스
      c.globalAlpha = 0.85;
      c.fillStyle = colors.ink;
      c.beginPath();
      c.roundRect(x - r * 0.62, y - r * 0.2, r * 0.52, r * 0.34, r * 0.12);
      c.roundRect(x + r * 0.1, y - r * 0.2, r * 0.52, r * 0.34, r * 0.12);
      c.fill();
      c.strokeStyle = colors.ink;
      c.lineWidth = 1.6;
      c.beginPath();
      c.moveTo(x - r * 0.1, y - r * 0.12);
      c.lineTo(x + r * 0.1, y - r * 0.12);
      c.stroke();
      c.beginPath();
      c.arc(x, y + r * 0.3, r * 0.28, 0.15 * Math.PI, 0.85 * Math.PI);
      c.stroke();
    }
    c.globalAlpha = 1;
  }

  function drawBirds(b: Birds, t: number) {
    c.strokeStyle = colors.ink;
    c.globalAlpha = 0.45;
    c.lineWidth = 1.4;
    c.lineCap = 'round';
    for (let i = 0; i < b.n; i++) {
      // V자 대형
      const x = b.x - Math.abs(i - (b.n - 1) / 2) * 16;
      const y = b.y + (i - (b.n - 1) / 2) * 10;
      const flap = Math.sin(t * 9 + i) * 3;
      c.beginPath();
      c.moveTo(x - 6, y - 2 + flap);
      c.quadraticCurveTo(x - 3, y - 4 + flap, x, y);
      c.quadraticCurveTo(x + 3, y - 4 + flap, x + 6, y - 2 + flap);
      c.stroke();
    }
    c.globalAlpha = 1;
  }

  function drawCloud(cl: Cloud) {
    const s = cl.s * (w < 400 ? 0.9 : 1.1);
    c.fillStyle = storm ? colors.cloudDark : colors.cloud;
    c.globalAlpha = storm ? 0.55 : 0.5;
    c.beginPath();
    for (const [dx, dy, r] of [
      [-34, 4, 16],
      [-14, -8, 22],
      [10, -14, 26],
      [34, -2, 18],
      [50, 6, 12],
    ] as const) {
      c.moveTo(cl.x + (dx + r) * s, cl.y + dy * s);
      c.arc(cl.x + dx * s, cl.y + dy * s, r * s, 0, Math.PI * 2);
    }
    c.roundRect(cl.x - 46 * s, cl.y, 104 * s, 16 * s, 8 * s);
    c.fill();
    c.globalAlpha = 1;
  }

  function drawBolt(b: { pts: Pt[]; branch: Pt[]; t: number }) {
    const k = b.t < 0.08 ? 1 : b.t < 0.14 ? 0.2 : b.t < 0.22 ? 0.8 : 1 - b.t / 0.45;
    c.globalAlpha = 0.16 * k;
    c.fillStyle = colors.flash;
    c.fillRect(0, 0, w, h);
    c.globalAlpha = Math.max(0, k);
    c.strokeStyle = colors.flash;
    c.lineJoin = 'round';
    for (const [line, width] of [
      [b.pts, 2.4],
      [b.branch, 1.3],
    ] as const) {
      c.lineWidth = width;
      c.shadowColor = colors.flash;
      c.shadowBlur = 12;
      c.beginPath();
      line.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
      c.stroke();
    }
    c.shadowBlur = 0;
    c.globalAlpha = 1;
  }

  function drawWater(t: number) {
    const top = surface();
    // 물속 생물
    for (const f of fish) drawFish(f, top, false);
    if (shark) drawFish(shark, top, true);
    c.fillStyle = colors.water;
    c.globalAlpha = 0.28;
    c.beginPath();
    c.moveTo(0, floor + 2);
    for (let x = 0; x <= w; x += 12) c.lineTo(x, top + Math.sin(t * 2 + x / 30) * 2.5);
    c.lineTo(w, floor + 2);
    c.closePath();
    c.fill();
    c.globalAlpha = 0.6;
    c.strokeStyle = colors.rain;
    c.lineWidth = 1.4;
    c.beginPath();
    for (let x = 0; x <= w; x += 12) {
      const y = top + Math.sin(t * 2 + x / 30) * 2.5;
      if (x === 0) c.moveTo(x, y);
      else c.lineTo(x, y);
    }
    c.stroke();
    c.globalAlpha = 1;
  }

  function drawFish(f: Fish, top: number, isShark: boolean) {
    const depth = floor - top;
    const y = top + 14 + f.y * Math.max(0, depth - 28);
    const s = f.size;
    const wag = Math.sin(performance.now() / 160 + f.phase) * 0.25;
    c.save();
    c.translate(f.x, y);
    c.scale(f.dir, 1);
    c.globalAlpha = isShark ? 0.55 : 0.7;
    c.fillStyle = isShark ? colors.shark : f.alt ? colors.fishAlt : colors.fish;
    c.beginPath();
    if (isShark) {
      // 상어: 긴 몸 + 등지느러미 + 꼬리
      c.moveTo(s, 0);
      c.quadraticCurveTo(s * 0.3, -s * 0.32, -s * 0.7, -s * 0.08);
      c.lineTo(-s * (1.05 + wag * 0.2), -s * 0.35);
      c.lineTo(-s * 0.85, 0);
      c.lineTo(-s * (1.05 - wag * 0.2), s * 0.3);
      c.lineTo(-s * 0.7, s * 0.08);
      c.quadraticCurveTo(s * 0.3, s * 0.26, s, 0);
      c.moveTo(-s * 0.05, -s * 0.22);
      c.lineTo(-s * 0.25, -s * 0.6);
      c.lineTo(-s * 0.4, -s * 0.18);
    } else {
      c.ellipse(0, 0, s, s * 0.55, 0, 0, Math.PI * 2);
      c.moveTo(-s * 0.8, 0);
      c.lineTo(-s * 1.5, -s * (0.5 + wag));
      c.lineTo(-s * 1.5, s * (0.5 - wag));
    }
    c.fill();
    c.fillStyle = colors.ink;
    c.beginPath();
    c.arc(
      s * (isShark ? 0.62 : 0.45),
      -s * (isShark ? 0.06 : 0.1),
      isShark ? 1.8 : 1.3,
      0,
      Math.PI * 2,
    );
    c.fill();
    c.restore();
    c.globalAlpha = 1;
  }

  function drawDrops() {
    c.fillStyle = colors.rain;
    c.globalAlpha = 0.55;
    const slant = windX / 700;
    for (const d of drops) {
      c.beginPath();
      c.moveTo(d.x - slant * d.len, d.y - d.len);
      c.quadraticCurveTo(d.x + 1.8, d.y - 2, d.x, d.y);
      c.quadraticCurveTo(d.x - 1.8, d.y - 2, d.x - slant * d.len, d.y - d.len);
      c.fill();
    }
    c.globalAlpha = 1;
  }

  function drawBits() {
    for (const b of bits) {
      if (b.kind === 'ring') {
        c.globalAlpha = Math.min(0.6, b.life * 1.6);
        c.strokeStyle = colors.rain;
        c.lineWidth = 1;
        c.beginPath();
        c.ellipse(b.x, b.y, b.r, b.r * 0.3, 0, 0, Math.PI * 2);
        c.stroke();
      } else if (b.kind === 'puff') {
        // 공기 방울
        c.globalAlpha = 0.5;
        c.strokeStyle = colors.rain;
        c.lineWidth = 1;
        c.beginPath();
        c.arc(b.x, b.y, b.r, 0, Math.PI * 2);
        c.stroke();
        if (b.y < surface()) b.life = 0;
      } else {
        c.globalAlpha = b.kind === 'chunk' ? 0.9 : Math.min(0.6, b.life * 2);
        c.fillStyle = b.kind === 'chunk' ? colors.snowFill : colors.rain;
        c.beginPath();
        c.arc(b.x, b.y, b.r, 0, Math.PI * 2);
        c.fill();
        if (b.kind === 'chunk') {
          c.strokeStyle = colors.snowEdge;
          c.lineWidth = 0.8;
          c.stroke();
        }
      }
    }
    c.globalAlpha = 1;
  }

  function drawFlakes() {
    c.strokeStyle = colors.snow;
    c.lineCap = 'round';
    for (const f of flakes) {
      c.save();
      c.translate(f.x, f.y);
      c.rotate(f.rot);
      c.globalAlpha = 0.5 + f.r / 10;
      c.lineWidth = f.r > 3 ? 1.2 : 1;
      const arm = f.r * 1.7;
      c.beginPath();
      for (let k = 0; k < 6; k++) {
        const a = (k * Math.PI) / 3;
        const ax = Math.cos(a);
        const ay = Math.sin(a);
        c.moveTo(0, 0);
        c.lineTo(ax * arm, ay * arm);
        if (f.r > 2.8) {
          const bx = ax * arm * 0.55;
          const by = ay * arm * 0.55;
          const s = arm * 0.32;
          c.moveTo(bx, by);
          c.lineTo(bx + Math.cos(a + 0.7) * s, by + Math.sin(a + 0.7) * s);
          c.moveTo(bx, by);
          c.lineTo(bx + Math.cos(a - 0.7) * s, by + Math.sin(a - 0.7) * s);
        }
      }
      c.stroke();
      c.restore();
    }
    c.globalAlpha = 1;
  }

  function drawPile() {
    if (!pile) return;
    c.fillStyle = colors.snowFill;
    c.strokeStyle = colors.snowEdge;
    c.lineWidth = 1.2;
    c.beginPath();
    c.moveTo(0, floor + 2);
    let px = 0;
    let py = floor - (pile[0] ?? 0);
    c.lineTo(px, py);
    for (let i = 1; i < PILE_BINS; i++) {
      const x = ((i + 0.5) / PILE_BINS) * w;
      const y = floor - (pile[i] ?? 0);
      c.quadraticCurveTo(px, py, (px + x) / 2, (py + y) / 2);
      px = x;
      py = y;
    }
    c.lineTo(w, py);
    c.lineTo(w, floor + 2);
    c.closePath();
    c.fill();
    c.stroke();
  }

  /** 눈사람 공 세 개의 자리 (누르기에도 씀) */
  function snowmanBalls(ground: number, k: number) {
    const sec = memory.manSec;
    const stage = snowmanStage(sec);
    const grow = (n: number) => Math.min(1, Math.max(0, (sec - SNOWMAN_STEPS[n - 1]!) / 2));
    const r1 = stage >= 1 ? 17 * k * grow(1) : 0;
    const r2 = stage >= 2 ? 12.5 * k * grow(2) : 0;
    const r3 = stage >= 3 ? 9 * k * grow(3) : 0;
    const y1 = ground - r1 + 3;
    const y2 = y1 - r1 - r2 + 5 * k;
    const y3 = y2 - r2 - r3 + 4 * k;
    return { stage, grow, r1, r2, r3, y1, y2, y3 };
  }

  function drawSnowman(x: number, ground: number, k: number) {
    const { stage, grow, r1, r2, r3, y1, y2, y3 } = snowmanBalls(ground, k);
    if (stage === 0) return;
    if (stage >= 5) {
      c.strokeStyle = colors.stick;
      c.lineWidth = 2 * k;
      c.globalAlpha = grow(5);
      c.beginPath();
      c.moveTo(x - r2 + 2, y2);
      c.lineTo(x - r2 - 14 * k, y2 - 9 * k);
      c.moveTo(x - r2 - 9 * k, y2 - 6 * k);
      c.lineTo(x - r2 - 12 * k, y2 - 13 * k);
      c.moveTo(x + r2 - 2, y2);
      c.lineTo(x + r2 + 14 * k, y2 - 7 * k);
      c.stroke();
      c.globalAlpha = 1;
    }
    c.fillStyle = colors.snowFill;
    c.strokeStyle = colors.snowEdge;
    c.lineWidth = 1.4;
    for (const [cy, r] of [
      [y1, r1],
      [y2, r2],
      [y3, r3],
    ] as const) {
      if (r <= 0) continue;
      c.beginPath();
      c.arc(x, cy, r, 0, Math.PI * 2);
      c.fill();
      c.stroke();
    }
    if (stage >= 4) {
      c.globalAlpha = grow(4);
      c.fillStyle = colors.ink;
      for (const dx of [-3.2, 3.2]) {
        c.beginPath();
        c.arc(x + dx * k, y3 - 2 * k, 1.3 * k, 0, Math.PI * 2);
        c.fill();
      }
      for (const dy of [-3, 1, 5]) {
        c.beginPath();
        c.arc(x, y2 + dy * k, 1.2 * k, 0, Math.PI * 2);
        c.fill();
      }
      c.fillStyle = colors.carrot;
      c.beginPath();
      c.moveTo(x, y3);
      c.lineTo(x + 8 * k, y3 + 1.5 * k);
      c.lineTo(x, y3 + 2.6 * k);
      c.fill();
      c.globalAlpha = 1;
    }
    if (stage >= 5) {
      c.globalAlpha = grow(5);
      c.fillStyle = colors.scarf;
      c.beginPath();
      c.roundRect(x - r3 - 1, y3 + r3 - 3 * k, r3 * 2 + 2, 4 * k, 2);
      c.roundRect(x + r3 - 5 * k, y3 + r3, 4 * k, 9 * k, 2);
      c.fill();
      c.globalAlpha = 1;
    }
  }

  function drawLeaf(l: Leaf) {
    c.save();
    c.translate(l.x, l.y);
    c.rotate(l.rot);
    c.globalAlpha = 0.75;
    const s = l.size;
    if (scene.season === 'winter') {
      c.rotate(-l.rot);
      c.strokeStyle = colors.snowEdge;
      c.globalAlpha = 0.45;
      c.lineWidth = 1;
      c.beginPath();
      c.moveTo(-s * 1.6, 0);
      c.quadraticCurveTo(0, -s * 0.25, s * 1.6, -s * 0.1);
      c.stroke();
    } else if (scene.season === 'spring') {
      c.fillStyle = colors.petal;
      c.beginPath();
      c.moveTo(0, -s * 0.6);
      c.quadraticCurveTo(s * 0.7, -s * 0.3, s * 0.15, s * 0.6);
      c.lineTo(0, s * 0.4);
      c.lineTo(-s * 0.15, s * 0.6);
      c.quadraticCurveTo(-s * 0.7, -s * 0.3, 0, -s * 0.6);
      c.fill();
    } else {
      c.fillStyle = l.alt ? colors.leafAlt : colors.leaf;
      c.beginPath();
      c.moveTo(-s, 0);
      c.quadraticCurveTo(0, -s * 0.7, s, 0);
      c.quadraticCurveTo(0, s * 0.7, -s, 0);
      c.fill();
      c.strokeStyle = colors.ink;
      c.globalAlpha = 0.25;
      c.lineWidth = 0.8;
      c.beginPath();
      c.moveTo(-s, 0);
      c.lineTo(s, 0);
      c.stroke();
    }
    c.restore();
  }

  function drawThing(o: Thing) {
    c.save();
    c.translate(o.x, o.y);
    c.rotate(o.rot);
    c.globalAlpha = 0.7;
    c.lineWidth = 1.4;
    c.strokeStyle = colors.ink;
    c.lineJoin = 'round';
    c.lineCap = 'round';
    switch (o.kind) {
      case 'umbrella': {
        // 뒤집히려는 우산
        c.fillStyle = colors.thingA;
        c.beginPath();
        c.moveTo(-16, 0);
        c.quadraticCurveTo(-12, -14, 0, -15);
        c.quadraticCurveTo(12, -14, 16, 0);
        c.quadraticCurveTo(11, -4, 5, 0);
        c.quadraticCurveTo(0, -4, -5, 0);
        c.quadraticCurveTo(-11, -4, -16, 0);
        c.fill();
        c.stroke();
        c.beginPath();
        c.moveTo(0, -15);
        c.lineTo(0, 12);
        c.quadraticCurveTo(0, 16, 4, 15);
        c.stroke();
        break;
      }
      case 'hat': {
        c.fillStyle = colors.thingB;
        c.beginPath();
        c.ellipse(0, 4, 16, 4, 0, 0, Math.PI * 2);
        c.fill();
        c.stroke();
        c.beginPath();
        c.moveTo(-9, 3);
        c.quadraticCurveTo(-9, -10, 0, -10);
        c.quadraticCurveTo(9, -10, 9, 3);
        c.fill();
        c.stroke();
        c.fillStyle = colors.thingA;
        c.fillRect(-9, -1, 18, 3);
        break;
      }
      case 'bag': {
        // 비닐봉지
        c.fillStyle = colors.cloud;
        c.beginPath();
        c.moveTo(-10, -8);
        c.lineTo(-6, -8);
        c.quadraticCurveTo(-5, -3, 0, -3);
        c.quadraticCurveTo(5, -3, 6, -8);
        c.lineTo(10, -8);
        c.quadraticCurveTo(13, 6, 8, 12);
        c.quadraticCurveTo(0, 15, -8, 12);
        c.quadraticCurveTo(-13, 6, -10, -8);
        c.fill();
        c.stroke();
        break;
      }
      case 'paper': {
        c.fillStyle = colors.snowFill;
        c.beginPath();
        c.moveTo(-10, -12);
        c.lineTo(6, -12);
        c.lineTo(10, -8);
        c.lineTo(10, 12);
        c.lineTo(-10, 12);
        c.closePath();
        c.fill();
        c.stroke();
        c.globalAlpha = 0.4;
        c.beginPath();
        for (const y of [-5, 0, 5]) {
          c.moveTo(-6, y);
          c.lineTo(6, y);
        }
        c.stroke();
        break;
      }
      case 'balloon': {
        c.fillStyle = colors.scarf;
        c.beginPath();
        c.ellipse(0, -6, 9, 11, 0, 0, Math.PI * 2);
        c.fill();
        c.stroke();
        c.beginPath();
        c.moveTo(0, 5);
        c.quadraticCurveTo(4, 12, -1, 18);
        c.quadraticCurveTo(-4, 22, 1, 26);
        c.stroke();
        break;
      }
    }
    c.restore();
  }

  function drawDust() {
    c.fillStyle = colors.dust;
    // 뿌연 막
    c.globalAlpha = 0.12;
    c.fillRect(0, 0, w, h);
    for (const g of grains) {
      c.globalAlpha = 0.35 + g.r / 4;
      c.beginPath();
      // 바람에 끌리는 알갱이 (조금 길쭉)
      c.ellipse(g.x, g.y, g.r * 1.8, g.r, 0, 0, Math.PI * 2);
      c.fill();
    }
    if (weed) {
      // 굴러가는 마른 덤불
      const r = 12;
      const y = floor - r;
      c.save();
      c.translate(weed.x, y + Math.abs(Math.sin(weed.rot * 1.5)) * -6);
      c.rotate(weed.rot);
      c.globalAlpha = 0.6;
      c.strokeStyle = colors.stick;
      c.lineWidth = 1;
      c.beginPath();
      for (let k = 0; k < 9; k++) {
        const a = (k / 9) * Math.PI * 2;
        c.moveTo(0, 0);
        c.quadraticCurveTo(
          Math.cos(a + 0.8) * r,
          Math.sin(a + 0.8) * r,
          Math.cos(a) * r,
          Math.sin(a) * r,
        );
      }
      c.arc(0, 0, r, 0, Math.PI * 2);
      c.stroke();
      c.restore();
    }
    c.globalAlpha = 1;
  }

  // ── 누르기 ──
  function tap(x: number, screenY: number): boolean {
    const y = screenY - top;
    // 눈사람: 부서져 조각이 쌓인 눈으로, 처음부터 다시 만들어진다
    if (pile) {
      const m = manPos();
      const b = snowmanBalls(m.ground, m.k);
      const hit = [
        [b.y1, b.r1],
        [b.y2, b.r2],
        [b.y3, b.r3],
      ].some(([cy, r]) => r! > 0 && Math.hypot(x - m.x, y - cy!) <= r! + 6);
      if (hit) {
        for (let k = 0; k < 26; k++)
          bits.push({
            x: m.x + rand(-b.r1, b.r1),
            y: rand(b.y3 - b.r3, b.y1 + b.r1 * 0.5),
            vx: rand(-140, 140),
            vy: rand(-260, -60),
            life: 3,
            kind: 'chunk',
            r: rand(1.5, 3.5) * m.k,
          });
        memory.manSec = 0;
        return true;
      }
    }
    // 해: 빛살이 빙글
    if (showSun) {
      const s = sunPos();
      if (Math.hypot(x - s.x, y - s.y) <= s.r + 14) {
        sunSpin = 1;
        return true;
      }
    }
    // 구름: 그 아래로 잠깐 비
    for (const cl of clouds) {
      if (Math.abs(x - cl.x - 8 * cl.s) < 56 * cl.s && Math.abs(y - cl.y) < 28 * cl.s) {
        cl.rainT = 2.2;
        return true;
      }
    }
    // 물: 첨벙 + 근처 물고기가 달아난다
    if (memory.water > 0 && y >= surface() - 10) {
      splash(x, surface(), 6, 1.3, true);
      for (const f of [...fish, ...(shark ? [shark] : [])]) {
        if (Math.abs(f.x - x) < 120) {
          f.dir = f.x < x ? -1 : 1;
          f.flee = 140;
        }
      }
      return true;
    }
    // 바람에 날리는 물건: 휙
    for (const o of things) {
      if (Math.hypot(x - o.x, y - o.y) < 26) {
        o.boost = 260;
        return true;
      }
    }
    // 안개: 누른 곳이 걷힌다
    if (bands.length) {
      clears.push({ x, y, t: 3 });
      return true;
    }
    // 미세먼지: 알갱이가 흩어진다
    if (grains.length) {
      for (const g of grains) {
        const d = Math.hypot(g.x - x, g.y - y);
        if (d < 90) {
          g.vx += ((g.x - x) / (d || 1)) * 120;
          g.vy += ((g.y - y) / (d || 1)) * 120;
        }
      }
      return true;
    }
    // 뇌우: 누른 곳으로 번개
    if (storm && !bolt) {
      bolt = makeBolt(x);
      return true;
    }
    // 달·꽃잎·등불·불꽃 …
    for (const l of layers) if (l.tap(x, y)) return true;
    return false;
  }

  if (reduced) {
    for (let i = 0; i < 30; i++) step(0.03);
    draw();
    return none;
  }

  let raf = 0;
  let last = 0;
  // 마지막으로 만진 시각 — 3분 넘게 안 만지면 천천히 그린다 (2026-12-16 점검 Q9)
  let touchedAt = performance.now();
  const onTouch = () => {
    touchedAt = performance.now();
  };
  let ceilCheck = 0;
  const frame = (now: number) => {
    const gap = frameGap(now, touchedAt);
    if (last && now - last < gap) {
      raf = requestAnimationFrame(frame);
      return;
    }
    // 멈췄다 돌아온 때 크게 튀지 않게 한 장 시간을 묶는다 (천천히 그릴 때는 한 장이 길다)
    const dt = last ? Math.min(gap > FRAME_MS ? 0.12 : 0.05, (now - last) / 1000) : 0;
    last = now;
    // 화면 크기가 resize 이벤트 없이 바뀌었으면 (앱 전환 중 잠깐 다른 크기를 알려 준 뒤 등) 다시 잡는다
    if (window.innerWidth !== w || window.innerHeight !== vh) resize();
    // 화면을 옮기면 제목 줄 높이가 달라진다 — 1초마다 확인
    ceilCheck += dt;
    if (ceilCheck > 1) {
      ceilCheck = 0;
      if (Math.abs(Math.max(0, Math.min(vh * 0.3, ceilOf())) - top) > 1) resize();
    }
    step(dt);
    draw();
    raf = requestAnimationFrame(frame);
  };
  /**
   * 앱에 돌아오면 그림판을 새로 잡는다 (2026-12-15 사용자 제보 "나갔다 오면 깨짐"): 안드로이드는 뒤에 있는 동안
   * canvas 메모리를 회수하거나 잠깐 다른 화면 크기를 알려 주는데, 그대로 이어 그리면 안 지워진 줄무늬가 남는다.
   * canvas.width를 다시 정하면 그림판 전체가 비워지고 설정도 처음부터
   */
  const onVisible = () => {
    cancelAnimationFrame(raf);
    last = 0;
    if (document.visibilityState === 'visible') {
      resize();
      raf = requestAnimationFrame(frame);
    }
  };
  const onResize = () => resize();
  const onRestored = () => resize();
  raf = requestAnimationFrame(frame);
  for (const e of TOUCH_EVENTS)
    window.addEventListener(e, onTouch, { capture: true, passive: true });
  document.addEventListener('visibilitychange', onVisible);
  window.addEventListener('resize', onResize);
  window.addEventListener('pageshow', onVisible);
  canvas.addEventListener('contextrestored', onRestored);
  return {
    stop: () => {
      cancelAnimationFrame(raf);
      for (const e of TOUCH_EVENTS) window.removeEventListener(e, onTouch, { capture: true });
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('resize', onResize);
      window.removeEventListener('pageshow', onVisible);
      canvas.removeEventListener('contextrestored', onRestored);
    },
    tap,
  };
}
