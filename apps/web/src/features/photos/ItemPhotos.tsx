import type { ItineraryItem } from '@trippocket/shared';
import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useMemo, useState } from 'react';
import { photoRepo } from '../../data/repositories/photoRepo';
import { useTranslation } from '../../i18n';
import { mergeEntries, entryOf } from './photoEntry';
import { PhotoThumb } from './PhotoThumb';
import { PhotoViewer } from './PhotoViewer';
import { useRemotePhotos } from './useRemotePhotos';

/**
 * 일정 상세 "사진·영수증" (ADR-0012 — 2026-11-11, 늘 켜짐): 이 일정에 붙은 사진을 작게, 누르면 크게.
 * 멤버가 공유한 사진도 이름과 함께 (2026-12-23, ADR-0016). 사진이 있을 때만 보인다
 */
export function ItemPhotos({
  item,
  currency,
}: {
  item: ItineraryItem;
  currency?: string | undefined;
}) {
  const { t } = useTranslation();
  const photos = useLiveQuery(() => photoRepo.listByItem(item.id), [item.id]);
  const remote = useRemotePhotos([item.tripId]).get(item.tripId);
  const [open, setOpen] = useState<number | null>(null);
  const entries = useMemo(
    () =>
      mergeEntries(
        photos ?? [],
        (remote?.photos ?? []).filter((r) => r.itemId === item.id),
      ),
    [photos, remote, item.id],
  );
  // 작은 그림 주소 — 목록이 바뀌면 새로 만들고 예전 것은 풀어 준다 (축소판이 있으면 그것으로, docs/35 A2)
  const urls = useMemo(
    () => new Map((photos ?? []).map((p) => [p.id, URL.createObjectURL(p.thumb ?? p.blob)])),
    [photos],
  );
  useEffect(() => () => urls.forEach((u) => URL.revokeObjectURL(u)), [urls]);
  // 축소판이 없는 예전 사진은 한가할 때 만들어 둔다
  useEffect(() => {
    let alive = true;
    void photoRepo.fillThumbs(photos ?? [], () => alive).catch(() => {});
    return () => {
      alive = false;
    };
  }, [photos]);
  if (entries.length === 0) return null;
  return (
    <section aria-label={t('photos.title')} className="flex flex-col gap-2">
      <h3 className="flex items-baseline justify-between text-body-2 font-semibold">
        {t('photos.title')}
        <span className="text-micro font-normal text-fg-muted">
          {remote?.photos.length ? t('photoShare.withMembers') : t('photos.localOnly')}
        </span>
      </h3>
      <ul className="grid grid-cols-4 gap-2">
        {entries.map((e, i) => (
          <li key={entryOf.id(e)}>
            <PhotoThumb
              entry={e}
              thumb={urls.get(entryOf.id(e))}
              label={t('photos.openN', {
                kind: t(
                  e.kind === 'local' && e.row.kind === 'receipt'
                    ? 'photos.receipt'
                    : 'photos.photo',
                ),
                n: i + 1,
              })}
              onOpen={() => setOpen(i)}
            />
          </li>
        ))}
      </ul>
      {open !== null && entries.length > 0 && (
        <PhotoViewer
          entries={entries}
          index={Math.min(open, entries.length - 1)}
          onIndex={setOpen}
          currencyOf={() => currency}
          onClose={() => setOpen(null)}
        />
      )}
    </section>
  );
}
