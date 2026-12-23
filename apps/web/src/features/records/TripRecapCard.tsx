import { formatDistance, nightsBetween, type Trip } from '@trippocket/shared';
import { useLiveQuery } from 'dexie-react-hooks';
import { Sparkles, X } from 'lucide-react';
import { useState } from 'react';
import { useNavigate } from 'react-router';
import { useTripDayNotes, useTripItems } from '../../data/hooks';
import { photoRepo } from '../../data/repositories/photoRepo';
import { saveSkippedPlace } from '../../data/skippedToSaved';
import { dayRecap } from '../../domain/dayExtras';
import { useTranslation } from '../../i18n';
import { runWithToast } from '../../shared/lib/runWithToast';
import { Button, IconButton, toast } from '../../shared/ui';
import { closeRecap } from './recapTrip';
import { useSettings } from '../../data/settingsStore';

/** 회고 카드에 보일 하루 한 줄 수 */
const NOTE_ROWS = 3;

/**
 * 여행 회고 카드 (실험실 "여행 회고 카드", docs/35 B13): 귀국 뒤 3일간 홈·기록 탭 맨 위에.
 * 내 기록 기준 — 다녀온 곳·걸은 거리(직선)·사진 수, [카드 저장]·[회고 쓰기](기록 탭)·[못 간 곳 담기](저장 탭)
 */
export function TripRecapCard({ trip }: { trip: Trip }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  // 여행 기록 (2026-12-15 합침): 설정 dayNote 하나로, 날마다 쓴 한 줄도 모아 보여 준다
  const on = useSettings((st) => st.dayNote);
  const notes = useTripDayNotes(trip.id);
  const items = useTripItems(trip.id);
  const photos = useLiveQuery(() => photoRepo.countByTrip(trip.id), [trip.id]);
  const [closed, setClosed] = useState(false);
  if (!on || closed || !items) return null;
  const byDay = new Map<string, typeof items>();
  for (const i of items) if (i.date) byDay.set(i.date, [...(byDay.get(i.date) ?? []), i]);
  let places = 0;
  let km = 0;
  for (const day of byDay.values()) {
    const r = dayRecap(day);
    places += r.visited;
    km += r.km;
  }
  const nights = nightsBetween(trip.startDate, trip.endDate);
  const written = (notes ?? [])
    .filter((n) => n.text.trim() && n.date >= trip.startDate && n.date <= trip.endDate)
    .sort((a, b) => a.date.localeCompare(b.date));
  const dayIndex = (date: string) => nightsBetween(trip.startDate, date) + 1;
  const skipped = items.filter((i) => i.visit === 'skipped');
  const country = trip.destinations.find((d) => d.countryCode)?.countryCode;
  const toRecords = (id: string) => {
    void navigate('/records');
    window.setTimeout(() => document.getElementById(id)?.scrollIntoView({ block: 'start' }), 500);
  };
  const close = () => {
    setClosed(true);
    closeRecap(trip.id);
  };
  return (
    <section
      aria-label={t('labs.item.tripRecap.name')}
      className="flex flex-col gap-2 rounded-card border border-line bg-surface p-4"
    >
      <div className="flex items-start gap-2">
        <Sparkles aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-primary" />
        <div className="flex min-w-0 flex-1 flex-col">
          <h2 className="truncate text-body-1 font-semibold">
            {t('tripRecap.title', { title: trip.title, nights, days: nights + 1 })}
          </h2>
          <p className="tabular text-caption text-fg-sub">
            {t('tripRecap.stats', { places, km: formatDistance(km), photos: photos ?? 0 })}
          </p>
          {written.length > 0 && (
            <ul
              aria-label={t('tripRecap.notes')}
              className="mt-1 flex flex-col gap-0.5 text-caption"
            >
              {written.slice(0, NOTE_ROWS).map((n) => (
                <li key={n.date} className="truncate text-fg">
                  {t('tripRecap.noteRow', { n: dayIndex(n.date), text: n.text })}
                </li>
              ))}
              {written.length > NOTE_ROWS && (
                <li className="text-fg-muted">
                  {t('tripRecap.notesMore', { n: written.length - NOTE_ROWS })}
                </li>
              )}
            </ul>
          )}
        </div>
        <IconButton
          label={t('tripRecap.close')}
          icon={<X />}
          className="-mt-2 -mr-2"
          onClick={close}
        />
      </div>
      <div className="flex flex-wrap gap-2">
        <Button
          size="sm"
          variant="secondary"
          onClick={() => void navigate(`/records?open=${trip.id}`)}
        >
          {t('tripRecap.card')}
        </Button>
        <Button size="sm" variant="secondary" onClick={() => toRecords('travel-review')}>
          {t('tripRecap.review')}
        </Button>
        {skipped.length > 0 && (
          <Button
            size="sm"
            variant="secondary"
            onClick={() =>
              void runWithToast(async () => {
                let n = 0;
                for (const i of skipped)
                  if ((await saveSkippedPlace(i, { countryCode: country })) === 'saved') n += 1;
                toast(t('tripRecap.kept', { n }));
              }, t('common.failed'))
            }
          >
            {t('tripRecap.keep')}
          </Button>
        )}
      </div>
    </section>
  );
}
