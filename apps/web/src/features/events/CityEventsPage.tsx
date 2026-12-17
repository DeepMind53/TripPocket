import { addDays, flagEmoji, SAVED_PLACES_MAX, todayIn } from '@trippocket/shared';
import { Heart, MapPin, Plus } from 'lucide-react';
import { useState } from 'react';
import { useSearchParams } from 'react-router';
import { useFestivals } from '../../data/api/festivals';
import type { City } from '../../data/cities';
import { CITY_EVENTS_CHECKED_AT, useCityEvents, type CityEventsData } from '../../data/cityEvents';
import { eventsByMonth } from '../../domain/cityEvents';
import { useTranslation } from '../../i18n';
import { formatMonthDay } from '../../shared/lib/dateFormat';
import { cn } from '../../shared/lib/cn';
import { openMapLink, placeLink } from '../../shared/lib/directions';
import { runWithToast } from '../../shared/lib/runWithToast';
import { useSavedPlaces } from '../../data/hooks';
import { SavedLimitError, savedPlaceRepo } from '../../data/repositories/savedPlaceRepo';
import { isChosungQuery, matchesChosung } from '../../domain/chosung';
import { IconButton, Spinner, TopBar, toast } from '../../shared/ui';
import { CityEventList } from '../common/CityEventList';
import { festivalView, type EventView } from '../common/eventView';
import { EventAddSheet, type EventToAdd } from './EventAddSheet';

/** 국내 도시는 관광공사 자료로 앞으로 이만큼 (서버가 한 번에 500건까지 받는다) */
const DOMESTIC_DAYS = 90;
/** 한 번에 보여 주는 도시 수 (국내 도시마다 서버를 부르므로 적게) */
const MAX_CITIES = 3;

/**
 * 도시별 축제·행사 (2026-12-13 사용자 요청, 마이 탭):
 * 도시 이름을 검색하면 맞는 도시의 남은 행사를 그 아래 달마다 (2026-12-14: 도시 알약 목록은 뺐다).
 * 해외는 앱 안 자료, 국내 50곳은 관광공사 자료(앞으로 3개월). 검색어는 주소(?q=)에 — 뒤로 가기로 돌아와도 그대로
 */
export function CityEventsPage() {
  const { t } = useTranslation();
  const data = useCityEvents(true);
  const [params, setParams] = useSearchParams();
  // 칸의 값은 화면 안에 — 주소를 거쳐 돌아오면 한글 조합이 끊겨 자모로 풀린다 (2026-12-16 사용자 제보). 주소는 뒤로 오기용으로만 적는다
  const [q, setQ] = useState(() => params.get('q') ?? '');
  if (!data) {
    return (
      <>
        <TopBar title={t('cityEvents.pageTitle')} backTo="/saved" />
        <Spinner />
      </>
    );
  }
  const query = q.replace(/\s+/g, '');
  const names = (c: City) => [c.name, ...(c.aliases ?? [])].map((n) => n.replace(/\s+/g, ''));
  // 이름이 똑같은 도시를 먼저, 그다음 이름에 들어간 도시
  // 실험실 "초성으로 찾기" (2026-12-14): ㄷㅋ → 도쿄
  const cho = isChosungQuery(query);
  const cities = !query
    ? []
    : cho
      ? data.EVENT_CITIES.filter((c) => names(c).some((n) => matchesChosung(query, n))).slice(
          0,
          MAX_CITIES,
        )
      : [
          ...data.EVENT_CITIES.filter((c) => names(c).includes(query)),
          ...data.EVENT_CITIES.filter(
            (c) => !names(c).includes(query) && names(c).some((n) => n.includes(query)),
          ),
        ].slice(0, MAX_CITIES);
  return (
    <div className="mx-auto min-h-dvh max-w-[560px] pb-10">
      {/* 설명 글은 빼고 업데이트 날짜만 제목 줄 오른쪽에 작게 (2026-12-17 사용자 요청) */}
      <TopBar
        title={t('cityEvents.pageTitle')}
        backTo="/saved"
        actions={
          <span className="tabular pr-4 text-micro text-fg-muted">
            {t('cityEvents.updated', {
              date: CITY_EVENTS_CHECKED_AT.slice(2).replace(/-/g, '.'),
            })}
          </span>
        }
      />
      <div className="flex flex-col gap-4 px-5 pt-2">
        <input
          type="search"
          value={q}
          onChange={(e) => {
            setQ(e.target.value);
            setParams(e.target.value ? { q: e.target.value } : {}, { replace: true });
          }}
          placeholder={t('cityEvents.search')}
          aria-label={t('cityEvents.search')}
          className="h-12 rounded-btn border border-line bg-bg-subtle px-3 text-body-1 outline-none focus:border-primary"
        />
        {query && cities.length === 0 && (
          <p className="rounded-card bg-bg-subtle p-4 text-body-2 text-fg-sub">
            {t('cityEvents.noCity')}
          </p>
        )}
        {cities.map((c) => (
          <CityResult key={c.id} city={c} data={data} />
        ))}
      </div>
    </div>
  );
}

