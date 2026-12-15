import { ArrowRightLeft } from 'lucide-react';
import { useTranslation } from '../../../i18n';

/** 실험실 transferGap [샘플] — 오사카 → 교토 옮기는 날 이동 예약이 없을 때 (누르지 않는 그림) */
export function TransferGapSample() {
  const { t } = useTranslation();
  return (
    <div className="flex items-center gap-2 rounded-btn bg-warning/10 py-1 pr-1 pl-3 text-caption text-fg-sub">
      <ArrowRightLeft aria-hidden="true" className="size-4 shrink-0 text-warning" />
      <span className="min-w-0 flex-1 break-words whitespace-pre-line">
        {t('lab3.transferGap.textDate', {
          date: t('lab3.transferGap.sampleDate'),
          from: t('lab3.transferGap.sampleFrom'),
          to: t('lab3.transferGap.sampleTo'),
        })}
      </span>
      <span className="grid min-h-10 shrink-0 place-items-center px-3 font-semibold text-primary">
        {t('lab3.transferGap.ok')}
      </span>
    </div>
  );
}
