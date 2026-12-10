import type { ItineraryItem, Trip } from '@trippocket/shared';
import { History } from 'lucide-react';
import { useLiveQuery } from 'dexie-react-hooks';
import { useTrips } from '../../data/hooks';
import { itemRepo } from '../../data/repositories/itemRepo';
import { recentPlaces } from '../../domain/labIdeas';
import { useTranslation } from '../../i18n';
import { Chip } from '../../shared/ui';

/**
 * 실험실 "최근 장소에서 고르기" (2026-12-11): 새 일정 추가에서 같은 나라 다른 여행에 넣었던 장소를 칩으로.
 * 누르면 이름·종류·주소·좌표를 채운다 (그 일정은 그대로)
 */
export function RecentPlacePick({
  trip,
  onPick,
}: {
  trip: Trip;
  onPick: (item: ItineraryItem) => void;
}) {
  const { t } = useTranslation();
  const trips = useTrips();
  const countries = new Set(
    trip.destinations.flatMap((d) => (d.countryCode ? [d.countryCode] : [])),
  );
  const sameCountry = (trips ?? []).filter(
    (x) =>
      x.id !== trip.id && x.destinations.some((d) => d.countryCode && countries.has(d.countryCode)),
  );
  const ids = sameCountry.map((x) => x.id);
  const list = useLiveQuery(
    async () => (ids.length ? itemRepo.listByTrips([...ids, trip.id]) : []),
    [ids.join(','), trip.id],
  );
  const picks = list ? recentPlaces(list, trip.id, new Set(ids)) : [];
  if (picks.length === 0) return null;
  return (
    <section aria-label={t('idea.recentTitle')} className="flex flex-col gap-1.5">
      <span className="flex items-center gap-1 text-caption text-fg-muted">
        <History aria-hidden="true" className="size-3.5" />
        {t('idea.recentTitle')}
      </span>
      <div className="flex flex-wrap gap-1.5">
        {picks.map((p) => (
          <Chip key={p.id} onClick={() => onPick(p)}>
            {p.title}
          </Chip>
        ))}
      </div>
    </section>
  );
}
