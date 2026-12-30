import {
  dayNumberOf,
  getTripStatus,
  todayIn,
  type SavedPlace,
  type Trip,
} from '@trippocket/shared';
import { useNavigate } from 'react-router';
import { useTrips } from '../../data/hooks';
import { itemRepo } from '../../data/repositories/itemRepo';
import { canEditTrip } from '../../data/tripRoles';
import { nextStop } from '../../domain/dayTools';
import { useTranslation } from '../../i18n';
import { timeIn } from '../../shared/hooks/useMinuteClock';
import { runWithToast } from '../../shared/lib/runWithToast';
import { BottomSheet, snackbar, toast } from '../../shared/ui';

/**
 * 저장한 장소를 일정에 넣기 (실험실 "저장 장소 일정에 넣기", docs/35 B14).
 * 그 나라로 가는 안 끝난 여행만. 여행 중이면 "오늘"(지금 다음 일정 앞), 아니면 가고 싶은 곳(날짜 미정)
 */
export function SavedToPlanSheet({ place, onClose }: { place: SavedPlace; onClose: () => void }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const trips = (useTrips() ?? [])
    .filter(
      (tr) =>
        (!place.countryCode || tr.destinations.some((d) => d.countryCode === place.countryCode)) &&
        getTripStatus(tr.startDate, tr.endDate, todayIn(tr.timezone)) !== 'past' &&
        canEditTrip(tr.id),
    )
    .sort((a, b) => a.startDate.localeCompare(b.startDate));

  async function put(trip: Trip, today: boolean) {
    const date = today ? todayIn(trip.timezone) : null;
    const day = date
      ? await itemRepo.listByDay(trip.id, date)
      : await itemRepo.listByDay(trip.id, null);
    if (day.some((i) => i.title === place.name || i.place?.name === place.name)) {
      toast(t('savedToPlan.dup'));
      return;
    }
    const item = await itemRepo.create({
      tripId: trip.id,
      date,
      kind: place.kind,
      title: place.name,
      place: {
        name: place.name,
        ...(place.address ? { address: place.address } : {}),
        ...(place.coords ? { coords: place.coords } : {}),
        ...(place.coordsSource ? { coordsSource: place.coordsSource } : {}),
        ...(place.coordsFetchedAt ? { coordsFetchedAt: place.coordsFetchedAt } : {}),
        ...(place.googlePlaceId ? { googlePlaceId: place.googlePlaceId } : {}),
        ...(place.naverPlaceUrl ? { naverPlaceUrl: place.naverPlaceUrl } : {}),
      },
      ...(place.memo ? { memo: place.memo } : {}),
    });
    // 오늘이면 지금 다음 일정 앞에
    if (date) {
      const next = nextStop(day, timeIn(trip.timezone, new Date()) ?? '00:00');
      const at = next ? day.findIndex((i) => i.id === next.id) : -1;
      if (at >= 0) await itemRepo.move(item.id, date, at);
    }
    const n = date ? dayNumberOf(trip.startDate, trip.endDate, date) : null;
    onClose();
    snackbar(
      t('savedToPlan.added', {
        day: n ? t('plan.dayN', { n }) : t('savedToPlan.wish'),
      }),
      {
        label: t('savedToPlan.view'),
        onAction: () => void navigate(`/trips/${trip.id}/plan?day=${n ?? 'wish'}`),
      },
    );
  }

  return (
    <BottomSheet
      open
      onOpenChange={(o) => !o && onClose()}
      title={t('savedToPlan.title')}
      description={place.name}
      autoFocusInput={false}
    >
      <ul className="flex flex-col gap-3 pb-2">
        {trips.map((trip) => {
          const ongoing =
            getTripStatus(trip.startDate, trip.endDate, todayIn(trip.timezone)) === 'ongoing';
          const n = ongoing
            ? dayNumberOf(trip.startDate, trip.endDate, todayIn(trip.timezone))
            : null;
          return (
            <li key={trip.id} className="flex flex-col gap-1.5">
              <span className="text-caption font-medium text-fg-muted">{trip.title}</span>
              <div className="flex flex-wrap gap-2">
                {n && (
                  <button
                    type="button"
                    onClick={() => void runWithToast(() => put(trip, true), t('common.failed'))}
                    className="h-10 rounded-btn bg-primary px-4 text-body-2 font-semibold text-on-primary"
                  >
                    {t('savedToPlan.today', { n })}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => void runWithToast(() => put(trip, false), t('common.failed'))}
                  className="h-10 rounded-btn border border-line px-4 text-body-2"
                >
                  {t('savedToPlan.wish')}
                </button>
              </div>
            </li>
          );
        })}
      </ul>
    </BottomSheet>
  );
}
