import { CalendarHeart } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useLab } from '../../data/labsStore';
import { bestMonthsOf, type MonthClimate } from '../../domain/bestMonths';
import { useTranslation } from '../../i18n';
import { cn } from '../../shared/lib/cn';

/**
 * 실험실 "가기 좋은 달" (bestMonths, 2026-12-22): 새 여행 만들기에서 고른 도시의 12달 낮 기온·비 온 날.
 * 도시를 고르면 바로 펼쳐 보인다 — 접기 없음 (2026-12-23 사용자 요청).
 * Open-Meteo 지난 3년, 기기에 90일 저장 (data/services/labExtras.ts)
 */
export function BestMonths({ coords }: { coords: { lat: number; lng: number } | undefined }) {
  const { t } = useTranslation();
  const on = useLab('bestMonths');
  const key = on && coords ? `${coords.lat.toFixed(2)},${coords.lng.toFixed(2)}` : '';
  const [got, setGot] = useState<{ key: string; months: MonthClimate[] } | null>(null);
  useEffect(() => {
    if (!key || !coords) return;
    let alive = true;
    void import('../../data/services/labExtras')
      .then((s) => s.getMonthClimate(coords.lat, coords.lng))
      .then((m) => {
        if (alive) setGot({ key, months: m ?? [] });
      });
    return () => {
      alive = false;
    };
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps -- 좌표는 key로 본다
  if (!key) return null;
  const months = got?.key === key ? got.months : null;
  return (
    <section
      aria-label={t('bestMonths.title')}
      className="flex flex-col rounded-btn bg-bg-subtle px-3 py-1 text-caption text-fg-sub"
    >
      <h3 className="flex min-h-9 items-center gap-1.5 font-medium">
        <CalendarHeart aria-hidden="true" className="size-4 text-primary" />
        {t('bestMonths.title')}
      </h3>
      {months === null ? (
        <p className="pb-2 text-fg-muted">{t('bestMonths.loading')}</p>
      ) : months.length < 12 ? (
        <p className="pb-2 text-fg-muted">{t('bestMonths.none')}</p>
      ) : (
        <MonthBars months={months} />
      )}
    </section>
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
