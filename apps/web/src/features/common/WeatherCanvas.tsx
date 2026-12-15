import { useEffect, useRef } from 'react';
import type { SkyColors } from './skyExtras';
import { startWeather, type WeatherColors, type WeatherScene } from './weatherEngine';

/** 그림판 색 = 앱 색 토큰을 섞은 것 (밝은·어두운 화면 모두). canvas는 CSS 변수를 못 읽어서 한 번 풀어 둔다 */
const TOKENS: Record<keyof WeatherColors, string> = {
  snow: 'color-mix(in srgb, var(--tp-primary) 40%, var(--tp-fg-muted))',
  snowFill: 'color-mix(in srgb, var(--tp-primary) 14%, var(--tp-surface))',
  snowEdge: 'color-mix(in srgb, var(--tp-primary) 35%, var(--tp-fg-muted))',
  rain: 'color-mix(in srgb, var(--tp-primary) 60%, var(--tp-fg-muted))',
  ink: 'var(--tp-fg)',
  carrot: 'var(--tp-warning)',
  scarf: 'var(--tp-danger)',
  stick: 'color-mix(in srgb, var(--tp-warning) 45%, var(--tp-fg))',
  leaf: 'color-mix(in srgb, var(--tp-success) 85%, var(--tp-fg))',
  leafAlt: 'color-mix(in srgb, var(--tp-success) 60%, var(--tp-warning))',
  petal: 'color-mix(in srgb, var(--tp-danger) 35%, var(--tp-surface))',
  flash: 'color-mix(in srgb, var(--tp-warning) 25%, var(--tp-surface))',
  sun: 'color-mix(in srgb, var(--tp-warning) 75%, var(--tp-surface))',
  cloud: 'color-mix(in srgb, var(--tp-fg-muted) 30%, var(--tp-surface))',
  cloudDark: 'color-mix(in srgb, var(--tp-fg-muted) 65%, var(--tp-surface))',
  fog: 'color-mix(in srgb, var(--tp-fg-muted) 35%, var(--tp-surface))',
  dust: 'color-mix(in srgb, var(--tp-warning) 55%, var(--tp-fg-muted))',
  water: 'color-mix(in srgb, var(--tp-primary) 55%, var(--tp-mint))',
  fish: 'var(--tp-warning)',
  fishAlt: 'color-mix(in srgb, var(--tp-danger) 70%, var(--tp-warning))',
  shark: 'color-mix(in srgb, var(--tp-fg-muted) 80%, var(--tp-primary))',
  thingA: 'var(--tp-primary)',
  thingB: 'color-mix(in srgb, var(--tp-warning) 60%, var(--tp-surface))',
};
/** 밤하늘·명절·도시 색 (2026-12-15) */
const SKY: Record<Exclude<keyof SkyColors, 'rainbow'>, string> = {
  moon: 'color-mix(in srgb, var(--tp-warning) 30%, var(--tp-surface))',
  moonShade: 'color-mix(in srgb, var(--tp-fg-muted) 70%, var(--tp-surface))',
  star: 'color-mix(in srgb, var(--tp-warning) 20%, var(--tp-surface))',
  aurora: 'color-mix(in srgb, var(--tp-success) 70%, var(--tp-mint))',
  auroraAlt: 'color-mix(in srgb, var(--tp-primary) 55%, var(--tp-danger))',
  lantern: 'color-mix(in srgb, var(--tp-warning) 85%, var(--tp-danger))',
  red: 'var(--tp-danger)',
  petal: 'color-mix(in srgb, var(--tp-danger) 35%, var(--tp-surface))',
  plum: 'color-mix(in srgb, var(--tp-danger) 60%, var(--tp-surface))',
  yellow: 'color-mix(in srgb, var(--tp-warning) 90%, var(--tp-surface))',
  purple: 'color-mix(in srgb, var(--tp-primary) 55%, var(--tp-danger))',
  maple: 'color-mix(in srgb, var(--tp-danger) 80%, var(--tp-warning))',
  mapleAlt: 'var(--tp-warning)',
  frost: 'color-mix(in srgb, var(--tp-primary) 30%, var(--tp-surface))',
  heat: 'color-mix(in srgb, var(--tp-warning) 60%, var(--tp-fg-muted))',
  ink: 'var(--tp-fg)',
  water: 'color-mix(in srgb, var(--tp-primary) 55%, var(--tp-mint))',
};
const RAINBOW = [
  'var(--tp-danger)',
  'color-mix(in srgb, var(--tp-danger) 50%, var(--tp-warning))',
  'var(--tp-warning)',
  'var(--tp-success)',
  'var(--tp-primary)',
  'color-mix(in srgb, var(--tp-primary) 55%, var(--tp-danger))',
];

