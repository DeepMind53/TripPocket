import {
  dayNumberOf,
  getTripDays,
  getTripStatus,
  todayIn,
  type Coords,
  type LocalDate,
  type Trip,
} from '@trippocket/shared';
import { useNavigate } from 'react-router';
import { useTrips } from '../../data/hooks';
import { itemRepo } from '../../data/repositories/itemRepo';
import { canEditTrip } from '../../data/tripRoles';
import { useTranslation } from '../../i18n';
import { formatMonthDay } from '../../shared/lib/dateFormat';
import { runWithToast } from '../../shared/lib/runWithToast';
import { BottomSheet, snackbar, toast } from '../../shared/ui';

/** 넣을 축제·행사 — 아는 것만 채운다 */
export interface EventToAdd {
  title: string;
  from: LocalDate;
  until: LocalDate;
  address?: string | undefined;
  coords?: Coords | undefined;
  /** 기간·설명 (일정·저장 메모로) */
  memo: string;
  url?: string | undefined;
  countryCode: string;
  cityName: string;
}

/** 한 여행에서 고를 날짜 칩 수 — 기간이 긴 행사(1년 내내 등)도 시트가 넘치지 않게 */
const MAX_DAYS = 6;

/**
 * 도시 축제·행사 [+] (2026-12-17 사용자 요청): 여행 하나의 행사 기간과 겹치는 날 또는 가고 싶은 곳에
 * (저장 탭은 하트). 그 나라 여행이 아니어도 고를 수 있다 — 그 나라 여행을 먼저 보여 준다.
 * 이름·주소·좌표·기간·설명·공식 안내를 모두 채운다
 */
export function EventAddSheet({ event, onClose }: { event: EventToAdd; onClose: () => void }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const same = (tr: Trip) => tr.destinations.some((d) => d.countryCode === event.countryCode);
  const trips = (useTrips() ?? [])
    .filter(
      (tr) =>
        getTripStatus(tr.startDate, tr.endDate, todayIn(tr.timezone)) !== 'past' &&
        canEditTrip(tr.id),
    )
    .sort((a, b) => Number(same(b)) - Number(same(a)) || a.startDate.localeCompare(b.startDate));
  const place =
    event.address || event.coords
      ? {
          name: event.title,
          ...(event.address ? { address: event.address } : {}),
          ...(event.coords ? { coords: event.coords, coordsSource: 'user' as const } : {}),
        }
      : undefined;

  async function put(trip: Trip, date: LocalDate | null) {
    const day = await itemRepo.listByDay(trip.id, date);
    if (day.some((i) => i.title === event.title)) {
      toast(t('savedToPlan.dup'));
      return;
    }
    await itemRepo.create({
      tripId: trip.id,
      date,
      kind: 'activity',
      title: event.title,
      ...(place ? { place } : {}),
      ...(event.memo ? { memo: event.memo } : {}),
      ...(event.url ? { url: event.url } : {}),
    });
    const n = date ? dayNumberOf(trip.startDate, trip.endDate, date) : null;
    onClose();
    snackbar(t('savedToPlan.added', { day: n ? t('plan.dayN', { n }) : t('savedToPlan.wish') }), {
      label: t('savedToPlan.view'),
      onAction: () => void navigate(`/trips/${trip.id}/plan?day=${n ?? 'wish'}`),
    });
  }

  const chip = 'h-10 rounded-btn border border-line px-3 text-body-2';
  return (
    <BottomSheet
      open
      onOpenChange={(o) => !o && onClose()}
      title={t('savedToPlan.title')}
      description={event.title}
      autoFocusInput={false}
    >
      <div className="flex flex-col gap-4 pb-2">
        <ul className="flex flex-col gap-3">
          {trips.map((trip) => {
            // 행사 기간과 겹치는 여행 날
            const days = (trip.undated ? [] : getTripDays(trip.startDate, trip.endDate))
              .filter((d) => d >= event.from && d <= event.until)
              .slice(0, MAX_DAYS);
            return (
              <li key={trip.id} className="flex flex-col gap-1.5">
                <span className="text-caption font-medium text-fg-muted">{trip.title}</span>
                <div className="flex flex-wrap gap-2">
                  {days.map((d) => (
                    <button
                      key={d}
                      type="button"
                      onClick={() => void runWithToast(() => put(trip, d), t('common.failed'))}
                      className={`tabular ${chip}`}
                    >
                      {t('cityEvents.addDay', {
                        n: dayNumberOf(trip.startDate, trip.endDate, d) ?? 1,
                        date: formatMonthDay(d),
                      })}
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => void runWithToast(() => put(trip, null), t('common.failed'))}
                    className={chip}
                  >
                    {t('savedToPlan.wish')}
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
        {trips.length === 0 && <p className="text-caption text-fg-muted">{t('quickTab.noTrip')}</p>}
      </div>
    </BottomSheet>
  );
}
