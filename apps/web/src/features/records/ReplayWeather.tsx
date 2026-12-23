import { CloudRain, Snowflake } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { useTranslation } from '../../i18n';

/**
 * 경로 다시 보기 "그때 날씨" (2026-12-23): 그 장소에 있던 시각에 비·눈이 왔으면 지도 위에 내린다.
 * 움직임 줄이기 설정이면 내리지 않고 작은 표시만
 */
export function ReplayWeather({ sky }: { sky: 'rain' | 'snow' | null }) {
  const { t } = useTranslation();
  const ref = useRef<HTMLCanvasElement>(null);
  const reduce =
    typeof window !== 'undefined' &&
    window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext('2d');
    if (!sky || reduce || !canvas || !ctx) return;
    const w = (canvas.width = canvas.clientWidth);
    const h = (canvas.height = canvas.clientHeight);
    const n = sky === 'rain' ? 90 : 60;
    const drops = Array.from({ length: n }, () => ({
      x: Math.random() * w,
      y: Math.random() * h,
      v: sky === 'rain' ? 6 + Math.random() * 4 : 0.6 + Math.random() * 0.8,
      r: sky === 'rain' ? 10 + Math.random() * 8 : 1.5 + Math.random() * 2,
      p: Math.random() * Math.PI * 2,
    }));
    let raf = 0;
    const frame = () => {
      ctx.clearRect(0, 0, w, h);
      if (sky === 'rain') {
        ctx.strokeStyle = 'rgba(60, 110, 190, 0.45)';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        for (const d of drops) {
          ctx.moveTo(d.x, d.y);
          ctx.lineTo(d.x - 2, d.y + d.r);
          d.y += d.v;
          d.x -= 0.4;
          if (d.y > h) {
            d.y = -d.r;
            d.x = Math.random() * w;
          }
        }
        ctx.stroke();
      } else {
        ctx.fillStyle = 'rgba(255, 255, 255, 0.95)';
        ctx.strokeStyle = 'rgba(120, 140, 170, 0.35)';
        for (const d of drops) {
          d.p += 0.02;
          d.y += d.v;
          d.x += Math.sin(d.p) * 0.5;
          if (d.y > h) {
            d.y = -4;
            d.x = Math.random() * w;
          }
          ctx.beginPath();
          ctx.arc(d.x, d.y, d.r, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        }
      }
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [sky, reduce]);

  if (!sky) return null;
  const Icon = sky === 'rain' ? CloudRain : Snowflake;
  return (
    <>
      <canvas
        ref={ref}
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 size-full"
      />
      <span className="absolute top-2 right-2 flex items-center gap-1 rounded-full bg-surface/85 px-2 py-0.5 text-micro font-semibold text-fg-sub">
        <Icon aria-hidden="true" className="size-3.5 text-primary" />
        {t(`routeReplay.${sky}`)}
      </span>
    </>
  );
}