/** 가을 잎은 주황·빨강 */
const AUTUMN: Partial<Record<keyof WeatherColors, string>> = {
  leaf: 'var(--tp-warning)',
  leafAlt: 'color-mix(in srgb, var(--tp-danger) 80%, var(--tp-warning))',
};

function resolveColors(el: HTMLElement, autumn: boolean): [WeatherColors, SkyColors] {
  const probe = document.createElement('span');
  el.append(probe);
  const read = (css: string) => {
    probe.style.color = css;
    return getComputedStyle(probe).color;
  };
  const out = {} as WeatherColors;
  for (const key of Object.keys(TOKENS) as (keyof WeatherColors)[])
    out[key] = read((autumn && AUTUMN[key]) || TOKENS[key]);
  const sky: SkyColors = {
    ...(Object.fromEntries(Object.entries(SKY).map(([k, v]) => [k, read(v)])) as typeof SKY),
    rainbow: RAINBOW.map(read),
  };
  probe.remove();
  return [out, sky];
}

/** 장면이 바뀌었는지 (달은 모양 단계만 — 분마다 새로 그리지 않게) */
function layerKey(scene: WeatherScene): string {
  const l = scene.layer;
  if (!l) return '';
  const moon = l.moon ? `${l.moon.phase}${l.moon.waxing}${Math.round(l.moon.lit * 10)}` : '';
  return JSON.stringify({ ...l, moon });
}

/** 누른 곳이 배경이 비치는 빈 곳인가 — 버튼·링크·입력칸이 아니고, 바탕색 있는 카드·시트 위도 아님 */
function onBackdrop(target: EventTarget | null): boolean {
  if (!(target instanceof Element)) return false;
  if (target.closest('a,button,input,textarea,select,label,summary,[role=button],[role=dialog]'))
    return false;
  for (let el: Element | null = target; el && el !== document.body; el = el.parentElement) {
    const bg = getComputedStyle(el).backgroundColor;
    if (bg && bg !== 'transparent' && !/rgba\(.*,\s*0\)$/.test(bg)) return false;
  }
  return true;
}

/**
 * 날씨 그림판 (맨 뒤, 바닥은 하단 탭 위) — 해·구름·안개·눈·비·번개·바람·미세먼지.
 * 그림판은 누를 수 없게(pointer-events-none) 두고, 문서에서 빈 곳을 누른 것만 받아 반응한다 (눈사람 부수기 등)
 */
export function WeatherCanvas({ scene }: { scene: WeatherScene }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const floor = useRef<HTMLDivElement>(null);
  const key = `${scene.sky}|${scene.wind}|${scene.season}|${scene.uv}|${scene.dust}|${scene.rain}|${layerKey(scene)}`;
  useEffect(() => {
    const el = canvas.current;
    if (!el) return;
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
    const [colors, skyColors] = resolveColors(
      el.parentElement ?? document.body,
      scene.season === 'autumn',
    );
    const handle = startWeather(
      el,
      scene,
      colors,
      skyColors,
      () => floor.current?.getBoundingClientRect().top ?? window.innerHeight,
      reduced,
    );
    const onDown = (e: PointerEvent) => {
      if (onBackdrop(e.target)) handle.tap(e.clientX, e.clientY);
    };
    document.addEventListener('pointerdown', onDown, { passive: true });
    return () => {
      document.removeEventListener('pointerdown', onDown);
      handle.stop();
    };
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <>
      <canvas ref={canvas} className="absolute inset-0 size-full" />
      {/* 바닥 = 하단 탭(--tp-bottom-inset)과 홈 버튼 자리 위 */}
      <div
        ref={floor}
        className="absolute inset-x-0 bottom-0 h-[calc(var(--tp-bottom-inset,0px)+env(safe-area-inset-bottom))]"
      />
    </>
  );
}
