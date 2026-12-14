import type { Trip } from '@trippocket/shared';
import { Thermometer } from 'lucide-react';
import { useEffect, useState } from 'react';
import { labInfoApi, type HeatJp } from '../../data/api/labInfo';
import { useLab } from '../../data/labsStore';
import { heatLevel } from '../../domain/labWorld';
import { useTranslation } from '../../i18n';
import { formatMonthDay } from '../../shared/lib/dateFormat';
import { InlineIcon } from '../../shared/ui/InlineIcon';

const ENV_URL = 'https://www.wbgt.env.go.jp/';

/**
 * 실험실 "일본 더위 지수" (2026-12-14): 날씨 정보 화면에 일본 여행지의 환경성 더위 지수(WBGT) 예측.
 * 여행지 좌표만 서버로. 예측이 없는 철(11~4월)이나 가까운 지점이 없으면 숨김
 */
export function HeatJpSection({ trip }: { trip: Trip }) {
  const on = useLab('heatJp');
  const dest = trip.destinations.find((d) => d.countryCode === 'JP' && d.coords);
  if (!on || !dest?.coords) return null;
  return <List lat={dest.coords.lat} lng={dest.coords.lng} />;
}

function List({ lat, lng }: { lat: number; lng: number }) {
  const { t } = useTranslation();
  const [heat, setHeat] = useState<HeatJp | null>(null);
  useEffect(() => {
    let alive = true;
    void labInfoApi.heatJp({ lat, lng }).then((h) => alive && setHeat(h));
    return () => {
      alive = false;
    };
  }, [lat, lng]);
  if (!heat?.days.length) return null;
  return (
    <section aria-label={t('labx.heatTitle')} className="flex flex-col gap-1.5">
      <h3 className="text-caption font-medium text-fg-muted">
        <InlineIcon icon={Thermometer} />
        {t('labx.heatTitle')}
      </h3>
      <ul className="flex flex-col gap-1">
        {heat.days.map((d) => {
          const level = heatLevel(d.max);
          return (
            <li
              key={d.date}
              className={`rounded-btn px-3 py-2 text-caption ${
                level === 'danger' || level === 'severe' ? 'bg-warning/10' : 'bg-bg-subtle'
              }`}
            >
              {t('labx.heatRow', {
                date: formatMonthDay(d.date),
                v: d.max.toFixed(1),
                level: t(`labx.heatLevel.${level}`),
              })}
            </li>
          );
        })}
      </ul>
      <a
        href={ENV_URL}
        target="_blank"
        rel="noopener noreferrer"
        className="text-micro text-fg-muted underline"
      >
        {t('labx.heatStation', { name: heat.station })}
      </a>
    </section>
  );
}
