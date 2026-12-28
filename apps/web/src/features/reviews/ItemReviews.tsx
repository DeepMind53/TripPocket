import type { ReviewAspect, ReviewKind } from '@trippocket/shared';
import { REVIEW_ASPECTS } from '@trippocket/shared';
import { useState } from 'react';
import type { ItemReviews as Data } from '../../data/api/reviews';
import { useTranslation } from '../../i18n';
import { ReviewAverages } from './ReviewAverages';
import { ReviewFacts } from './ReviewFacts';
import { ReviewList } from './ReviewList';
import { OfflineNote } from '../common/OfflineNote';

/**
 * 일정 상세 아래 후기 (docs/17 §2.1): 평균·항목별 평균 + 최근 3개, [후기 더 보기]로 전부.
 * 보이는 이름 = 닉네임 또는 User#N, 등록 날짜
 */
export function ItemReviews({ data, kind }: { data: Data | null; kind: ReviewKind }) {
  const { t } = useTranslation();
  const [all, setAll] = useState(false);
  if (!data)
    return typeof navigator !== 'undefined' && navigator.onLine === false ? (
      <OfflineNote text={t('review.offline')} />
    ) : null;
  const { reviews, summary } = data;
  const shown = all ? reviews : reviews.slice(0, 3);

  return (
    <section aria-label={t('review.sectionTitle')} className="flex flex-col gap-2">
      <h3 className="text-caption font-medium text-fg-muted">{t('review.sectionTitle')}</h3>
      {reviews.length === 0 ? (
        <p className="text-caption text-fg-muted">{t('review.none')}</p>
      ) : (
        <>
          <ReviewAverages
            summary={{
              ...summary,
              averages: Object.fromEntries(
                (REVIEW_ASPECTS[kind] as readonly ReviewAspect[]).flatMap((a) =>
                  summary.averages[a] === undefined ? [] : [[a, summary.averages[a]]],
                ),
              ),
            }}
          />
          <ReviewFacts facts={summary.facts} />
          <ReviewList reviews={shown} />
          {!all && reviews.length > 3 && (
            <button
              type="button"
              onClick={() => setAll(true)}
              className="self-start text-caption font-medium text-primary"
            >
              {t('review.more', { n: reviews.length - 3 })}
            </button>
          )}
        </>
      )}
    </section>
  );
}