/** 검색 결과 한 도시: 이름 + 달마다 남은 행사 */
function CityResult({ city, data }: { city: City; data: CityEventsData }) {
  const { t } = useTranslation();
  const today = todayIn();
  const domestic = city.cc === 'KR';
  const [adding, setAdding] = useState<EventToAdd | null>(null);
  const festivals = useFestivals(
    domestic ? city : undefined,
    today,
    addDays(today, DOMESTIC_DAYS),
    domestic,
  );
  const months: { month: string; events: EventView[] }[] = domestic
    ? byMonth((festivals ?? []).map(festivalView), today)
    : eventsByMonth(data.CITY_EVENTS, city.id, today);
  // 이름·주소·좌표·기간·설명·공식 안내를 모두 채운다 (2026-12-17 사용자 요청)
  const toAdd = (e: EventView): EventToAdd => {
    const kto = domestic ? festivals?.find((f) => `kto-${f.id}` === e.id) : undefined;
    const period =
      e.from === e.until
        ? formatMonthDay(e.from)
        : t('cityEvents.period', { from: formatMonthDay(e.from), until: formatMonthDay(e.until) });
    return {
      title: e.title,
      from: e.from,
      until: e.until,
      address: kto?.address || undefined,
      coords: kto?.coords,
      memo: [t('festivalPick.memoPeriod', { period }), domestic ? '' : e.desc]
        .filter(Boolean)
        .join('\n'),
      url: e.url,
      countryCode: city.cc,
      cityName: city.name,
    };
  };
  // 하트 = 저장 탭 (장소 검색 결과와 같게, 2026-12-17 사용자 요청)
  const saved = useSavedPlaces();
  const savedOf = (name: string) => saved?.find((p) => p.name === name);
  async function toggleSave(e: EventView) {
    const had = savedOf(e.title);
    if (had) {
      await runWithToast(async () => {
        await savedPlaceRepo.softDelete(had.id);
        toast(t('places.unsaved'));
      }, t('places.saveFailed'));
      return;
    }
    const a = toAdd(e);
    try {
      await savedPlaceRepo.create({
        name: a.title,
        kind: 'activity',
        ...(a.address ? { address: a.address } : {}),
        ...(a.coords ? { coords: a.coords, coordsSource: 'user' as const } : {}),
        cityTag: a.cityName.slice(0, 40),
        countryCode: a.countryCode,
        memo: [a.memo, a.url].filter(Boolean).join('\n').slice(0, 2000),
      });
      toast(t('places.saved'));
    } catch (err) {
      if (err instanceof SavedLimitError) toast(t('saved.limit', { max: SAVED_PLACES_MAX }));
      else toast(t('places.saveFailed'));
    }
  }
  return (
    <section aria-label={city.name} className="flex flex-col gap-3">
      {adding && <EventAddSheet event={adding} onClose={() => setAdding(null)} />}
      <h2 className="text-title-2 font-semibold">
        <span aria-hidden="true" className="mr-1">
          {flagEmoji(city.cc)}
        </span>
        {city.name}
      </h2>
      {domestic && festivals === null ? (
        <Spinner />
      ) : months.length === 0 ? (
        <p className="rounded-card bg-bg-subtle p-4 text-body-2 whitespace-pre-line text-fg-sub">
          {t(domestic ? 'cityEvents.noneKr' : 'cityEvents.none')}
        </p>
      ) : (
        months.map((m) => (
          <section key={m.month} className="flex flex-col gap-2">
            <h3 className="tabular text-body-1 font-semibold">
              {t('cityEvents.month', {
                y: m.month.slice(0, 4),
                m: Number(m.month.slice(5, 7)),
              })}
            </h3>
            <CityEventList
              events={m.events}
              actions={(e) => {
                const had = savedOf(e.title);
                return (
                  <>
                    <IconButton
                      label={t('placeSearch.openMap', { name: e.title })}
                      icon={<MapPin />}
                      onClick={() => {
                        const a = toAdd(e);
                        openMapLink(
                          placeLink(
                            domestic ? 'naver' : 'google',
                            {
                              name: domestic ? e.title : `${city.name} ${e.title}`,
                              ...(a.address ? { address: a.address } : {}),
                              ...(a.coords ? { coords: a.coords } : {}),
                            },
                            window.location.hostname,
                          ),
                        );
                      }}
                    />
                    <IconButton
                      label={t(had ? 'places.unsave' : 'places.save', { name: e.title })}
                      aria-pressed={!!had}
                      icon={<Heart className={cn(had && 'fill-danger text-danger')} />}
                      onClick={() => void toggleSave(e)}
                    />
                    <IconButton
                      label={t('festivalPick.add', { name: e.title })}
                      icon={<Plus />}
                      tone="tint"
                      onClick={() => setAdding(toAdd(e))}
                    />
                  </>
                );
              }}
            />
          </section>
        ))
      )}
      {domestic && months.length > 0 && (
        <span className="text-micro text-fg-muted">{t('festivals.source')}</span>
      )}
    </section>
  );
}

/** 국내 축제를 시작 달마다 (이미 시작한 것은 이번 달에) */
function byMonth(list: EventView[], today: string) {
  const months = new Map<string, EventView[]>();
  for (const e of [...list].sort((a, b) => a.from.localeCompare(b.from))) {
    const m = (e.from < today ? today : e.from).slice(0, 7);
    months.set(m, [...(months.get(m) ?? []), e]);
  }
  return [...months.entries()].map(([month, events]) => ({ month, events }));
}
