import { addDays, todayIn } from '@trippocket/shared';
import { jetLagPlan } from '../../../domain/jetLagPlan';
import { useTranslation } from '../../../i18n';
import { JetLagPlanBox } from '../../home/JetLagPlanBox';

/** 실험실 jetLagPlan [샘플] (2026-12-15): 8시간 느린 파리, 5일 뒤 출발 */
export function JetLagPlanSample() {
  const { t } = useTranslation();
  const today = todayIn('Asia/Seoul');
  const plan = jetLagPlan(-8, addDays(today, 5));
  return (
    <div className="flex flex-col gap-3">
      <p className="rounded-btn bg-bg-subtle px-3 py-2 text-caption text-fg-sub">
        {t('labs.jetLagBehind', { h: 8 })}
      </p>
      {plan && <JetLagPlanBox plan={plan} today={today} />}
      <p className="text-caption whitespace-pre-line text-fg-sub">
        {t('lab3.jetLagPlan.sampleNote')}
      </p>
    </div>
  );
}
