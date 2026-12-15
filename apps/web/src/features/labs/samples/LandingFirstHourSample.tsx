import { useTranslation } from '../../../i18n';
import { LandingStepsCard } from '../../travel/LandingStepsCard';

const noop = () => {};

/** 실험실 landingFirstHour [샘플] (2026-12-15): 입국만 마친 4단계 카드 */
export function LandingFirstHourSample() {
  const { t } = useTranslation();
  return (
    <div className="flex flex-col gap-3">
      <LandingStepsCard
        done={new Set(['entry'])}
        onToggle={noop}
        actions={{
          entry: { onClick: noop },
          sim: { onClick: noop },
          transit: { onClick: noop },
          stay: { onClick: noop },
        }}
        folded={false}
        onUnfold={noop}
      />
      <p className="text-caption whitespace-pre-line text-fg-sub">
        {t('lab3.landingFirstHour.sampleNote')}
      </p>
    </div>
  );
}
