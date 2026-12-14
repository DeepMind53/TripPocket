import type { Booking } from '@trippocket/shared';
import { ExternalLink } from 'lucide-react';
import { checkinHoursLeft, checkinQuery } from '../../domain/checkinOpen';
import { useLab } from '../../data/labsStore';
import { useTranslation } from '../../i18n';
import { useMinuteClock } from '../../shared/hooks/useMinuteClock';

/**
 * 실험실 "온라인 체크인 열림" (2026-12-14): 항공편 출발 24시간 안이면 예약 카드에 한 줄.
 * 검색은 누를 때만 (구글에 편명 또는 예약 이름만)
 */
export function CheckinOpenLine({ booking }: { booking: Booking }) {
  const { t } = useTranslation();
  const on = useLab('checkinOpen');
  const now = useMinuteClock(on && booking.kind === 'flight');
  if (!on) return null;
  const hours = checkinHoursLeft(booking, now.getTime());
  if (hours === null) return null;
  const q = checkinQuery(booking, t('labPrep.checkinQuery'));
  return (
    <div className="flex flex-col gap-0.5 border-t border-dashed border-line px-4 py-2 text-caption">
      <span className="font-medium text-fg">{t('labPrep.checkinOpen')}</span>
      <span className="flex items-center justify-between gap-2 text-fg-muted">
        <span className="tabular">{t('labPrep.checkinLeft', { h: hours })}</span>
        <a
          href={`https://www.google.com/search?q=${encodeURIComponent(q)}`}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex min-h-11 items-center gap-1 font-medium text-primary"
        >
          {t('labPrep.checkinSearch')}
          <ExternalLink aria-hidden="true" className="size-3.5" />
        </a>
      </span>
    </div>
  );
}
