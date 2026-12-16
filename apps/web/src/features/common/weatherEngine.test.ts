import { frameGap, startWeather, type WeatherColors, type WeatherScene } from './weatherEngine';
import type { SkyColors } from './skyExtras';

/** 그리기 명령은 무시하는 가짜 2D 그림판 */
function fakeCanvas() {
  const canvas = document.createElement('canvas');
  const widths: number[] = [];
  let width = 0;
  Object.defineProperty(canvas, 'width', {
    get: () => width,
    set: (v: number) => {
      width = v;
      widths.push(v);
    },
  });
  const ctx = new Proxy({} as Record<string, unknown>, {
    get: (t, k) => (k in t ? t[k as string] : () => undefined),
    set: (t, k, v) => {
      t[k as string] = v;
      return true;
    },
  });
  canvas.getContext = (() => ctx) as unknown as HTMLCanvasElement['getContext'];
  return { canvas, widths };
}

it('날씨 그림판: 앱에 돌아오면 그림판을 새로 잡는다 (나갔다 오면 깨지던 문제)', () => {
  const { canvas, widths } = fakeCanvas();
  const scene = { sky: 'rain', rain: 'normal' } as unknown as WeatherScene;
  const colors = new Proxy({}, { get: () => '#000' }) as WeatherColors;
  const handle = startWeather(
    canvas,
    scene,
    colors,
    colors as unknown as SkyColors,
    () => 600,
    () => 56,
    false,
  );
  const before = widths.length;
  document.dispatchEvent(new Event('visibilitychange'));
  expect(widths.length).toBe(before + 1);
  window.dispatchEvent(new Event('pageshow'));
  expect(widths.length).toBe(before + 2);
  handle.stop();
  document.dispatchEvent(new Event('visibilitychange'));
  expect(widths.length).toBe(before + 2);
});

describe('안 만지면 천천히 (2026-12-16 점검 Q9)', () => {
  it('3분 안에는 초당 30장, 넘으면 초당 10장', () => {
    expect(frameGap(60_000, 0)).toBeLessThan(34);
    expect(frameGap(180_001, 0)).toBeGreaterThan(90);
    expect(frameGap(200_000, 190_000)).toBeLessThan(34);
  });
});
