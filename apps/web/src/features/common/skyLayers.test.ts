import { describe, expect, it } from 'vitest';
import { moonAt, type Festival, type Landmark, type SkyExtras } from '../../domain/skyScene';
import { createLandmark } from './skyLandmarks';
import { createSkyMore } from './skyMore';
import { createCitySky } from './skyCity';
import { createSky, type SkyColors } from './skyExtras';

/** 어떤 그리기 명령도 받아 주는 가짜 2D 그림판 */
const any: unknown = new Proxy(function () {}, {
  get: (_t, k) => (k === Symbol.toPrimitive ? () => 0 : any),
  apply: () => any,
  set: () => true,
});
const ctx = any as CanvasRenderingContext2D;
const colors = new Proxy(
  {},
  { get: (_t, k) => (k === 'rainbow' ? ['#f00', '#0f0'] : '#000') },
) as SkyColors;
const dims = { w: () => 360, h: () => 780, floor: () => 700 };

const all = (festival: Festival | null): SkyExtras => ({
  blossom: 'canola',
  maple: true,
  festival,
  meteors: 'many',
  aurora: true,
  rainbow: true,
  heat: true,
  frost: true,
  fireflies: true,
  glow: 'dusk',
  balloons: true,
  satellite: true,
  seagulls: true,
  palms: true,
  harbor: true,
  milkyWay: true,
  laser: true,
  sparkle: true,
  plane: true,
  bugs: 'butterfly',
  landmark: null,
  constellation: 'orion',
  eveningStar: true,
  santa: true,
  hail: true,
  eclipse: true,
});

const FESTIVALS: (Festival | null)[] = [
  null,
  'harvestMoon',
  'skyLantern',
  'krathong',
  'redLantern',
  'twinkle',
  'songkran',
  'fireworks',
  'bats',
  'diya',
  'holi',
  'iceLights',
  'paperLantern',
  'tanabata',
  'kites',
];

const LANDMARKS: Landmark[] = [
  'namsan',
  'gwangan',
  'cheomseongdae',
  'hallasan',
  'hanok',
  'skytree',
  'castle',
  'pagoda',
  'torii',
  'fuji',
  'ferris',
  'yatai',
  'taipei101',
  'pearl',
  'greatWall',
  'karst',
  'deer',
];

describe('밤하늘·도시 그림 (2026-12-15)', () => {
  it.each(FESTIVALS)('%s: 움직이고 그리고 눌러도 오류 없음', (festival) => {
    // 달 모양 다섯 가지 모두
    for (const day of [0, 4, 7.4, 11, 14.8]) {
      const moon = moonAt(Date.UTC(2000, 0, 6, 18, 14) + day * 86_400_000);
      const layer = {
        night: true,
        moon,
        moonDim: false,
        moonHalo: true,
        southern: day > 10,
        stars: true,
        extras: all(festival),
      };
      const handles = [
        createSky(ctx, layer, colors, dims),
        createCitySky(ctx, layer.extras, colors, dims, day > 5),
        createSkyMore(ctx, layer.extras, colors, dims),
        createLandmark(ctx, LANDMARKS[Math.floor(day) % LANDMARKS.length]!, colors, dims, true),
      ];
      for (let k = 0; k < 120; k++)
        for (const h of handles) {
          h.step(0.05, k * 0.05);
          h.back(k * 0.05);
          h.front(k * 0.05);
        }
      // 달 자리·빈 하늘·바닥을 누른다
      const hits = [
        [288, 109],
        [100, 100],
        [180, 690],
        [20, 650],
      ].map(([x, y]) => handles.some((h) => h.tap(x!, y!)));
      expect(hits[0]).toBe(true);
      for (let k = 0; k < 60; k++) for (const h of handles) h.step(0.05, 6 + k * 0.05);
    }
  });
});

describe('도시 실루엣 (2026-12-16)', () => {
  it.each(LANDMARKS)('%s: 낮·밤 그리고 눌러도 오류 없음', (kind) => {
    for (const night of [false, true]) {
      const h = createLandmark(ctx, kind, colors, dims, night);
      for (let k = 0; k < 80; k++) {
        h.step(0.05, k * 0.05);
        h.back(k * 0.05);
      }
      // 실루엣 자리(오른쪽 아래)를 누르면 반응 (사슴은 걸어 다녀서 제외)
      if (kind !== 'deer') expect(h.tap(360 * 0.74, 650)).toBe(true);
      for (let k = 0; k < 40; k++) h.step(0.05, 4 + k * 0.05);
    }
  });
});

it('해·달 자리: 높이 1이면 위 10%, 0이면 바닥 선 바로 위 (2026-12-17)', async () => {
  const { skyY } = await import('./skyExtras');
  expect(skyY(1, 800, 44, 700, 20)).toBe(80);
  expect(skyY(0, 800, 44, 700, 20)).toBe(674);
  expect(skyY(0.5, 800, 44, 700, 20)).toBe(377);
});
