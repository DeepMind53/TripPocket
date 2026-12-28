import type { ReviewAspect, ReviewSummary } from '@trippocket/shared';
import { useTranslation } from '../../i18n';
import { Stars } from './StarRating';

/** 후기 평균 한 줄: 종합 별점(개수) + 항목별 평균 */
export function ReviewAverages({ summary }: { summary: ReviewSummary }) {
  const { t } = useTranslation();
  const avg = summary.averages;
  const aspects = (Object.keys(avg) as ReviewAspect[]).filter((a) => a !== 'overall');
  return (
    <p className="tabular flex flex-wrap items-center gap-x-2 gap-y-0.5 text-caption text-fg-sub">
      <span className="flex items-center gap-1 text-body-2 font-semibold text-fg">
        <Stars value={avg.overall ?? 0} />
        {avg.overall?.toFixed(1)}
        <span className="font-normal text-fg-muted">({summary.count})</span>
      </span>
      {aspects.map((a) => (
        <span key={a}>
          {t(`review.aspect.${a}`)} {avg[a]!.toFixed(1)}
        </span>
      ))}
    </p>
  );
}
