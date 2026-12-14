import { fxTrendSummary } from '../../../domain/labTrend';
import { useTranslation } from '../../../i18n';
import { FxTrendView } from '../../fx/FxTrend';
import { fxTargetLabel } from '../../fx/fxTargetLabel';
import { CrowdNote } from '../../itinerary/CrowdNote';

/** 샘플 환율: 엔화 2주 (원화 기준 1엔 값) */
const JPY = [9.12, 9.15, 9.1, 9.08, 9.14, 9.2, 9.22, 9.18, 9.25, 9.3, 9.27, 9.33, 9.31, 9.36].map(
  (rate, i) => ({ date: `2026-12-${String(i + 1).padStart(2, '0')}`, rate }),
);

/** 실험실 "환율 2주 흐름" [샘플] */
export function FxTrendSample() {
  const { t } = useTranslation();
  return (
    <div className="flex flex-col gap-3">
      <FxTrendView label={fxTargetLabel('JPY')} summary={fxTrendSummary(JPY, 100)!} />
      <p className="text-caption whitespace-pre-line text-fg-sub">{t('labTrend.fxSampleNote')}</p>
    </div>
  );
}

/** 실험실 "더 한산한 날" [샘플] */
export function QuietDaySample() {
  const { t } = useTranslation();
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-col gap-1 rounded-card bg-bg-subtle py-2.5 pr-3">
        <span className="pl-12 text-body-2 font-semibold">{t('labTrend.sampleSpot')}</span>
        <CrowdNote rate={82} quiet={{ date: '2026-12-18', rate: 41 }} />
      </div>
      <p className="text-caption whitespace-pre-line text-fg-sub">
        {t('labTrend.quietSampleNote')}
      </p>
    </div>
  );
}
