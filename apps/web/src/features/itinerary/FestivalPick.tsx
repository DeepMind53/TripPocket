import { todayIn, type Coords, type LocalDate, type Trip } from '@trippocket/shared';
import { PartyPopper, Plus, Search } from 'lucide-react';
import { useState } from 'react';
import { useFestivals } from '../../data/api/festivals';
import { useCityEvents } from '../../data/cityEvents';
import { citiesOfTrip, eventsBetween } from '../../domain/cityEvents';
import { useTranslation } from '../../i18n';
import { formatMonthDay } from '../../shared/lib/dateFormat';
import { BottomSheet, Spinner } from '../../shared/ui';
import { festivalView, isDomestic, type EventView } from '../common/eventView';
import { eventSearchUrl } from '../../domain/eventSearch';

/** + 로 일정에 넣을 값 — 있는 것만 */
export interface PickedEvent {
  title: string;
  address?: string;
  coords?: Coords;
  memo: string;
  url?: string;
}

/**
 * 일정 추가의 [축제·행사] (2026-12-14 사용자 요청): 그날 여행지와 주변 축제·행사를 팝업으로.
 * 국내는 한국관광공사 자료(여행지 30km 안), 해외는 앱 안 도시 행사 자료.
 * 가고 싶은 곳(날짜 없음)은 여행 기간 전체의 축제·행사 (2026-12-17 사용자 요청).
 * + 를 누르면 이름·주소·좌표·기간·공식 안내를 일정 칸에 채우고, 장소 정보가 없으면 검색 창(국내 네이버·해외 구글)을 연다
 */
export function FestivalPick({
  trip,
  date,
  onPick,
}: {
  trip: Trip;
  /** 없으면 여행 기간 전체 (가고 싶은 곳) */
  date: LocalDate | null;
  onPick: (event: PickedEvent) => void;
}) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const domestic = isDomestic(trip.destinations);
  const near = trip.destinations.find((d) => d.coords)?.coords;
  const from = date ?? trip.startDate;
  const until = date ?? trip.endDate;
  const festivals = useFestivals(near, from, until, open && domestic);
  const data = useCityEvents(open && !domestic);
  const cities = data ? citiesOfTrip(trip.destinations, data.EVENT_CITIES) : [];
  const cityName = cities[0]?.name ?? trip.destinations[0]?.name ?? '';
  const domesticList = domestic ? festivals : null;
  const events: EventView[] | null = domestic
    ? (domesticList?.map(festivalView) ?? (near ? null : []))
    : data
      ? eventsBetween(
          data.CITY_EVENTS,
          cities.map((c) => c.id),
          from,
          until,
          todayIn(),
        )
      : null;
  const period = (e: EventView) =>
    e.from === e.until
      ? formatMonthDay(e.from)
      : t('cityEvents.period', { from: formatMonthDay(e.from), until: formatMonthDay(e.until) });
  const pick = (e: EventView) => {
    const kto = domestic ? domesticList?.find((f) => `kto-${f.id}` === e.id) : undefined;
    const address = kto?.address || undefined;
    const memo = [t('festivalPick.memoPeriod', { period: period(e) }), domestic ? '' : e.desc]
      .filter(Boolean)
      .join('\n');
    onPick({
      title: e.title,
      ...(address ? { address } : {}),
      ...(kto?.coords ? { coords: kto.coords } : {}),
      memo,
      ...(e.url ? { url: e.url } : {}),
    });
    setOpen(false);
    // 장소를 알 수 없으면 검색해서 보여 준다 (국내 네이버, 해외 구글)
    if (!kto?.coords || !address) {
      const q = domestic ? e.title : `${cityName} ${e.title}`.trim();
      window.open(eventSearchUrl(q, domestic), '_blank', 'noopener,noreferrer');
    }
  };
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="flex h-10 items-center gap-1.5 rounded-full border border-line px-3 text-caption font-medium text-fg-sub"
      >
        <PartyPopper aria-hidden="true" className="size-4" />
        {t('festivalPick.button')}
      </button>
      <BottomSheet
        open={open}
        onOpenChange={setOpen}
        title={
          date
            ? t('festivalPick.title', { date: formatMonthDay(date) })
            : t('festivalPick.titleTrip')
        }
      >
        <div className="flex flex-col gap-3 pb-2">
          {events === null ? (
            <Spinner />
          ) : events.length === 0 ? (
            <div className="flex flex-col gap-2 rounded-card bg-bg-subtle p-4">
              <p className="text-body-2 whitespace-pre-line text-fg-sub">
                {t(date ? 'festivalPick.none' : 'festivalPick.noneTrip')}
              </p>
              <a
                href={eventSearchUrl(t('festivalPick.searchQuery', { city: cityName }), domestic)}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-11 items-center gap-1 self-start text-caption font-medium text-primary"
              >
                <Search aria-hidden="true" className="size-4" />
                {t(domestic ? 'festivalPick.searchNaver' : 'festivalPick.searchGoogle')}
              </a>
            </div>
          ) : (
            <ul className="flex flex-col gap-2">
              {events.map((e) => (
                <li
                  key={e.id}
                  className="flex items-start gap-2 rounded-card bg-bg-subtle py-2.5 pr-1.5 pl-3"
                >
                  <span className="flex min-w-0 flex-1 flex-col gap-1">
                    <span className="text-body-2 font-semibold">{e.title}</span>
                    <span className="tabular text-micro text-fg-muted">{period(e)}</span>
                    {e.desc && (
                      <span className="text-caption whitespace-pre-line text-fg-sub">{e.desc}</span>
                    )}
                  </span>
                  <button
                    type="button"
                    aria-label={t('festivalPick.add', { name: e.title })}
                    onClick={() => pick(e)}
                    className="grid size-11 shrink-0 place-items-center rounded-full bg-primary text-white"
                  >
                    <Plus aria-hidden="true" className="size-5" />
                  </button>
                </li>
              ))}
            </ul>
          )}
          {domestic && events && events.length > 0 && (
            <span className="text-micro text-fg-muted">{t('festivals.source')}</span>
          )}
        </div>
      </BottomSheet>
    </>
  );
}
