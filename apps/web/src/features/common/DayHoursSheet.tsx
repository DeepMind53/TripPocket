import type { LocalDate } from '@trippocket/shared';
import { weatherLook } from '../../domain/weather';
import { useTranslation } from '../../i18n';
import { formatMonthDay } from '../../shared/lib/dateFormat';
import { BottomSheet, WeatherIcon } from '../../shared/ui';

type Hours = { code: number[]; temp: number[] };

/**
 * 그날 시간대별 날씨 시트 — 날씨 정보 화면의 날짜(2026-11-04)와 일정 화면 일차 머리 날씨(2026-12-03)가 같이 쓴다
 */
export function DayHoursSheet({
  date,
  hours,
  open,
  onOpenChange,
  itemsAt,
}: {
  date: LocalDate | null | undefined;
  hours: Hours | undefined;
  /** 비 오는 시간 줄에 그 시간 일정 이름 (실험실 "비 오는 시간 일정", docs/35 B18) */
  itemsAt?: ReadonlyMap<number, string[]> | undefined;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { t } = useTranslation();
  return (
    <BottomSheet
      open={open && !!date}
      onOpenChange={onOpenChange}
      title={date ? t('weatherPage.hoursTitle', { date: formatMonthDay(date) }) : ''}
      autoFocusInput={false}
    >
      {hours && <HourList hours={hours} itemsAt={itemsAt} />}
    </BottomSheet>
  );
}

/** 그날 시간대별 날씨 (0~23시, 지금 시각 이후 먼저 보이게 하지는 않고 하루 전체) */
function HourList({
  hours,
  itemsAt,
}: {
  hours: Hours;
  itemsAt: ReadonlyMap<number, string[]> | undefined;
}) {
  const { t } = useTranslation();
  return (
    <ul aria-label={t('weatherPage.hoursList')} className="flex flex-col divide-y divide-line pb-2">
      {hours.code.map((code, h) => {
        const temp = hours.temp[h];
        if (code === undefined || temp === undefined) return null;
        const look = weatherLook(code);
        const wet =
          look.kind === 'rain' ||
          look.kind === 'drizzle' ||
          look.kind === 'storm' ||
          look.kind === 'snow';
        return (
          <li
            key={h}
            className={`flex min-h-11 items-center gap-3 px-1 ${wet ? 'bg-primary-weak/40' : ''}`}
          >
            <span className="tabular w-12 shrink-0 text-caption font-medium text-fg-sub">
              {t('weatherPage.hour', { h })}
            </span>
            <WeatherIcon kind={look.kind} className="size-6 shrink-0" />
            <span className="min-w-0 flex-1 text-body-2">
              {look.label}
              {wet && itemsAt?.get(h) && (
                <span className="block truncate text-caption text-primary">
                  {itemsAt.get(h)!.join(', ')}
                </span>
              )}
            </span>
            <span className="tabular text-body-2 font-semibold">{Math.round(temp)}°</span>
          </li>
        );
      })}
    </ul>
  );
}
