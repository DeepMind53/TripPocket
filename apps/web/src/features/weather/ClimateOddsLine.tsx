import { addDays, todayIn, type LocalDate } from '@trippocket/shared';
import { CloudRain } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useLab } from '../../data/labsStore';
import { getClimateOdds } from '../../data/services/climateService';
import type { ClimateSummary } from '../../domain/climateOdds';
import { useTranslation } from '../../i18n';
import { FORECAST_DAYS } from '../common/useTripWeather';

/** "지난 10년 같은 때 / 비 온 날 30% · 낮 24° 밤 17°" — 값만 받아 그린다 (샘플도 같이 쓴다) */
export function ClimateOddsView({ summary: s }: { summary: ClimateSummary }) {
  const { t } = useTranslation();
  const label = t('lab3.climateOdds.label', { n: s.years });
  return (
    <section
      aria-label={label}
      className="flex items-center gap-3 rounded-card bg-bg-subtle px-3 py-2"
    >
      <CloudRain aria-hidden="true" className="size-5 shrink-0 text-fg-muted" />
      <span className="flex min-w-0 flex-col">
        <span className="text-micro text-fg-muted">{label}</span>
        <span className="tabular text-body-2 text-fg">
          {t('lab3.climateOdds.line', { pct: s.rainPct, high: s.high, low: s.low })}
        </span>
      </span>
    </section>
  );
}

/**
 * 실험실 "먼 날 비 확률" (climateOdds, 2026-12-15): 여행 날 중 예보(16일)보다 먼 날이 있으면
 * 지난 10년 같은 때 기록 요약 한 줄. 실험실이 꺼져 있거나 먼 날이 없으면 아무것도 없다
 */
export function ClimateOddsLine({
  coords,
  tz,
  dates,
}: {
  coords: { lat: number; lng: number } | undefined;
  tz: string;
  dates: readonly LocalDate[];
}) {
  const on = useLab('climateOdds');
  const lastForecast = addDays(todayIn(tz), FORECAST_DAYS - 1);
  const far = dates.filter((d) => d > lastForecast).sort();
  const from = far[0];
  const to = far[far.length - 1];
  const key = coords && from && to ? `${coords.lat},${coords.lng}:${from}:${to}` : '';
  const [got, setGot] = useState<{ key: string; value: ClimateSummary | null }>({
    key: '',
    value: null,
  });
  useEffect(() => {
    if (!on || !key || !coords || !from || !to) return;
    let alive = true;
    void getClimateOdds(coords.lat, coords.lng, tz, from, to).then(
      (value) => alive && setGot({ key, value }),
      () => undefined,
    );
    return () => {
      alive = false;
    };
  }, [on, key, tz]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!on || !key || got.key !== key || !got.value) return null;
  return <ClimateOddsView summary={got.value} />;
}
