import { addDays, flagEmoji, todayIn } from '@trippocket/shared';
import { useState } from 'react';
import { useSearchParams } from 'react-router';
import { useFestivals } from '../../data/api/festivals';
import type { City } from '../../data/cities';
import { CITY_EVENTS_CHECKED_AT, useCityEvents } from '../../data/cityEvents';
import { eventsByMonth } from '../../domain/cityEvents';
import { useTranslation } from '../../i18n';
import { cn } from '../../shared/lib/cn';
import { Spinner, TopBar } from '../../shared/ui';
import { CityEventList } from '../common/CityEventList';
import { festivalView, type EventView } from '../common/eventView';

/** 국내 도시는 관광공사 자료로 앞으로 이만큼 (서버가 한 번에 500건까지 받는다) */
const DOMESTIC_DAYS = 90;

/**
 * 도시별 축제·행사 (실험실 "도시 축제·행사", 2026-12-13 사용자 요청):
 * 도시를 골라 남은 행사를 달마다. 해외는 앱 안 자료, 국내 50곳은 관광공사 자료(앞으로 3개월).
 * 고른 도시는 주소(?city=)에 — 뒤로 가기로 돌아와도 그대로
 */
export function CityEventsPage() {
  const { t } = useTranslation();
  const data = useCityEvents(true);
  const [params, setParams] = useSearchParams();
  const [q, setQ] = useState('');
  const picked = params.get('city');
  const today = todayIn();
  const city = data?.EVENT_CITIES.find((c) => c.id === picked);
  const domestic = city?.cc === 'KR';
  const festivals = useFestivals(
    domestic ? city : undefined,
    today,
    addDays(today, DOMESTIC_DAYS),
    domestic,
  );
  if (!data) {
    return (
      <>
        <TopBar title={t('cityEvents.pageTitle')} backTo="/me" />
        <Spinner />
      </>
    );
  }
  const query = q.replace(/\s+/g, '');
  const cities = data.EVENT_CITIES.filter(
    (c) =>
      !query || [c.name, ...(c.aliases ?? [])].some((n) => n.replace(/\s+/g, '').includes(query)),
  );
  const months: { month: string; events: EventView[] }[] = !city
    ? []
    : domestic
      ? byMonth((festivals ?? []).map(festivalView), today)
      : eventsByMonth(data.CITY_EVENTS, city.id, today);
  return (
    <div className="mx-auto min-h-dvh max-w-[560px] pb-10">
      <TopBar title={t('cityEvents.pageTitle')} backTo="/me" />
      <div className="flex flex-col gap-4 px-5 pt-2">
        <p className="text-caption whitespace-pre-line text-fg-muted">
          {t('cityEvents.pageDesc', { date: CITY_EVENTS_CHECKED_AT })}
        </p>
        <input
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder={t('cityEvents.search')}
          aria-label={t('cityEvents.search')}
          className="h-12 rounded-btn border border-line bg-bg-subtle px-3 text-body-1 outline-none focus:border-primary"
        />
        <ul className="flex flex-wrap gap-2" aria-label={t('cityEvents.cities')}>
          {cities.map((c) => (
            <CityChip
              key={c.id}
              city={c}
              on={c.id === picked}
              onClick={() => setParams(c.id === picked ? {} : { city: c.id }, { replace: true })}
            />
          ))}
        </ul>
        {city && domestic && festivals === null ? (
          <Spinner />
        ) : city && months.length === 0 ? (
          <p className="rounded-card bg-bg-subtle p-4 text-body-2 whitespace-pre-line text-fg-sub">
            {t(domestic ? 'cityEvents.noneKr' : 'cityEvents.none')}
          </p>
        ) : (
          months.map((m) => (
            <section key={m.month} className="flex flex-col gap-2">
              <h2 className="tabular text-body-1 font-semibold">
                {t('cityEvents.month', {
                  y: m.month.slice(0, 4),
                  m: Number(m.month.slice(5, 7)),
                })}
              </h2>
              <CityEventList events={m.events} />
            </section>
          ))
        )}
        {domestic && months.length > 0 && (
          <span className="text-micro text-fg-muted">{t('festivals.source')}</span>
        )}
      </div>
    </div>
  );
}

function CityChip({ city, on, onClick }: { city: City; on: boolean; onClick: () => void }) {
  return (
    <li>
      <button
        type="button"
        aria-pressed={on}
        onClick={onClick}
        className={cn(
          'min-h-11 rounded-full border px-3 text-body-2',
          on ? 'border-primary bg-primary-weak text-primary' : 'border-line bg-surface text-fg-sub',
        )}
      >
        <span aria-hidden="true" className="mr-1">
          {flagEmoji(city.cc)}
        </span>
        {city.name}
      </button>
    </li>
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
