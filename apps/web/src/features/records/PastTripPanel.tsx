import { nightsBetween, type Trip } from '@trippocket/shared';
import { CalendarDays } from 'lucide-react';
import { useNavigate } from 'react-router';
import { useTripsData } from '../../data/hooks';
import { travelStats } from '../../domain/tripStats';
import { useTranslation } from '../../i18n';
import { Button } from '../../shared/ui';
import { RouteReplay } from './RouteReplay';
import { TripCardSaveButton } from './TripCardSaveButton';
import { TripDayNotes } from './TripDayNotes';
import { TripPhotoStrip } from './TripPhotoStrip';
import { TripVisitLine } from './TripVisitLine';

/**
 * 다녀온 여행 카드를 펼치면 보이는 그 여행의 기록 (2026-12-23 사용자 요청):
 * 요약 한 줄·요약 카드 저장·일정 보기, 경로 다시 보기, 하루 한 줄, 방문 기록, 사진
 */
export function PastTripPanel({ trip }: { trip: Trip }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const data = useTripsData([trip.id]);
  const days = nightsBetween(trip.startDate, trip.endDate) + 1;
  const s = data ? travelStats([trip], data.items, data.bookings) : null;
  return (
    <div className="flex flex-col gap-4 border-t border-line px-3 pt-3 pb-4">
      <p className="tabular text-body-2 text-fg-sub">
        {s
          ? t('pastTrip.facts', {
              days,
              places: s.places,
              km: Math.round(s.walkKm + s.transitKm),
            })
          : ' '}
      </p>
      <div className="flex flex-wrap gap-2">
        <Button
          variant="secondary"
          size="sm"
          onClick={() => void navigate(`/trips/${trip.id}/plan`)}
          leading={<CalendarDays aria-hidden="true" className="size-4" />}
        >
          {t('pastTrip.plan')}
        </Button>
        <TripCardSaveButton trip={trip} />
      </div>
      <RouteReplay trip={trip} />
      <TripDayNotes trip={trip} />
      <TripVisitLine trip={trip} />
      <TripPhotoStrip trip={trip} />
    </div>
  );
}
