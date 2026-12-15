import type { Booking, LocalDate, Trip } from '@trippocket/shared';
import { useLiveQuery } from 'dexie-react-hooks';
import { useState } from 'react';
import { useLab } from '../../data/labsStore';
import { settingsRepo } from '../../data/repositories/settingsRepo';
import { transitCardsFor } from '../../data/transitCards';
import { landingFlight, LANDING_STEPS, type LandingStep } from '../../domain/landingFirstHour';
import { arrivalRouteHref, arrivalToStay } from '../../domain/localInfo';
import { TransitCardList } from '../common/TransitCardList';
import { LandingStepsCard, type LandingAction } from './LandingStepsCard';
import type { TravelTabId } from './travelTabs';

/** 체크한 단계 — 여행마다 이 기기에만 (동기화 안 함) */
const keyOf = (tripId: string) => `landingFirstHour:${tripId}`;

/**
 * 실험실 "도착 첫 한 시간" (2026-12-15): 해외 가는 편이 내린 날 여행 모드 맨 위 카드.
 * 입국 → 필수 항목 탭, 유심·eSIM → 체크리스트 탭, 교통카드 → 나라 교통카드, 숙소 가는 길 → 공항 → 숙소 길찾기
 */
export function LandingFirstHour({
  trip,
  bookings,
  today,
  now,
  onTab,
  onStay,
}: {
  trip: Trip;
  bookings: readonly Booking[];
  today: LocalDate;
  now: string;
  onTab: (id: TravelTabId) => void;
  /** 공항 → 숙소 경로를 모를 때: 여행 모드 "숙소로 길찾기" */
  onStay: () => void;
}) {
  const on = useLab('landingFirstHour');
  const flight = on ? landingFlight(trip, bookings, today, now) : null;
  const key = keyOf(trip.id);
  const saved = useLiveQuery(
    () => (flight ? settingsRepo.get<LandingStep[]>(key, []) : []),
    [key, !!flight],
  );
  const [unfold, setUnfold] = useState(false);
  const [cardsOpen, setCardsOpen] = useState(false);
  if (!flight || !saved) return null;

  const done = new Set(saved);
  const toggle = (s: LandingStep) => {
    const next = done.has(s) ? saved.filter((x) => x !== s) : [...saved, s];
    if (next.length === LANDING_STEPS.length) setUnfold(false);
    void settingsRepo.set(key, next);
  };
  const country = trip.destinations.find(
    (d) => d.countryCode && d.countryCode !== 'KR',
  )?.countryCode;
  const hasCards = !!country && transitCardsFor(country).length > 0;
  const route = arrivalToStay(bookings);
  const actions: Partial<Record<LandingStep, LandingAction>> = {
    entry: { onClick: () => onTab('essentials') },
    sim: { onClick: () => onTab('checklist') },
    stay: route ? { href: arrivalRouteHref(route) } : { onClick: onStay },
  };
  if (hasCards) actions.transit = { onClick: () => setCardsOpen((v) => !v) };

  return (
    <LandingStepsCard
      done={done}
      onToggle={toggle}
      actions={actions}
      extra={{ transit: cardsOpen && country ? <TransitCardList country={country} /> : null }}
      folded={done.size === LANDING_STEPS.length && !unfold}
      onUnfold={() => setUnfold(true)}
    />
  );
}
