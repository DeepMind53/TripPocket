import type { Trip } from '@trippocket/shared';
import { ChevronRight } from 'lucide-react';
import { Link } from 'react-router';
import { useVisitedItems } from '../../data/hooks';
import { useTranslation } from '../../i18n';

/** 다녀온 여행 카드 안 방문 기록 한 줄 (2026-12-23): 방문·미방문 곳 수, 누르면 그 여행을 펼친 방문 기록 */
export function TripVisitLine({ trip }: { trip: Trip }) {
  const { t } = useTranslation();
  const items = useVisitedItems()?.filter((i) => i.tripId === trip.id);
  if (!items || items.length === 0) return null;
  const visited = items.filter((i) => i.visit === 'visited').length;
  return (
    <Link
      to={`/records/visits?trip=${trip.id}`}
      className="flex min-h-11 items-center gap-2 rounded-btn bg-bg-subtle px-3"
    >
      <span className="text-body-2 font-semibold">{t('visit.logTitle')}</span>
      <span className="tabular min-w-0 flex-1 truncate text-caption text-fg-sub">
        {t('visit.logCounts', { visited, skipped: items.length - visited })}
      </span>
      <ChevronRight aria-hidden="true" className="size-4 shrink-0 text-fg-muted" />
    </Link>
  );
}
