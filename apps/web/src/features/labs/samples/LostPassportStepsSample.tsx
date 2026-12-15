import { useTranslation } from '../../../i18n';
import { LostPassportSteps } from '../../common/LostPassportSteps';

/** 실험실 lostPassportSteps [샘플] (2026-12-15): 펼친 단계 안내 그대로 */
export function LostPassportStepsSample() {
  const { t } = useTranslation();
  return (
    <div className="flex flex-col gap-3">
      <LostPassportSteps defaultOpen />
      <p className="text-caption whitespace-pre-line text-fg-sub">
        {t('lab3.lostPassportSteps.sampleNote')}
      </p>
    </div>
  );
}
