import { todayIn, type Trip } from '@trippocket/shared';
import { PartyPopper } from 'lucide-react';
import { useCityEvents } from '../../data/cityEvents';
import { useLab } from '../../data/labsStore';
import { citiesOfTrip, eventsBetween } from '../../domain/cityEvents';
import { useTranslation } from '../../i18n';
import { cn } from '../../shared/lib/cn';

/**
 * 여행 카드 안 한 줄 (실험실 "해외 도시 축제·행사", 2026-12-13 사용자 요청 "여행 카드 안에서 도시·일정이 맞는 이벤트만"):
 * 겹치는 행사 이름을 이어서. 자세한 내용은 빠른 메뉴 "현지 정보"
 */
export function TripCardEvents({ trip, className }: { trip: Trip; className: string }) {
  const { t } = useTranslation();
  const data = useCityEvents(useLab('cityEvents') && !trip.undated);
  if (!data) return null;
  const ids = citiesOfTrip(trip.destinations, data.EVENT_CITIES).map((c) => c.id);
  const events = eventsBetween(
    data.CITY_EVENTS,
    ids,
    trip.startDate,
    trip.endDate,
    todayIn(trip.timezone),
  );
  if (events.length === 0) return null;
  const names = events.map((e) => e.title).join(' · ');
  return (
    <span className={cn('flex min-w-0 items-center gap-1 text-micro', className)}>
      <PartyPopper aria-hidden="true" className="size-3.5 shrink-0" />
      <span className="sr-only">{t('cityEvents.title')}</span>
      <span className="truncate">{names}</span>
    </span>
  );
}
