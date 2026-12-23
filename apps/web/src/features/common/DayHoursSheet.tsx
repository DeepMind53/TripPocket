import type { LocalDate } from '@trippocket/shared';
import { weatherLook } from '../../domain/weather';
import { useTranslation } from '../../i18n';
import { formatMonthDay } from '../../shared/lib/dateFormat';
import { BottomSheet, WeatherIcon } from '../../shared/ui';
import type { DayAir } from '../../domain/air';
import { hourFlags } from '../../domain/weatherFlags';
import { WeatherFlagChip } from './WeatherFlagChip';

type Hours = { code: number[]; temp: number[]; wind?: number[] | undefined };

/**
 * 그날 시간대별 날씨 시트 — 날씨 정보 화면의 날짜(2026-11-04)와 일정 화면 일차 머리 날씨(2026-12-03)가 같이 쓴다
 */
export function DayHoursSheet({
  date,
  hours,
  open,
  onOpenChange,
  itemsAt,
  air,
  typhoon = false,
}: {
  date: LocalDate | null | undefined;
  hours: Hours | undefined;
  /** 그날 시간대별 미세먼지·자외선 — 특이사항 표시 (2026-12-23) */
  air?: DayAir | undefined;
  /** 그날 태풍 영향 (날씨 정보 화면의 특보) */
  typhoon?: boolean;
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
      {hours && <HourList hours={hours} itemsAt={itemsAt} air={air} typhoon={typhoon} />}
    </BottomSheet>
  );
}

/** 그날 시간대별 날씨 (0~23시, 지금 시각 이후 먼저 보이게 하지는 않고 하루 전체) */
function HourList({
  hours,
  itemsAt,
  air,
  typhoon,
}: {
  hours: Hours;
  itemsAt: ReadonlyMap<number, string[]> | undefined;
  air: DayAir | undefined;
  typhoon: boolean;
}) {
  const { t } = useTranslation();
  return (
    <ul aria-label={t('weatherPage.hoursList')} className="flex flex-col divide-y divide-line pb-2">
      {hours.code.map((code, h) => {
        const temp = hours.temp[h];
        if (code === undefined || temp === undefined) return null;
        const look = weatherLook(code);
        // 날씨 글자 바로 오른쪽에 그 시각 특이사항 (미세먼지·강풍·태풍 등, 2026-12-23 사용자 요청)
        const flags = hourFlags({ max: temp, hours, air }, h, typhoon);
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
              <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                <span className="whitespace-nowrap">{look.label}</span>
                {flags.map((f) => (
                  <WeatherFlagChip key={f.key} flag={f} />
                ))}
              </span>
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
