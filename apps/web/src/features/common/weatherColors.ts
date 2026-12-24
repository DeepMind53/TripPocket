import type { SkyColors } from './skyExtras';
import type { WeatherColors } from './weatherEngine';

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
  // 잘 보이게 진하게 (2026-12-17 사용자 요청, 30% → 60%)
  moon: 'color-mix(in srgb, var(--tp-warning) 60%, var(--tp-surface))',
  moonShade: 'color-mix(in srgb, var(--tp-fg-muted) 70%, var(--tp-surface))',
  // 밝은 화면에서도 보이게 (2026-12-16): 노랑 + 흐린 글자색
  // 빛나는 기믹은 밝게 (2026-12-17 사용자 요청, 노랑 60 → 85%)
  // 미세먼지(호박색+회색)와 헷갈려서 맑은 노랑으로 (2026-12-24 사용자 요청)
  star: 'var(--tp-star)',
  starEdge: 'color-mix(in srgb, var(--tp-star) 45%, var(--tp-fg-muted))',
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

export function resolveColors(el: HTMLElement, autumn: boolean): [WeatherColors, SkyColors] {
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
