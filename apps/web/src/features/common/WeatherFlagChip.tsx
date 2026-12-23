import type { WeatherFlag } from '../../domain/weatherFlags';
import { useTranslation } from '../../i18n';
import { cn } from '../../shared/lib/cn';

/** 날씨 특이사항 작은 표시 — 빨강은 위험(태풍·강풍·폭염), 주황은 조심(미세먼지·자외선) (2026-12-23) */
export function WeatherFlagChip({ flag }: { flag: WeatherFlag }) {
  const { t } = useTranslation();
  return (
    <span
      className={cn(
        'inline-flex h-5.5 shrink-0 items-center rounded-full px-2 text-micro font-semibold whitespace-nowrap',
        flag.tone === 'danger' ? 'bg-danger/10 text-danger' : 'bg-warning/10 text-warning',
      )}
    >
      {t(`weatherFlag.${flag.key}`, { v: flag.v ?? '' })}
    </span>
  );
}
