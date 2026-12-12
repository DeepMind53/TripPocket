import { useEffect, useState } from 'react';
import { api } from '../../data/api/client';
import { fareText, filterBusRoutes, type BusRoute } from '../../domain/airportBus';
import { useTranslation } from '../../i18n';

/** 공항 버스 노선 목록 (실험실 "공항 버스" 시트 안) — 이 기기에 7일 두고, 없을 때만 서버에 공항 코드로 묻는다 */
const KEY = 'tp-airport-bus';
const WEEK = 7 * 86_400_000;

/** 이 기기에 둔 노선 (7일 안이면 그대로 씀) */
function stored(iata: string): BusRoute[] | null {
  try {
    const all = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Record<
      string,
      { at: number; routes: BusRoute[] }
    >;
    const hit = all[iata];
    return hit && Date.now() - hit.at < WEEK ? hit.routes : null;
  } catch {
    return null;
  }
}
function store(iata: string, routes: BusRoute[]): void {
  try {
    const all = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Record<string, unknown>;
    all[iata] = { at: Date.now(), routes };
    localStorage.setItem(KEY, JSON.stringify(all));
  } catch {
    // 저장 못 해도 이번에는 보여 준다
  }
}

export function AirportBusList({ iata }: { iata: string }) {
  const { t } = useTranslation();
  const [routes, setRoutes] = useState<BusRoute[] | null | 'error'>(() => stored(iata));
  const [q, setQ] = useState('');
  useEffect(() => {
    if (stored(iata)) return;
    let alive = true;
    void api<{ routes: BusRoute[] }>(`/api/info/airport-bus/${iata}`).then((r) => {
      if (!alive) return;
      if (r.ok) store(iata, r.data.routes);
      setRoutes(r.ok ? r.data.routes : 'error');
    });
    return () => {
      alive = false;
    };
  }, [iata]);
  if (routes === null)
    return <p className="py-6 text-center text-caption">{t('common.loading')}</p>;
  if (routes === 'error')
    return (
      <p className="py-6 text-center text-caption whitespace-pre-line text-fg-sub">
        {t('airportBus.error')}
      </p>
    );
  const shown = filterBusRoutes(routes, q);
  return (
    <div className="pb-4">
      <input
        type="search"
        aria-label={t('airportBus.search')}
        placeholder={t('airportBus.search')}
        value={q}
        onChange={(e) => setQ(e.target.value)}
        className="mb-2 h-11 w-full rounded-btn bg-bg-subtle px-3 text-body-1 outline-none"
      />
      {shown.length === 0 ? (
        <p className="py-6 text-center text-caption text-fg-sub">{t('airportBus.none')}</p>
      ) : (
        <ul className="divide-y divide-line">
          {shown.map((r, i) => (
            <li key={`${r.no}-${i}`} className="py-2.5">
              <p className="text-body-2 font-semibold break-words">
                {r.no}
                {r.kind && r.kind !== r.no && (
                  <span className="ml-1.5 text-caption font-normal text-fg-sub">{r.kind}</span>
                )}
              </p>
              {r.times.map((x) => (
                <p key={x.label ?? 'all'} className="tabular text-caption text-fg-sub">
                  {x.label && `${x.label} `}
                  {t('airportBus.times', { first: x.first, last: x.last })}
                </p>
              ))}
              {r.fare && (
                <p className="tabular text-caption text-fg-sub">
                  {t('airportBus.fare', { fare: fareText(r.fare) })}
                </p>
              )}
              {r.stop && (
                <p className="text-caption break-words text-fg-muted">
                  {t('airportBus.stop', { stop: r.stop })}
                </p>
              )}
              {r.route && (
                <p className="line-clamp-2 text-caption break-words text-fg-muted">{r.route}</p>
              )}
            </li>
          ))}
        </ul>
      )}
      <p className="mt-3 text-micro text-fg-muted">{t('airportBus.source')}</p>
    </div>
  );
}
