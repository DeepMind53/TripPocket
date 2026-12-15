import { ArrowRightLeft } from 'lucide-react';
import { dismissTransferGap } from '../../data/transferGapStore';
import type { TransferGap } from '../../domain/transferGap';
import { useTranslation } from '../../i18n';
import { formatMonthDay } from '../../shared/lib/dateFormat';

/**
 * 실험실 "이동 예약 확인" (2026-12-15): 숙소 도시가 바뀌는데 이동 예약이 없는 날 한 줄 + [괜찮아요].
 * 예약 탭 위에는 날짜까지, 일정 그날 칸에는 도시만
 */
export function TransferGapLine({
  tripId,
  gap,
  withDate = false,
}: {
  tripId: string;
  gap: TransferGap;
  withDate?: boolean;
}) {
  const { t } = useTranslation();
  return (
    <div className="flex items-center gap-2 rounded-btn bg-warning/10 py-1 pr-1 pl-3 text-caption text-fg-sub">
      <ArrowRightLeft aria-hidden="true" className="size-4 shrink-0 text-warning" />
      <span className="min-w-0 flex-1 break-words whitespace-pre-line">
        {withDate
          ? t('lab3.transferGap.textDate', {
              date: formatMonthDay(gap.date),
              from: gap.from,
              to: gap.to,
            })
          : t('lab3.transferGap.text', { from: gap.from, to: gap.to })}
      </span>
      <button
        type="button"
        onClick={() => dismissTransferGap(tripId, gap.date)}
        className="min-h-10 shrink-0 rounded-btn px-3 text-caption font-semibold text-primary active:bg-bg-subtle"
      >
        {t('lab3.transferGap.ok')}
      </button>
    </div>
  );
}
