import type { Trip } from '@trippocket/shared';
import { Flower2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useLab } from '../../data/labsStore';
import { getPollen } from '../../data/services/travelInfo';
import { POLLEN_COUNTRIES, type PollenDay } from '../../domain/labWorld';
import { useTranslation } from '../../i18n';
import { formatMonthDay } from '../../shared/lib/dateFormat';
import { InlineIcon } from '../../shared/ui/InlineIcon';

/**
 * 실험실 "유럽 꽃가루" (2026-12-14): 날씨 정보 화면에 유럽 여행지의 꽃가루 단계 (Open-Meteo, 4일까지).
 * 도시 좌표만 보낸다. 보통 이상인 종류만 이름을 적고, 없으면 "낮음"
 */
export function PollenSection({ trip }: { trip: Trip }) {
  const on = useLab('pollenEu');
  const dest = trip.destinations.find(
    (d) => d.coords && d.countryCode && POLLEN_COUNTRIES.has(d.countryCode),
  );
  if (!on || !dest?.coords) return null;
  return <List lat={dest.coords.lat} lng={dest.coords.lng} tz={dest.timezone ?? trip.timezone} />;
}

function List({ lat, lng, tz }: { lat: number; lng: number; tz: string }) {
  const { t } = useTranslation();
  const [days, setDays] = useState<PollenDay[]>([]);
  useEffect(() => {
    let alive = true;
    void getPollen(lat, lng, tz).then((d) => alive && setDays(d));
    return () => {
      alive = false;
    };
  }, [lat, lng, tz]);
  if (!days.length) return null;
  return (
    <section aria-label={t('labx.pollenTitle')} className="flex flex-col gap-1.5">
      <h3 className="text-caption font-medium text-fg-muted">
        <InlineIcon icon={Flower2} />
        {t('labx.pollenTitle')}
      </h3>
      <ul className="flex flex-col gap-1">
        {days.map((d) => (
          <li
            key={d.date}
            className={`rounded-btn px-3 py-2 text-caption ${
              d.top.some((x) => x.level === 'high') ? 'bg-warning/10' : 'bg-bg-subtle'
            }`}
          >
            {d.top.length
              ? t('labx.pollenRow', {
                  date: formatMonthDay(d.date),
                  list: d.top
                    .map((x) =>
                      t('labx.pollenItem', {
                        name: t(`labx.pollen.${x.type}`),
                        level: t(`labx.pollenLevel.${x.level}`),
                      }),
                    )
                    .join(', '),
                })
              : t('labx.pollenLow', { date: formatMonthDay(d.date) })}
          </li>
        ))}
      </ul>
    </section>
  );
}
