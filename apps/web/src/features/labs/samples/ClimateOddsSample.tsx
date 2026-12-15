import { useTranslation } from '../../../i18n';
import { ClimateOddsView } from '../../weather/ClimateOddsLine';

/** 실험실 "먼 날 비 확률" [샘플] — 정해 둔 값으로 (네트워크 없음) */
export function ClimateOddsSample() {
  const { t } = useTranslation();
  return (
    <div className="flex flex-col gap-3">
      <ClimateOddsView
        summary={{ years: 10, days: 70, rainyDays: 21, rainPct: 30, high: 24, low: 17 }}
      />
      <p className="text-caption whitespace-pre-line text-fg-sub">
        {t('lab3.climateOdds.sampleNote')}
      </p>
    </div>
  );
}
