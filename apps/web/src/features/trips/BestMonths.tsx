import { CalendarHeart, ChevronDown } from 'lucide-react';
import { useState } from 'react';
import { useLab } from '../../data/labsStore';
import { bestMonthsOf, type MonthClimate } from '../../domain/bestMonths';
import { useTranslation } from '../../i18n';
import { cn } from '../../shared/lib/cn';

/**
 * 실험실 "가기 좋은 달" (bestMonths, 2026-12-22): 새 여행 만들기에서 고른 도시의 12달 낮 기온·비 온 날.
 * 펼칠 때만 받는다 (Open-Meteo 지난 3년, 기기에 90일 저장 — data/services/labExtras.ts)
 */
export function BestMonths({ coords }: { coords: { lat: number; lng: number } | undefined }) {
  const { t } = useTranslation();
  const on = useLab('bestMonths');
  const [open, setOpen] = useState(false);
  const [months, setMonths] = useState<MonthClimate[] | null | 'loading'>(null);
  if (!on || !coords) return null;
  const toggle = () => {
    setOpen((v) => !v);
    if (months !== null) return;
    setMonths('loading');
    void import('../../data/services/labExtras')
      .then((s) => s.getMonthClimate(coords.lat, coords.lng))
      .then((m) => setMonths(m ?? []));
  };
  return (
    <div className="flex flex-col rounded-btn bg-bg-subtle px-3 py-1 text-caption text-fg-sub">
      <button
        type="button"
        aria-expanded={open}
        onClick={toggle}
        className="flex min-h-9 items-center gap-1.5 text-left font-medium"
      >
        <CalendarHeart aria-hidden="true" className="size-4 text-primary" />
        <span className="flex-1">{t('bestMonths.title')}</span>
        <ChevronDown
          aria-hidden="true"
          className={cn('size-4 transition-transform', open && 'rotate-180')}
        />
      </button>
      {open &&
        (months === 'loading' || months === null ? (
          <p className="pb-2 text-fg-muted">{t('bestMonths.loading')}</p>
        ) : months.length < 12 ? (
          <p className="pb-2 text-fg-muted">{t('bestMonths.none')}</p>
        ) : (
          <MonthBars months={months} />
        ))}
    </div>
  );
}

export function MonthBars({ months }: { months: readonly MonthClimate[] }) {
  const { t } = useTranslation();
  const best = bestMonthsOf(months);
  const hi = Math.max(...months.map((m) => m.max), 1);
  const lo = Math.min(...months.map((m) => m.max), 0);
  return (
    <div className="flex flex-col gap-2 pb-2">
      <p className="font-medium text-fg">
        {t('bestMonths.best', { months: best.map((m) => t('bestMonths.m', { m })).join(' · ') })}
      </p>
      <ol aria-label={t('bestMonths.title')} className="grid grid-cols-12 items-end gap-0.5">
        {months.map((m) => {
          const h = 12 + ((m.max - lo) / Math.max(1, hi - lo)) * 40;
          const good = best.includes(m.month);
          return (
            <li
              key={m.month}
              aria-label={t('bestMonths.aria', { m: m.month, max: m.max, rain: m.rainPct })}
              className="flex flex-col items-center gap-0.5"
            >
              <span className="tabular text-micro text-fg-muted">{m.max}°</span>
              <span
                aria-hidden="true"
                className={cn('w-full rounded-sm', good ? 'bg-primary' : 'bg-line')}
                style={{ height: `${h}px` }}
              />
              <span
                aria-hidden="true"
                className="w-full rounded-sm bg-day-3"
                style={{ height: `${Math.max(2, m.rainPct / 4)}px`, opacity: 0.7 }}
              />
              <span className="tabular text-micro">{m.month}</span>
            </li>
          );
        })}
      </ol>
      <p className="text-micro text-fg-muted">{t('bestMonths.legend')}</p>
    </div>
  );
}
