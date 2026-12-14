import type { Trip } from '@trippocket/shared';
import { Trees } from 'lucide-react';
import { useEffect, useState } from 'react';
import { labInfoApi, type NpsAlert } from '../../data/api/labInfo';
import { useTripItems } from '../../data/hooks';
import { useLab } from '../../data/labsStore';
import { useTranslation } from '../../i18n';
import { InlineIcon } from '../../shared/ui/InlineIcon';

/** NPS 분류 → 문구 키 */
const KIND: Record<string, 'closure' | 'danger' | 'caution' | 'info'> = {
  'Park Closure': 'closure',
  Danger: 'danger',
  Caution: 'caution',
};

/**
 * 실험실 "미국 국립공원 알림" (2026-12-14): 날씨 정보 화면에 여행지·일정 장소 근처(25km) 국립공원 알림.
 * 미국 여행지 좌표·일정 장소 좌표(약 100m로 줄임)만 서버로 — 현재 위치가 아님. 알림 글은 NPS 원문(영어)
 */
export function NpsSection({ trip }: { trip: Trip }) {
  const on = useLab('npsAlerts');
  const items = useTripItems(on ? trip.id : undefined);
  const us = trip.destinations.some((d) => d.countryCode === 'US');
  if (!on || !us || !items) return null;
  const points = [
    ...trip.destinations.filter((d) => d.countryCode === 'US').map((d) => d.coords),
    ...items.filter((i) => !i.deletedAt).map((i) => i.place?.coords),
  ].filter((p): p is { lat: number; lng: number } => !!p);
  const key = points.map((p) => `${p.lat.toFixed(3)},${p.lng.toFixed(3)}`).join('|');
  if (!key) return null;
  return <List key={key} points={points} />;
}

function List({ points }: { points: { lat: number; lng: number }[] }) {
  const { t } = useTranslation();
  const [alerts, setAlerts] = useState<NpsAlert[]>([]);
  useEffect(() => {
    let alive = true;
    void labInfoApi.nps(points).then((a) => alive && setAlerts(a));
    return () => {
      alive = false;
    };
    // key가 바뀌면 새로 그린다 (points는 매번 새 배열)
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  if (!alerts.length) return null;
  return (
    <section aria-label={t('labx.npsTitle')} className="flex flex-col gap-1.5">
      <h3 className="text-caption font-medium text-fg-muted">
        <InlineIcon icon={Trees} />
        {t('labx.npsTitle')}
      </h3>
      <ul className="flex flex-col gap-1">
        {alerts.map((a, i) => {
          const kind = KIND[a.category] ?? 'info';
          return (
            <li
              key={`${i}-${a.title}`}
              className={`flex flex-col rounded-btn px-3 py-2 text-caption ${
                kind === 'info' ? 'bg-bg-subtle' : 'bg-warning/10'
              }`}
            >
              <span className="font-semibold text-fg">
                {a.park} · {t(`labx.npsKind.${kind}`)}
              </span>
              {a.url ? (
                <a
                  href={a.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="break-keep text-fg-sub underline"
                >
                  {a.title}
                </a>
              ) : (
                <span className="break-keep text-fg-sub">{a.title}</span>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
