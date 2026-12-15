import { useTranslation } from '../../../i18n';
import { FxYearRangeView } from '../../fx/FxYearRange';

/** 실험실 "1년 중 지금 환율" [샘플] — 정해 둔 값으로 (100엔, 네트워크 없음) */
export function FxYearRangeSample() {
  const { t } = useTranslation();
  return (
    <div className="flex flex-col gap-3">
      <FxYearRangeView
        range={{ now: 912.4, min: 886.2, max: 1003.5, pos: 0.22, level: 'low', pct: 20 }}
      />
      <p className="text-caption whitespace-pre-line text-fg-sub">
        {t('lab3.fxYearRange.sampleNote')}
      </p>
    </div>
  );
}
