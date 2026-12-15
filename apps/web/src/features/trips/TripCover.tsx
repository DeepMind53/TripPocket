import { todayIn, type Trip } from '@trippocket/shared';
import { parseConcepts, tripRing } from '../../domain/tripCover';
import TripCoverArt from './TripCoverArt';

/** 여행 카드 표지 (실험실 tripCover): 그 여행의 이모지·컨셉·날짜로 TripCoverArt를 채운다. 여행 카드가 지연 로딩 */
export default function TripCover({ trip, onColor = false }: { trip: Trip; onColor?: boolean }) {
  return (
    <TripCoverArt
      emoji={trip.cover.emoji ?? '🧳'}
      concepts={parseConcepts(trip.cover.mark)}
      ring={tripRing(trip, todayIn(trip.timezone))}
      color={trip.cover.color ?? '#2F6BFF'}
      onColor={onColor}
    />
  );
}
