import type { Booking, LocalDate } from '@trippocket/shared';
import { BedDouble } from 'lucide-react';
import { useState } from 'react';
import { useTripBookings } from '../../data/hooks';
import { lodgingsOfDay } from '../../domain/lodging';
import { useTranslation } from '../../i18n';

/**
 * 일정 추가에서 "이날 숙소" (2026-12-03 사용자 요청 — 숙소는 자주 넣으니 빠르게):
 * 그날 숙소(아침에 나오는 곳·오늘 밤 묵는 곳)가 하나면 누르자마자 채우고, 여럿이면 목록에서 고른다.
 * 저장한 장소에서 고르기 옆 줄에 붙는다 (목록은 그 줄 아래 한 줄 전체)
 */
export function LodgingPick({
  tripId,
  date,
  onPick,
}: {
  tripId: string;
  date: LocalDate;
  onPick: (lodging: Booking) => void;
}) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const lodgings = lodgingsOfDay(useTripBookings(tripId) ?? [], date);
  if (lodgings.length === 0) return null;
  const only = lodgings.length === 1 ? lodgings[0] : undefined;
  return (
    <>
      <button
        type="button"
        {...(only ? {} : { 'aria-expanded': open })}
        onClick={() => (only ? onPick(only) : setOpen(!open))}
        className="flex h-10 items-center gap-1.5 rounded-full border border-line px-3 text-caption font-medium text-fg-sub"
      >
        <BedDouble aria-hidden="true" className="size-4" />
        {t('lodgingPick.button')}
        {!only && ` · ${lodgings.length}`}
      </button>
      {open && !only && (
        <ul
          aria-label={t('lodgingPick.button')}
          className="flex basis-full flex-col divide-y divide-line rounded-card border border-line"
        >
          {lodgings.map((b) => (
            <li key={b.id}>
              <button
                type="button"
                onClick={() => {
                  onPick(b);
                  setOpen(false);
                }}
                className="flex min-h-11 w-full flex-col justify-center px-3 py-1.5 text-left"
              >
                <span className="truncate text-body-2 font-medium">{b.title}</span>
                {b.details?.address && (
                  <span className="truncate text-caption text-fg-muted">{b.details.address}</span>
                )}
              </button>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
