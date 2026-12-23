import { ChevronLeft, ChevronRight, Pause, Play } from 'lucide-react';
import type { Ref } from 'react';
import { useTranslation } from '../../i18n';
import { DAY_COLORS, DAY_LINE_HEX } from '../../shared/ui/routeColor';
import type { ReplaySpeed } from '../../domain/routeReplay';

/**
 * 경로 다시 보기 조작 (2026-12-23): 재생·일시정지, 0.5배·1배·2배, 이전 날·다음 날,
 * 일차 색으로 나눈 진행 막대 (일차 칸을 누르면 그날부터). 채움 폭은 재생 중 직접 바꾼다 (fillRef)
 */
export function ReplayControls({
  playing,
  speed,
  days,
  fillRef,
  onToggle,
  onSpeed,
  onDay,
  onStep,
}: {
  playing: boolean;
  speed: ReplaySpeed;
  /** 일차마다 막대에서 차지할 비율 (합 1) */
  days: readonly { day: number; share: number }[];
  fillRef: Ref<HTMLSpanElement>;
  onToggle: () => void;
  onSpeed: () => void;
  onDay: (day: number) => void;
  onStep: (dir: -1 | 1) => void;
}) {
  const { t } = useTranslation();
  const btn =
    'grid size-11 shrink-0 place-items-center rounded-full text-fg-sub active:bg-bg-subtle';
  return (
    <div className="flex flex-col gap-2">
      <div className="relative flex h-2 overflow-hidden rounded-full">
        {days.map((d) => (
          <button
            key={d.day}
            type="button"
            aria-label={t('routeReplay.jumpDay', { day: d.day + 1 })}
            onClick={() => onDay(d.day)}
            className="h-full"
            style={{
              width: `${d.share * 100}%`,
              background: DAY_LINE_HEX[d.day % DAY_COLORS],
              opacity: 0.3,
            }}
          />
        ))}
        <span
          ref={fillRef}
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 left-0 bg-fg/50"
          style={{ width: 0 }}
        />
      </div>
      <div className="flex items-center justify-center gap-2">
        <button
          type="button"
          aria-label={t('routeReplay.prevDay')}
          onClick={() => onStep(-1)}
          className={btn}
        >
          <ChevronLeft aria-hidden="true" className="size-5" />
        </button>
        <button
          type="button"
          aria-label={playing ? t('routeReplay.pause') : t('routeReplay.play')}
          onClick={onToggle}
          className="grid size-12 place-items-center rounded-full bg-primary text-on-primary"
        >
          {playing ? (
            <Pause aria-hidden="true" className="size-5" />
          ) : (
            <Play aria-hidden="true" className="size-5" />
          )}
        </button>
        <button
          type="button"
          aria-label={t('routeReplay.nextDay')}
          onClick={() => onStep(1)}
          className={btn}
        >
          <ChevronRight aria-hidden="true" className="size-5" />
        </button>
        <button
          type="button"
          aria-label={t('routeReplay.speedLabel')}
          onClick={onSpeed}
          className="tabular ml-2 h-9 min-w-12 rounded-full border border-line px-3 text-caption font-semibold text-fg-sub"
        >
          {t('routeReplay.speed', { n: speed })}
        </button>
      </div>
    </div>
  );
}
