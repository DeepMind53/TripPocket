import { flagEmoji, todayIn } from '@trippocket/shared';
import { useState } from 'react';
import { useSearchParams } from 'react-router';
import { CITY_EVENTS_CHECKED_AT, useCityEvents } from '../../data/cityEvents';
import { eventsByMonth } from '../../domain/cityEvents';
import { useTranslation } from '../../i18n';
import { cn } from '../../shared/lib/cn';
import { Spinner, TopBar } from '../../shared/ui';
import { CityEventList } from '../common/CityEventList';

/**
 * 도시별 축제·행사 (실험실 "해외 도시 축제·행사", 2026-12-13 사용자 요청):
 * 도시 100곳 중 하나를 골라 남은 행사를 달마다. 고른 도시는 주소(?city=)에 — 뒤로 가기로 돌아와도 그대로
 */
export function CityEventsPage() {
  const { t } = useTranslation();
  const data = useCityEvents(true);
  const [params, setParams] = useSearchParams();
  const [q, setQ] = useState('');
  const picked = params.get('city');
  const today = todayIn();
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
  const city = data.EVENT_CITIES.find((c) => c.id === picked);
  const months = city ? eventsByMonth(data.CITY_EVENTS, city.id, today) : [];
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
            <li key={c.id}>
              <button
                type="button"
                aria-pressed={c.id === picked}
                onClick={() => setParams(c.id === picked ? {} : { city: c.id }, { replace: true })}
                className={cn(
                  'min-h-11 rounded-full border px-3 text-body-2',
                  c.id === picked
                    ? 'border-primary bg-primary-weak text-primary'
                    : 'border-line bg-surface text-fg-sub',
                )}
              >
                <span aria-hidden="true" className="mr-1">
                  {flagEmoji(c.cc)}
                </span>
                {c.name}
              </button>
            </li>
          ))}
        </ul>
        {city &&
          (months.length === 0 ? (
            <p className="rounded-card bg-bg-subtle p-4 text-body-2 whitespace-pre-line text-fg-sub">
              {t('cityEvents.none')}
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
          ))}
      </div>
    </div>
  );
}
