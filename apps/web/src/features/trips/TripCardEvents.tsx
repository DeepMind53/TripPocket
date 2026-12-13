import { todayIn, type Trip } from '@trippocket/shared';
import { PartyPopper } from 'lucide-react';
import { useFestivals } from '../../data/api/festivals';
import { useCityEvents } from '../../data/cityEvents';
import { useLab } from '../../data/labsStore';
import { citiesOfTrip, eventsBetween } from '../../domain/cityEvents';
import { useTranslation } from '../../i18n';
import { cn } from '../../shared/lib/cn';
import { isDomestic } from '../common/eventView';

/**
 * 여행 카드 안 한 줄 (실험실 "도시 축제·행사", 2026-12-13 사용자 요청 "여행 카드 안에서 도시·일정이 맞는 이벤트만"):
 * 겹치는 행사 이름을 이어서. 해외는 앱 안 자료, 국내는 관광공사 자료. 지난 여행은 묻지 않는다.
 * 자세한 내용은 빠른 메뉴 "현지 정보"
 */
export function TripCardEvents({ trip, className }: { trip: Trip; className: string }) {
  const { t } = useTranslation();
  const today = todayIn(trip.timezone);
  const on = useLab('cityEvents') && !trip.undated && trip.endDate >= today;
  const domestic = isDomestic(trip.destinations);
  const data = useCityEvents(on && !domestic);
  const near = trip.destinations.find((d) => d.coords)?.coords;
  const festivals = useFestivals(near, trip.startDate, trip.endDate, on && domestic);
  const titles = domestic
    ? (festivals ?? []).map((f) => f.title)
    : data
      ? eventsBetween(
          data.CITY_EVENTS,
          citiesOfTrip(trip.destinations, data.EVENT_CITIES).map((c) => c.id),
          trip.startDate,
          trip.endDate,
          today,
        ).map((e) => e.title)
      : [];
  if (titles.length === 0) return null;
  return (
    <span className={cn('flex min-w-0 items-center gap-1 text-micro', className)}>
      <PartyPopper aria-hidden="true" className="size-3.5 shrink-0" />
      <span className="sr-only">{t('cityEvents.title')}</span>
      <span className="truncate">{titles.join(' · ')}</span>
    </span>
  );
}
