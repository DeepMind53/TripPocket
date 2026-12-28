import type { ReplayStop } from '../../domain/routeReplay';
import { useTranslation } from '../../i18n';
import { DAY_COLORS, DAY_LINE_HEX } from '../../shared/ui/routeColor';

/** 동선 색이 며칠째인지 작은 범례 (2026-12-28 사용자 요청) */
export function ReplayDayLegend({ stops }: { stops: readonly ReplayStop[] }) {
  const { t } = useTranslation();
  const days = [...new Set(stops.map((s) => s.day))];
  return (
    <ul className="flex flex-wrap justify-center gap-x-3 gap-y-1">
      {days.map((day) => (
        <li key={day} className="tabular flex items-center gap-1 text-micro text-fg-sub">
          <span
            aria-hidden="true"
            className="size-2 rounded-full"
            style={{ background: DAY_LINE_HEX[day % DAY_COLORS] }}
          />
          {t('routeReplay.day', { day: day + 1 })}
        </li>
      ))}
    </ul>
  );
}
