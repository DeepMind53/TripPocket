import { LODGING_FACTS, type ReviewView } from '@trippocket/shared';
import { useState } from 'react';
import { reviewPhotoUrl } from '../../data/api/reviews';
import { useTranslation } from '../../i18n';
import { reviewDate, stayDates } from './reviewDate';
import { ReviewPhotoViewer } from './ReviewPhotoViewer';
import { Stars } from './StarRating';

/** 후기 목록 (일정 상세·장소 검색 공용): 이름·날짜·별점·글·세부 항목·사진. 숙소는 묵은 달도 (2026-12-28) */
export function ReviewList({ reviews }: { reviews: readonly ReviewView[] }) {
  const { t } = useTranslation();
  const [view, setView] = useState<{ photos: readonly string[]; i: number } | null>(null);
  const when = (r: ReviewView) =>
    r.kind === 'lodging' && r.visitedOn
      ? t('review.stayed', stayDates(r.visitedOn, r.createdAt))
      : reviewDate(r.createdAt);
  const told = (r: ReviewView, v: boolean) =>
    LODGING_FACTS.filter((id) => r.facts?.[id] === v).map((id) => t(`review.fact.${id}`));
  return (
    <>
      <ul className="flex flex-col divide-y divide-line rounded-card border border-line">
        {reviews.map((r) => (
          <li key={r.id} className="flex flex-col gap-0.5 px-3 py-2">
            <span className="tabular flex items-center gap-1.5 text-caption text-fg-muted">
              <span className="font-semibold text-fg-sub">
                {r.mine ? t('review.me') : r.author}
              </span>
              · {when(r)}
              <Stars value={r.ratings.overall ?? 0} className="ml-auto" />
            </span>
            {r.note && <p className="text-body-2 whitespace-pre-line">{r.note}</p>}
            {([true, false] as const).map((v) => {
              const names = told(r, v);
              return (
                names.length > 0 && (
                  <p key={String(v)} className="text-caption text-fg-sub">
                    <span className="font-medium text-fg">
                      {t(v ? 'review.factYes' : 'review.factNo')}
                    </span>{' '}
                    {names.join(' · ')}
                  </p>
                )
              );
            })}
            {!!r.photos?.length && (
              <div className="mt-1 flex gap-2 overflow-x-auto">
                {r.photos.map((id, i) => (
                  <button
                    key={id}
                    type="button"
                    aria-label={t('review.photoOpen', { n: i + 1 })}
                    onClick={() => setView({ photos: r.photos!, i })}
                    className="shrink-0"
                  >
                    <img
                      src={reviewPhotoUrl(id)}
                      alt=""
                      loading="lazy"
                      className="size-16 rounded-btn bg-bg-subtle object-cover"
                    />
                  </button>
                ))}
              </div>
            )}
          </li>
        ))}
      </ul>
      {view && (
        <ReviewPhotoViewer
          urls={view.photos.map(reviewPhotoUrl)}
          index={view.i}
          onIndex={(i) => setView({ ...view, i })}
          onClose={() => setView(null)}
        />
      )}
    </>
  );
}
