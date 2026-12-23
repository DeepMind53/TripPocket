import { addDays, todayIn, type Trip } from '@trippocket/shared';
import { useLiveQuery } from 'dexie-react-hooks';
import { Download } from 'lucide-react';
import { lazy, Suspense, useEffect, useMemo, useState } from 'react';
import { photoRepo } from '../../data/repositories/photoRepo';
import { useTranslation } from '../../i18n';
import { Button } from '../../shared/ui';
import { entryOf, mergeEntries } from '../photos/photoEntry';
import { PhotoThumb } from '../photos/PhotoThumb';
import { useRemotePhotos } from '../photos/useRemotePhotos';

const PhotoViewer = lazy(() =>
  import('../photos/PhotoViewer').then((m) => ({ default: m.PhotoViewer })),
);
const TripPhotosSaveSheet = lazy(() =>
  import('../photos/TripPhotosSaveSheet').then((m) => ({ default: m.TripPhotosSaveSheet })),
);
/** 카드 안에 보일 사진 수 — 나머지는 마지막 칸에 "+N" */
const SHOWN = 8;
const NONE: readonly string[] = [];

/**
 * 다녀온 여행 카드 안 사진 (2026-12-23 사용자 요청): 내 사진 + 멤버가 공유한 사진(끝나고 한 달 안).
 * 누르면 사진 창, [모두 받기]로 휴대폰에. 사진이 없으면 그리지 않는다
 */
export function TripPhotoStrip({ trip }: { trip: Trip }) {
  const { t } = useTranslation();
  const local = useLiveQuery(() => photoRepo.listPhotosByTrip(trip.id), [trip.id]);
  const recent = trip.endDate >= addDays(todayIn(trip.timezone), -31);
  const ids = useMemo(() => (recent ? [trip.id] : NONE), [recent, trip.id]);
  const remote = useRemotePhotos(ids).get(trip.id)?.photos;
  const entries = useMemo(() => mergeEntries(local ?? [], remote ?? []), [local, remote]);
  const urls = useMemo(
    () => new Map((local ?? []).map((p) => [p.id, URL.createObjectURL(p.thumb ?? p.blob)])),
    [local],
  );
  useEffect(() => () => urls.forEach((u) => URL.revokeObjectURL(u)), [urls]);
  const [open, setOpen] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);
  if (!local || entries.length === 0) return null;
  const more = entries.length - SHOWN;

  return (
    <section aria-label={t('pastTrip.photos')} className="flex flex-col gap-1.5">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-body-2 font-semibold">
          {t('pastTrip.photosN', { n: entries.length })}
        </h3>
        <Button
          variant="ghost"
          size="sm"
          onClick={() => setSaving(true)}
          leading={<Download aria-hidden="true" className="size-4" />}
        >
          {t('photoShare.saveAll')}
        </Button>
      </div>
      <div className="grid grid-cols-4 gap-1.5">
        {entries.slice(0, SHOWN).map((e, i) => (
          <div key={entryOf.id(e)} className="relative">
            <PhotoThumb
              entry={e}
              thumb={urls.get(entryOf.id(e))}
              label={t('photos.openN', { kind: t('photos.photo'), n: i + 1 })}
              onOpen={() => setOpen(i)}
            />
            {i === SHOWN - 1 && more > 0 && (
              <span className="pointer-events-none absolute inset-0 grid place-items-center rounded-btn bg-black/45 text-body-2 font-semibold text-white">
                +{more}
              </span>
            )}
          </div>
        ))}
      </div>
      {open !== null && (
        <Suspense fallback={null}>
          <PhotoViewer
            entries={entries}
            index={open}
            onIndex={setOpen}
            onClose={() => setOpen(null)}
          />
        </Suspense>
      )}
      {saving && (
        <Suspense fallback={null}>
          <TripPhotosSaveSheet
            tripId={trip.id}
            title={trip.title}
            remote={remote ?? []}
            onClose={() => setSaving(false)}
          />
        </Suspense>
      )}
    </section>
  );
}
