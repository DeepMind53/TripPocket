import type { Booking } from '@trippocket/shared';
import { ChevronRight } from 'lucide-react';
import { useTranslation } from '../../i18n';
import { useTimeText } from '../common/useTimeText';
import { BookingKindIcon } from '../common/BookingKindIcon';

/**
 * 기존 일정에 연결한 투어·티켓 예약 (2026-12-01 사용자 요청 "사라지지 않고 연결된 일정 아래에, 그 장소의 예약임을 알기 쉽게").
 * 장소 카드 바로 밑, 제목 칸에 맞춰 들여 쓴 표 모양: 왼쪽 꺾인 선이 위 장소에서 이어지고
 * 예약 종류·시각·예약번호를 한 줄에. 누르면 예약 화면
 */
export function AttachedBooking({
  booking,
  stopTitle,
  onOpen,
}: {
  booking: Booking;
  /** 연결된 장소 이름 — 예약 이름이 같으면 한 번만 */
  stopTitle: string;
  onOpen: () => void;
}) {
  const { t } = useTranslation();
  const { time } = useTimeText();
  const at = time(booking.start.time);
  const title = booking.title.trim();
  return (
    // 번호 원 가운데(24px)에서 꺾여 제목 칸(48px)으로 — 카드 높이 가운데까지
    <div data-attached-booking="" className="ml-6 flex items-start">
      <span
        aria-hidden="true"
        className="-mt-1 h-7 w-6 shrink-0 rounded-bl-lg border-b-2 border-l-2 border-primary/50"
      />
      <button
        type="button"
        onClick={onOpen}
        // 반투명 유리 — 배경 그림이 흐리게 비친다 (2026-12-23 사용자 선택 6-A)
        aria-label={t('plan.openBooking', { title: title || stopTitle })}
        className="flex min-h-11 min-w-0 flex-1 items-center gap-2.5 rounded-btn border border-dashed border-primary/40 bg-primary-weak/65 px-3 py-2 text-left backdrop-blur-md active:opacity-80"
      >
        <span
          aria-hidden="true"
          className="grid size-6 shrink-0 place-items-center rounded-full bg-surface text-primary"
        >
          <BookingKindIcon booking={booking} className="size-3.5" />
        </span>
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="tabular truncate text-caption font-semibold text-primary">
            {t('plan.attachedBooking', { kind: t(`bookingKind.${booking.kind}`) })}
            {at && ` · ${at}`}
          </span>
          {title && title !== stopTitle.trim() && (
            <span className="truncate text-body-2">{title}</span>
          )}
          {booking.confirmationNo && (
            <span className="tabular truncate text-caption text-fg-sub">
              {t('bookings.confirmationNo')}{' '}
              <strong className="font-semibold text-fg">{booking.confirmationNo}</strong>
            </span>
          )}
        </span>
        <ChevronRight aria-hidden="true" className="size-4 shrink-0 text-primary" />
      </button>
    </div>
  );
}
