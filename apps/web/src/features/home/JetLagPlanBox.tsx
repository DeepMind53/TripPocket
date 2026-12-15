import type { LocalDate } from '@trippocket/shared';
import type { JetLagPlan } from '../../domain/jetLagPlan';
import { useTranslation } from '../../i18n';
import { cn } from '../../shared/lib/cn';
import { formatMonthDay } from '../../shared/lib/dateFormat';

/**
 * 실험실 "시차 적응" (2026-12-15): 출발 3일 전부터 하루 1시간씩 잠자는 시각 옮기기 + 도착일 한 줄.
 * 지난 날은 흐리게. 일반 안내라 짧고 담담하게
 */
export function JetLagPlanBox({ plan, today }: { plan: JetLagPlan; today: LocalDate }) {
  const { t } = useTranslation();
  return (
    <div
      aria-label={t('lab3.jetLagPlan.title')}
      className="flex flex-col gap-1 rounded-btn bg-bg-subtle px-3 py-2 text-caption text-fg-sub"
    >
      <span className="font-medium text-fg">{t('lab3.jetLagPlan.head')}</span>
      <ul className="flex flex-col">
        {plan.days.map((d) => (
          <li
            key={d.date}
            className={cn('tabular', d.date < today && 'text-fg-muted line-through')}
          >
            {t(`lab3.jetLagPlan.${plan.dir}`, { date: formatMonthDay(d.date), h: d.h })}
          </li>
        ))}
      </ul>
      <span className="whitespace-pre-line">
        {t(
          plan.dir === 'earlier' ? 'lab3.jetLagPlan.arriveEarlier' : 'lab3.jetLagPlan.arriveLater',
        )}
      </span>
      <span className="text-micro text-fg-muted">{t('lab3.jetLagPlan.note')}</span>
    </div>
  );
}
