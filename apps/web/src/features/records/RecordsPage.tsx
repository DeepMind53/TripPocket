import { ChevronRight } from 'lucide-react';
import { getTripStatus, nightsBetween, todayIn } from '@trippocket/shared';
import { Link } from 'react-router';
import { useTrips } from '../../data/hooks';
import { useTranslation } from '../../i18n';
import { TopBar } from '../../shared/ui';
import { CountryGrid } from './CountryGrid';
import { TravelReview } from './TravelReview';
import { VisitSummary } from './VisitSummary';
import { recapTrip } from './recapTrip';
import { TripRecapCard } from './TripRecapCard';
import { PhotoAlbum } from './PhotoAlbum';
import { PastTrips } from './PastTrips';

/**
 * 기록 탭 (2026-10-24 사용자 선택): 다녀온 여행 모음 + 나의 여행 통계(여행 횟수·여행한 날·가 본 나라).
 * 2026-12-23 사용자 요청 순서: 통계 → 다녀온 여행(카드를 펼치면 그 여행의 요약 카드·경로 다시 보기·하루 한 줄·
 * 방문 기록·사진) → 여행 리뷰 → 방문 기록 → 사진 모아보기
 * 기기 DB의 여행만으로 계산 (서버 호출 없음)
 */
export function RecordsPage() {
  const { t } = useTranslation();
  const recap = recapTrip(useTrips() ?? []);
  const trips = useTrips();
  const past = (trips ?? []).filter(
    (tr) => getTripStatus(tr.startDate, tr.endDate, todayIn(tr.timezone)) === 'past',
  );
  // 여행 중인 여행도 다녀온 여행 목록에 (지금까지 기록으로, 2026-12-25 사용자 요청) — 통계·리뷰는 끝난 여행만
  const ongoing = (trips ?? []).filter(
    (tr) => getTripStatus(tr.startDate, tr.endDate, todayIn(tr.timezone)) === 'ongoing',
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

        <PastTrips pastTrips={[...ongoing, ...past]} loaded={!!trips} />
        <TravelReview pastTrips={past} />
        <VisitSummary trips={trips ?? []} hideEmpty={none} />
        <PhotoAlbum />
      </div>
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
