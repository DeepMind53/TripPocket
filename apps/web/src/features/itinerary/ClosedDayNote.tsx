import { weekday, type ItineraryItem } from '@trippocket/shared';
import { CalendarX2 } from 'lucide-react';
import { useLab } from '../../data/labsStore';
import { useTranslation } from '../../i18n';
import { closedKey, useClosedDayStore } from './useClosedDays';

const WEEKDAY = new Intl.DateTimeFormat('ko', { weekday: 'long', timeZone: 'UTC' });
/** 2026-01-04는 일요일 */
const dayName = (wd: number) => WEEKDAY.format(new Date(Date.UTC(2026, 0, 4 + wd)));

/**
 * 일정 상세 — 실험실 "쉬는 날 확인" (2026-12-15): 일정 칸에서 이미 확인한 결과만 보여 준다 (여기서 새로 묻지 않음).
 * 확신하지 않는 말투로, 출처와 함께
 */
export function ClosedDayNote({ item }: { item: Pick<ItineraryItem, 'id' | 'date'> }) {
  const { t } = useTranslation();
  const on = useLab('closedDayCheck');
  const reason = useClosedDayStore((s) =>
    on && item.date ? s[closedKey(item.id, item.date)] : undefined,
  );
  if (!reason || !item.date) return null;
  return (
    <div className="flex flex-col gap-0.5 rounded-btn bg-warning/10 px-3 py-2 text-caption">
      <span className="flex items-center gap-1.5 text-fg-sub">
        <CalendarX2 aria-hidden="true" className="size-4 shrink-0 text-warning" />
        {reason === 'holiday'
          ? t('lab3.closedDayCheck.holiday')
          : t('lab3.closedDayCheck.weekday', { day: dayName(weekday(item.date)) })}
      </span>
      <span className="text-micro whitespace-pre-line text-fg-muted">
        {t('lab3.closedDayCheck.source')}
      </span>
    </div>
  );
}
