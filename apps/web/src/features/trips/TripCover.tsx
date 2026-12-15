import type { Trip } from '@trippocket/shared';
import { parseConcepts } from '../../domain/tripCover';
import TripCoverArt from './TripCoverArt';

/** 여행 카드 표지 (실험실 tripCover): 그 여행의 이모지·컨셉으로 TripCoverArt를 채운다. 여행 카드가 지연 로딩 */
export default function TripCover({ trip }: { trip: Trip }) {
  return (
    <TripCoverArt emoji={trip.cover.emoji ?? '🧳'} concepts={parseConcepts(trip.cover.mark)} />
  );
}
