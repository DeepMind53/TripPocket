import type { ItineraryItem } from '@trippocket/shared';
import { TriangleAlert } from 'lucide-react';
import type { BookingDrift } from '../../domain/bookingDrift';
import { itemRepo } from '../../data/repositories/itemRepo';
import { useTranslation } from '../../i18n';
import { useTimeText } from '../../shared/hooks/useTimeText';
import { formatMonthDay } from '../../shared/lib/dateFormat';
import { runWithToast } from '../../shared/lib/runWithToast';
import { toast } from '../../shared/ui';

/** 연결한 예약과 일정 시각이 다를 때 일정 줄 밑 한 줄 (실험실 "예약 시각 맞추기", docs/35 B5) */
export function DriftNote({
  item,
  drift,
  canEdit,
}: {
  item: ItineraryItem;
  drift: BookingDrift;
  canEdit: boolean;
}) {
  const { t } = useTranslation();
  const { time } = useTimeText();
  const at = drift.time ? (time(drift.time) ?? drift.time) : '';
  const text = drift.dateDiffers
    ? at
      ? t('drift.dateTime', { date: formatMonthDay(drift.date), time: at })
      : t('drift.date', { date: formatMonthDay(drift.date) })
    : t('drift.time', { time: at });
  const fix = () =>
    void runWithToast(async () => {
      // 다른 날이면 그날 맨 끝으로 옮기고 시각을 맞춘다 (이름·장소·메모는 그대로)
      if (drift.dateDiffers) await itemRepo.move(item.id, drift.date, Number.MAX_SAFE_INTEGER);
      await itemRepo.update(item.id, { startTime: drift.time ?? item.startTime });
      toast(t('drift.fixed'));
    }, t('common.failed'));
  const keep = () =>
    void runWithToast(
      () => itemRepo.update(item.id, { bookingDriftOk: drift.sig }),
      t('common.failed'),
    );
  return (
    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 pl-12 text-caption">
      <span className="flex items-center gap-1 font-medium text-warning">
        <TriangleAlert aria-hidden="true" className="size-3.5 shrink-0" />
        {text}
      </span>
      {canEdit && (
        <>
          <button type="button" onClick={fix} className="min-h-8 font-semibold text-primary">
            {t('drift.fix')}
          </button>
          <button type="button" onClick={keep} className="min-h-8 text-fg-muted">
            {t('drift.keep')}
          </button>
        </>
      )}
    </div>
  );
}
