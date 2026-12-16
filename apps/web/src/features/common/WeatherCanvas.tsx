import { useEffect, useRef } from 'react';
import { useThemeKey } from '../../shared/hooks/useThemeKey';
import { resolveColors } from './weatherColors';
import { startWeather, type WeatherScene } from './weatherEngine';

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
  // 테마가 바뀌면 색을 다시 풀어 새로 그린다 (F12)
  const theme = useThemeKey();
  const key = `${theme}|${scene.sky}|${scene.wind}|${scene.season}|${scene.uv}|${scene.dust}|${scene.rain}|${layerKey(scene)}`;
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
      // 제목 줄(맨 위에 붙은 header) 아래 끝
      () => {
        const bar = document.querySelector('header');
        const r = bar?.getBoundingClientRect();
        return r && r.top <= 1 ? r.bottom : 0;
      },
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
