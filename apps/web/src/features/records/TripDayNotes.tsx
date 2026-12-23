import type { Trip } from '@trippocket/shared';
import { useTripDayNotes } from '../../data/hooks';
import { useTranslation } from '../../i18n';

/**
 * 다녀온 여행 카드 안 "하루 한 줄" (실험실 dayNote 2026-11-10 → 2026-12-23 여행 카드 안으로): 날짜 순.
 * 내 기록만 (계정마다 따로, 2026-11-25). 없으면 그리지 않는다
 */
export function TripDayNotes({ trip }: { trip: Trip }) {
  const { t } = useTranslation();
  const notes = useTripDayNotes(trip.id);
  if (!notes || notes.length === 0) return null;
  return (
    <section aria-label={t('dayNote.logTitle')} className="flex flex-col gap-1.5">
      <h3 className="text-body-2 font-semibold">{t('dayNote.logTitle')}</h3>
      <ul className="flex flex-col gap-1">
        {notes.map((n) => (
          <li key={n.date} className="flex gap-3 text-body-2">
            <span className="tabular shrink-0 font-mono text-caption leading-6 text-fg-muted">
              {n.date.slice(5).replace('-', '.')}
            </span>
            <span className="min-w-0 text-fg-sub">{n.text}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
