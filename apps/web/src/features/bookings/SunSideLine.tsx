import type { Booking } from '@trippocket/shared';
import { sunSideOf } from '../../domain/sunSide';
import { useTranslation } from '../../i18n';

/**
 * 실험실 "해 드는 창가" (sunSideSeat, 2026-12-22): 항공 예약 카드 [창가] 칸.
 * 해가 주로 드는 쪽과 비행 중 해돋이·노을 (기기 안 계산, domain/sunSide.ts)
 */
export function SunSideLine({ booking }: { booking: Booking }) {
  const { t } = useTranslation();
  const s = sunSideOf(booking);
  if (!s) return null;
  return (
    <p className="text-caption whitespace-pre-line text-fg-sub">
      {t(`sunSide.${s.side ?? (s.ahead ? 'ahead' : 'night')}`)}
      {s.event && `\n${t(`sunSide.${s.event}`)}`}
      {`\n`}
      <span className="text-fg-muted">{t('sunSide.note')}</span>
    </p>
  );
}
