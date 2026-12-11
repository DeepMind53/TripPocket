import { isOutsideHours, weekday, type LocalDate } from '@trippocket/shared';
import { Clock, TriangleAlert } from 'lucide-react';
import { useState } from 'react';
import { placesApi, type OsmHoursResult } from '../../data/api/places';
import { osmPeriods, parseOsmHours } from '../../domain/osmHours';
import { useTranslation } from '../../i18n';
import { Button } from '../../shared/ui';

const WEEKDAY = new Intl.DateTimeFormat('ko', { weekday: 'long', timeZone: 'UTC' });
/** 2026-01-04는 일요일 */
const dayName = (wd: number) => WEEKDAY.format(new Date(Date.UTC(2026, 0, 4 + wd)));

/**
 * 실험실 "영업시간 OSM으로도" (2026-12-11, docs/23 §2): 네이버·카카오·직접 고른 장소의 영업시간을
 * OpenStreetMap에서 — 누를 때만 조회. 일정 시각이 영업시간 밖이면 경고 (Google 장소는 PlaceHours)
 */
export function OsmHours({
  coords,
  name,
  date,
  time,
}: {
  coords: { lat: number; lng: number };
  name: string;
  date: LocalDate | null;
  time: string;
}) {
  const { t } = useTranslation();
  const [r, setR] = useState<OsmHoursResult | 'error' | null>(null);
  const [busy, setBusy] = useState(false);

  if (!r)
    return (
      <Button
        size="sm"
        variant="ghost"
        loading={busy}
        className="self-start"
        onClick={() => {
          setBusy(true);
          void placesApi
            .osmHours(coords, name)
            .then((res) => setR(res.ok ? res.data : 'error'))
            .finally(() => setBusy(false));
        }}
      >
        <Clock aria-hidden="true" className="size-4" />
        {t('idea.osmShow')}
      </Button>
    );
  if (r === 'error' || !r.found)
    return (
      <p className="text-caption text-fg-muted">
        {t(r === 'error' ? 'placeSearch.hoursError' : 'idea.osmNone')}
      </p>
    );

  const wd = date ? weekday(date) : new Date().getDay();
  const week = parseOsmHours(r.hours);
  const today = week?.[wd];
  const todayText = !week
    ? r.hours
    : today === null || today === undefined
      ? t('idea.osmUnknown', { day: dayName(wd) })
      : today.length === 0
        ? t('idea.osmClosed', { day: dayName(wd) })
        : `${dayName(wd)} ${today.map((p) => `${p.open}–${p.close}`).join(', ')}`;
  // 그 요일 정보가 있을 때만 경고 (모르는 요일에 잘못 경고하지 않게)
  const outside = week && today && time ? isOutsideHours(osmPeriods(week), wd, time) : null;
  return (
    <div className="flex flex-col gap-1 rounded-btn bg-bg-subtle px-3 py-2 text-caption">
      <span className="break-words text-fg-sub">{todayText}</span>
      {outside && (
        <span role="alert" className="flex items-center gap-1 font-semibold text-warning">
          <TriangleAlert aria-hidden="true" className="size-3.5" />
          {t('placeSearch.outsideHours', { time })}
        </span>
      )}
      <span className="text-micro whitespace-pre-line text-fg-muted">
        {t('idea.osmFrom', { name: r.name || name })}
      </span>
    </div>
  );
}
