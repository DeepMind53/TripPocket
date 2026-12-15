import type { ItineraryItem } from '@trippocket/shared';
import { CalendarX2 } from 'lucide-react';
import { useTranslation } from '../../../i18n';
import { ItemRow } from '../../itinerary/ItemRow';

/** 실험실 closedDayCheck [샘플] — 월요일 일정의 미술관 줄에 붙는 표시와 상세 한 줄 (네트워크 없음) */
export function ClosedDayCheckSample() {
  const { t } = useTranslation();
  const item: ItineraryItem = {
    id: 'sample-closed',
    tripId: 'sample',
    createdAt: '2026-12-15T00:00:00.000Z',
    updatedAt: '2026-12-15T00:00:00.000Z',
    date: '2026-12-21',
    order: 'a0',
    kind: 'place',
    title: t('lab3.closedDayCheck.sampleName'),
    startTime: '10:00',
    place: { address: t('lab3.closedDayCheck.sampleAddress') },
  };
  return (
    <div className="flex flex-col gap-2">
      <ol className="flex flex-col">
        <ItemRow item={item} n={1} dayIndex={0} now={false} closed onOpen={() => undefined} />
      </ol>
      <div className="flex flex-col gap-0.5 rounded-btn bg-warning/10 px-3 py-2 text-caption">
        <span className="flex items-center gap-1.5 text-fg-sub">
          <CalendarX2 aria-hidden="true" className="size-4 shrink-0 text-warning" />
          {t('lab3.closedDayCheck.weekday', { day: t('lab3.closedDayCheck.sampleDay') })}
        </span>
        <span className="text-micro whitespace-pre-line text-fg-muted">
          {t('lab3.closedDayCheck.source')}
        </span>
      </div>
    </div>
  );
}
