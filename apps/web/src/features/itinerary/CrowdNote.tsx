import { Users } from 'lucide-react';
import { useTranslation } from '../../i18n';
import type { QuietDay } from './useKrCrowd';

/**
 * 관광지 일정 아래 한 줄 (실험실 "관광지 방문 집중률"): "방문 집중률 예측 98% (한국관광공사)".
 * 공사 예측값과 출처만, 붐빈다·한산하다 같은 판단 문구는 붙이지 않는다 (docs/33 §0-6).
 * 실험실 "더 한산한 날"(2026-12-14)을 켜면 여행 기간 중 예측이 15 이상 낮은 날을 한 줄 더 (예측값 비교만)
 */
export function CrowdNote({ rate, quiet }: { rate: number; quiet?: QuietDay | undefined }) {
  const { t } = useTranslation();
  return (
    <div className="flex flex-col gap-0.5 pl-12">
      <p className="tabular flex items-center gap-1 text-caption text-fg-muted">
        <Users aria-hidden="true" className="size-3.5 shrink-0 text-primary" />
        {t('crowd.rate', { rate })}
        <span className="text-micro">{t('crowd.by')}</span>
      </p>
      {quiet && (
        <p className="tabular pl-[18px] text-caption text-primary">
          {t('labTrend.quiet', {
            m: Number(quiet.date.slice(5, 7)),
            d: Number(quiet.date.slice(8, 10)),
            rate: quiet.rate,
          })}
        </p>
      )}
    </div>
  );
}
