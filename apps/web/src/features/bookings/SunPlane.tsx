import type { Booking } from '@trippocket/shared';
import { MoonStar, Plane, Star, Sun } from 'lucide-react';
import { sunSideOf } from '../../domain/sunSide';
import { useTranslation } from '../../i18n';

/**
 * 탑승권 가운데 비행기 + 해 위치 (2026-12-28 사용자 요청). 비행기는 도착지(화면 오른쪽)를 보므로
 * 진행 방향 왼쪽 창가 = 비행기 위, 오른쪽 창가 = 아래. 내내 밤이면 달과 별, 가다가 해가 지거나 뜨면 맞은편에 달.
 * 위아래 칸 높이를 같게 두어 비행기는 늘 점선 위에 있다
 */
export function SunPlane({ booking }: { booking: Booking }) {
  const { t } = useTranslation();
  const s = sunSideOf(booking);
  const plane = <Plane aria-hidden="true" className="size-4 rotate-45 text-fg-muted" />;
  if (!s || (!s.side && s.ahead)) return plane;
  const row = 'flex h-4 items-center gap-0.5 text-micro whitespace-nowrap text-fg-sub';
  const sun = s.side && (
    <span className={row}>
      <Sun aria-hidden="true" className="size-4 text-warning" />
      {t(`sunSide.${s.side}Seat`)}
    </span>
  );
  const night = (
    <span className={row}>
      <MoonStar aria-hidden="true" className="size-3.5 text-primary" />
      {!s.side && t('sunSide.nightFlight')}
    </span>
  );
  const other = s.event ? night : <span className={row} />;
  const stars = (
    <span className={row}>
      <Star aria-hidden="true" className="size-2.5 fill-warning text-warning" />
      <Star aria-hidden="true" className="mb-1.5 size-2 fill-warning text-warning" />
    </span>
  );
  return (
    <span data-sun={s.side ?? 'night'} className="flex shrink-0 flex-col items-center gap-1">
      {s.side === 'left' ? sun : s.side ? other : night}
      {plane}
      {s.side === 'right' ? sun : s.side ? other : stars}
    </span>
  );
}
