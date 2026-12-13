import { todayIn, type Destination } from '@trippocket/shared';
import { PartyPopper } from 'lucide-react';
import { Link } from 'react-router';
import { useFestivals } from '../../data/api/festivals';
import { useCityEvents } from '../../data/cityEvents';
import { useSettings } from '../../data/settingsStore';
import { citiesOfTrip, eventsBetween } from '../../domain/cityEvents';
import { useTranslation } from '../../i18n';
import { InlineIcon } from '../../shared/ui/InlineIcon';
import { CityEventList } from './CityEventList';
import { festivalView, isDomestic, type EventView } from './eventView';

/**
 * 실험실 "도시 축제·행사" (2026-12-13 사용자 요청): 여행 도시·날짜와 겹치는 행사만.
 * 해외는 앱 안 자료(도시 축제·연휴), 국내는 한국관광공사 축제 자료(서버, 여행지 30km 안).
 * 현지 정보(빠른 메뉴)와 새 여행 만들기 마지막 단계에 쓴다. 맞는 행사가 없으면 아무것도 안 그린다
 */
export function CityEventsSection({
  destinations,
  from,
  to,
  showMore = false,
  skipDomestic = false,
}: {
  destinations: readonly Destination[];
  from: string;
  to: string;
  /** 도시 목록 화면으로 가는 링크 */
  showMore?: boolean;
  /** 국내 축제를 다른 칸(설정 "여행 기간 축제·행사")이 이미 보여 줄 때 */
  skipDomestic?: boolean;
}) {
  const { t } = useTranslation();
  const on = useSettings((s) => s.cityEvents);
  const domestic = isDomestic(destinations);
  const data = useCityEvents(on && !domestic);
  const near = destinations.find((d) => d.coords)?.coords;
  const festivals = useFestivals(near, from, to, on && domestic && !skipDomestic);
  let events: EventView[] = [];
  let name: ((e: EventView) => string | undefined) | undefined;
  if (domestic) {
    events = (festivals ?? []).map(festivalView);
  } else if (data) {
    const cities = citiesOfTrip(destinations, data.EVENT_CITIES);
    events = eventsBetween(
      data.CITY_EVENTS,
      cities.map((c) => c.id),
      from,
      to,
      todayIn(),
    );
    if (cities.length > 1) name = (e) => cities.find((c) => e.cities?.includes(c.id))?.name;
  }
  if (events.length === 0) return null;
  return (
    <section aria-label={t('cityEvents.title')} className="flex flex-col gap-2">
      <h2 className="text-body-2 font-semibold">
        <InlineIcon icon={PartyPopper} />
        {t('cityEvents.title')}
      </h2>
      <CityEventList events={events} cityName={name} />
      {domestic && <span className="text-micro text-fg-muted">{t('festivals.source')}</span>}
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
