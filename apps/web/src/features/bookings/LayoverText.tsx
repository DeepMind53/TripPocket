import { Timer, TriangleAlert } from 'lucide-react';
import type { Layover } from '../../domain/layover';
import { useTranslation } from '../../i18n';
import { cn } from '../../shared/lib/cn';

/** 환승 사이 시간 한 줄 (실험실 "환승 시간 점검", 샘플도 같은 부품) */
export function LayoverText({ layover: l }: { layover: Layover }) {
  const { t } = useTranslation();
  const h = Math.floor(Math.abs(l.minutes) / 60);
  const m = Math.abs(l.minutes) % 60;
  const gap = h > 0 ? t('layover.hm', { h, m }) : t('layover.m', { m });
  const Icon = l.short ? TriangleAlert : Timer;
  return (
    <p
      className={cn(
        'flex items-start gap-2 border-t border-dashed border-line px-4 py-2 text-caption whitespace-pre-line',
        l.short ? 'text-danger' : 'text-fg-sub',
      )}
    >
      <Icon aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
      <span>
        {l.minutes < 0
          ? t('layover.overlap', { airport: l.airport })
          : t('layover.gap', { airport: l.airport, gap })}
        {l.otherAirport && `\n${t('layover.other', { to: l.otherAirport })}`}
        {l.short && l.minutes >= 0 && !l.otherAirport && `\n${t('layover.short', { min: l.min })}`}
      </span>
    </p>
  );
}
