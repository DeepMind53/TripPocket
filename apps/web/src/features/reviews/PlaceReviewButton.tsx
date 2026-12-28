import { placeKeyOfResult, type PlaceReviewCounts, type PlaceSummary } from '@trippocket/shared';
import { Star } from 'lucide-react';
import { lazy, Suspense, useState } from 'react';
import { useTranslation } from '../../i18n';

const PlaceReviewsSheet = lazy(() =>
  import('./PlaceReviewsSheet').then((m) => ({ default: m.PlaceReviewsSheet })),
);

/** 장소 검색 결과의 "★ 4.5 · 후기 3" (2026-12-28 사용자 요청) — 누르면 후기와 사진. 후기가 없으면 없음 */
export function PlaceReviewButton({
  place,
  counts,
}: {
  place: PlaceSummary;
  counts: PlaceReviewCounts;
}) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [used, setUsed] = useState(false);
  const key = placeKeyOfResult(place);
  const c = key ? counts[key] : undefined;
  if (!key || !c) return null;
  return (
    <>
      <button
        type="button"
        aria-label={t('review.placeOpen', { name: place.name, n: c.count })}
        onClick={() => {
          setUsed(true);
          setOpen(true);
        }}
        className="tabular flex min-h-9 items-center gap-1 self-start text-caption font-medium text-primary"
      >
        <Star aria-hidden="true" className="size-3.5 fill-warning text-warning" />
        {t('review.placeCount', { avg: c.overall.toFixed(1), n: c.count })}
      </button>
      {used && (
        <Suspense fallback={null}>
          <PlaceReviewsSheet
            open={open}
            onOpenChange={setOpen}
            placeKey={key}
            placeName={place.name}
          />
        </Suspense>
      )}
    </>
  );
}
