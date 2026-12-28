import type { ReviewSummary, ReviewView } from '@trippocket/shared';
import { useEffect, useState } from 'react';
import { reviewsApi } from '../../data/api/reviews';
import { useTranslation } from '../../i18n';
import { BottomSheet } from '../../shared/ui';
import { ServerOfflineNotice } from '../common/ServerOfflineNotice';
import { ReviewAverages } from './ReviewAverages';
import { ReviewFacts } from './ReviewFacts';
import { ReviewList } from './ReviewList';

/** 장소 검색에서 여는 그 장소 후기 (모든 사용자, 2026-12-28) — 열 때마다 받고 기기에 저장하지 않는다 */
export function PlaceReviewsSheet({
  open,
  onOpenChange,
  placeKey,
  placeName,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  placeKey: string;
  placeName: string;
}) {
  const { t } = useTranslation();
  const [data, setData] = useState<
    { reviews: ReviewView[]; summary: ReviewSummary } | 'failed' | null
  >(null);
  useEffect(() => {
    if (!open) return;
    let alive = true;
    void reviewsApi
      .forPlace(placeKey)
      .then((r) => alive && setData(r.ok ? r.data : 'failed'))
      .catch(() => alive && setData('failed'));
    return () => {
      alive = false;
    };
  }, [open, placeKey]);
  return (
    <BottomSheet
      open={open}
      onOpenChange={onOpenChange}
      title={t('review.title', { name: placeName })}
      autoFocusInput={false}
    >
      <div className="flex min-h-24 flex-col gap-2 pb-2">
        {data === 'failed' ? (
          <ServerOfflineNotice />
        ) : (
          data && (
            <>
              <ReviewAverages summary={data.summary} />
              <ReviewFacts facts={data.summary.facts} />
              <ReviewList reviews={data.reviews} />
            </>
          )
        )}
      </div>
    </BottomSheet>
  );
}
