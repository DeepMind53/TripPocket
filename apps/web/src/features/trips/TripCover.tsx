import { getTripStatus, todayIn, type Trip } from '@trippocket/shared';
import { useMemo } from 'react';
import { useTripItems } from '../../data/hooks';
import { cleanStamp, stampSuggestions } from '../../shared/lib/tripMark';
import { parseConcept, routeShape, stampDate, stampShape } from '../../domain/tripCover';
import TripCoverArt from './TripCoverArt';

/** 여행 카드 표지 (실험실 tripCover): 그 여행의 일정 좌표·날짜·표시로 TripCoverArt를 채운다. 여행 카드가 지연 로딩 */
export default function TripCover({ trip, onColor = false }: { trip: Trip; onColor?: boolean }) {
  const items = useTripItems(trip.id);
  const route = useMemo(
    () =>
      routeShape(
        (items ?? []).flatMap((i) => (i.date !== null && i.place?.coords ? [i.place.coords] : [])),
      ),
    [items],
  );
  const past =
    !trip.undated && getTripStatus(trip.startDate, trip.endDate, todayIn(trip.timezone)) === 'past';
  const first = trip.destinations[0];
  const text = stampSuggestions(trip.destinations)[0] ?? cleanStamp(first?.name ?? '');
  return (
    <TripCoverArt
      color={trip.cover.color ?? '#2F6BFF'}
      route={route}
      concept={parseConcept(trip.cover.mark)}
      emoji={trip.cover.emoji ?? '🧳'}
      stamp={
        past && text
          ? { text, date: stampDate(trip.startDate), shape: stampShape(first?.countryCode) }
          : null
      }
      onColor={onColor}
    />
  );
}
