import { BookOpen, ChevronRight } from 'lucide-react';
import { getTripStatus, nightsBetween, todayIn } from '@trippocket/shared';
import { Link } from 'react-router';
import { useTrips } from '../../data/hooks';
import { useTranslation } from '../../i18n';
import { EmptyState, TopBar } from '../../shared/ui';
import { CountryGrid } from './CountryGrid';
import { TripList } from '../trips/TripList';
import { TravelReview } from './TravelReview';
import { RouteReplay } from './RouteReplay';
import { VisitSummary } from './VisitSummary';
import { DayNoteLog } from './DayNoteLog';
import { TripCardSave } from './TripCardSave';
import { recapTrip } from './recapTrip';
import { TripRecapCard } from './TripRecapCard';
import { PhotoAlbum } from './PhotoAlbum';

/**
 * 기록 탭 (2026-10-24 사용자 선택): 다녀온 여행 모음 + 나의 여행 통계(여행 횟수·여행한 날·가 본 나라).
 * 기기 DB의 여행만으로 계산 (서버 호출 없음)
 */
export function RecordsPage() {
  const { t } = useTranslation();
  const recap = recapTrip(useTrips() ?? []);
  const trips = useTrips();
  const past = (trips ?? []).filter(
    (tr) => getTripStatus(tr.startDate, tr.endDate, todayIn(tr.timezone)) === 'past',
  );
  const days = past.reduce((sum, tr) => sum + nightsBetween(tr.startDate, tr.endDate) + 1, 0);
  // 나라별 다녀온 횟수 — 많이 간 나라 먼저
  const countryTrips = new Map<string, number>();
  for (const tr of past)
    for (const c of new Set(tr.destinations.flatMap((d) => (d.countryCode ? [d.countryCode] : []))))
      countryTrips.set(c, (countryTrips.get(c) ?? 0) + 1);
  const countries = [...countryTrips.keys()];

  // 다녀온 여행이 없으면 0만 있는 숫자 카드·방문 줄을 숨기고 빈 화면 안내 하나만 (docs/31 U9)
  const none = !!trips && past.length === 0;

  return (
    <>
      <TopBar title={t('records.title')} />
      <div className="flex flex-col gap-6 px-5 pt-2">
        {/* 실험실 "여행 회고 카드" (docs/35 B13) */}
        {recap && <TripRecapCard trip={recap} />}
        {!none && (
          <section
            aria-label={t('records.stats')}
            className="flex flex-col gap-4 rounded-card border border-line bg-surface p-4"
          >
            <h2 className="text-body-1 font-semibold">{t('records.stats')}</h2>
            <div className="grid grid-cols-3 gap-3">
              <Stat label={t('records.trips')} value={t('records.tripsN', { n: past.length })} />
              <Stat label={t('records.days')} value={t('records.daysN', { n: days })} />
              <Stat
                label={t('records.countries')}
                value={t('records.countriesN', { n: countries.length })}
              />
            </div>
            {countries.length > 0 && <CountryGrid codes={countries} counts={countryTrips} />}
          </section>
        )}

        <TravelReview pastTrips={past} />
        <VisitSummary trips={trips ?? []} hideEmpty={none} />
        <DayNoteLog trips={trips ?? []} />
        <TripCardSave pastTrips={past} />
        {/* 실험실 "여행 경로 다시 보기" (2026-12-22) */}
        <RouteReplay pastTrips={past} />
        <PhotoAlbum />

        <section aria-label={t('records.pastTitle')} className="flex flex-col gap-2">
          <h2 className="text-body-1 font-semibold">{t('records.pastTitle')}</h2>
          {trips && past.length === 0 ? (
            <EmptyState
              icon={BookOpen}
              title={t('records.empty')}
              description={t('records.emptyDesc')}
            />
          ) : null}
        </section>
      </div>
      {past.length > 0 && <TripList only="past" />}
      {/* 다른 글자 버튼처럼 파란 글자 + 화살표 (docs/31 N4) */}
      <Link
        to="/trips"
        className="mx-auto mt-4 flex w-fit items-center gap-0.5 py-2 text-body-2 font-semibold text-primary"
      >
        {t('records.allTrips')}
        <ChevronRight aria-hidden="true" className="size-4" />
      </Link>
    </>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex min-w-0 flex-col gap-1">
      <span className="tabular text-title-1">{value}</span>
      <span className="text-caption text-fg-sub">{label}</span>
    </div>
  );
}
