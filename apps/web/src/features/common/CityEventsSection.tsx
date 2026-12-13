import { todayIn, type Destination } from '@trippocket/shared';
import { PartyPopper } from 'lucide-react';
import { Link } from 'react-router';
import { useCityEvents } from '../../data/cityEvents';
import { useLab } from '../../data/labsStore';
import { citiesOfTrip, eventsBetween } from '../../domain/cityEvents';
import { useTranslation } from '../../i18n';
import { InlineIcon } from '../../shared/ui/InlineIcon';
import { CityEventList } from './CityEventList';

/**
 * 실험실 "해외 도시 축제·행사" (2026-12-13 사용자 요청): 여행 도시·날짜와 겹치는 행사만.
 * 현지 정보(빠른 메뉴)와 새 여행 만들기 마지막 단계에 쓴다. 맞는 행사가 없으면 아무것도 안 그린다
 */
export function CityEventsSection({
  destinations,
  from,
  to,
  showMore = false,
}: {
  destinations: readonly Destination[];
  from: string;
  to: string;
  /** 도시 목록 화면으로 가는 링크 */
  showMore?: boolean;
}) {
  const { t } = useTranslation();
  const data = useCityEvents(useLab('cityEvents'));
  if (!data) return null;
  const cities = citiesOfTrip(destinations, data.EVENT_CITIES);
  const ids = cities.map((c) => c.id);
  const events = eventsBetween(data.CITY_EVENTS, ids, from, to, todayIn());
  if (events.length === 0) return null;
  const name = (e: { cities: readonly string[] }) =>
    cities.length > 1 ? cities.find((c) => e.cities.includes(c.id))?.name : undefined;
  return (
    <section aria-label={t('cityEvents.title')} className="flex flex-col gap-2">
      <h2 className="text-body-2 font-semibold">
        <InlineIcon icon={PartyPopper} />
        {t('cityEvents.title')}
      </h2>
      <CityEventList events={events} cityName={name} />
      {showMore && (
        <Link
          to="/city-events"
          className="inline-flex min-h-11 items-center self-start text-caption font-medium text-primary"
        >
          {t('cityEvents.more')}
        </Link>
      )}
    </section>
  );
}
