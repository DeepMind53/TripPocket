import { todayIn } from '@trippocket/shared';
import { InlineIcon } from '../../shared/ui/InlineIcon';
import {
  CalendarDays,
  Compass,
  Ellipsis,
  Eye,
  ListChecks,
  Search,
  Ticket,
  Users,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { prefetchPhraseAudio } from '../../data/phraseAudioCache';
import { useTranslation } from '../../i18n';
import { Link, Outlet, useParams } from 'react-router';
import { useTrip } from '../../data/hooks';
import { useCanEdit, useMemberCount } from '../../data/tripRoles';
import { WeatherBackdrop } from '../../features/common/WeatherBackdrop';
import { QuickMenuButton } from '../../features/common/QuickMenu';
import { SyncStatusIcon } from '../../features/common/SyncStatusIcon';
import { TripMenuSheet } from '../../features/trips/TripMenuSheet';
import { useRouteSheet } from '../../shared/hooks/useRouteSheet';
import { useBottomInset } from '../../shared/hooks/useBottomInset';
import { formatPeriod, formatTripBadge } from '../../shared/lib/dateFormat';
import { EmptyState, IconButton, TabBar, TopBar } from '../../shared/ui';
import { TAB_BAR_HEIGHT } from './AppShell';

// ⋯ 메뉴와 그 안 공유·검색 시트 (멤버 수 버튼도 같은 공유 시트를 연다)
const TRIP_MENU = {
  menu: 'trip-menu',
  share: 'trip-share',
  invite: 'trip-invite',
  search: 'trip-search',
};

/**
 * 여행 상세: 앱 탭 대신 여행 전용 탭 4개 (docs/11 §6)
 * 헤더: ← · 여행 제목 · ⋯ (⚡ 빠른 메뉴는 플로팅 버튼)
 */
export function TripLayout() {
  const { t } = useTranslation();
  const { tripId = '' } = useParams();
  const trip = useTrip(tripId);
  const canEdit = useCanEdit(tripId);
  const members = useMemberCount(tripId);
  const [, setMenuOpen] = useRouteSheet(TRIP_MENU.menu);
  // 머리의 인원 버튼 → 초대·멤버 (2026-12-15 공유에서 나눔)
  const [, setShareOpen] = useRouteSheet(TRIP_MENU.invite);
  useBottomInset(trip ? TAB_BAR_HEIGHT : 0);
  // 여행 제목을 누르면 배경만 보기 ↔ 원래대로 (2026-12-16 사용자 요청, 홈 로고와 같음). 여행을 떠나면 원래대로
  // 켠 여행 id로 기억 — 다른 여행으로 가면 저절로 꺼진다
  const [backdropFor, setBackdropFor] = useState<string | null>(null);
  const backdropOnly = backdropFor === tripId;
  useEffect(() => {
    const root = document.documentElement;
    root.toggleAttribute('data-backdrop-only', backdropOnly);
    return () => root.removeAttribute('data-backdrop-only');
  }, [backdropOnly]);
  // 여행지 말 회화 음성을 한가할 때 미리 받아 둔다 (2026-11-26, 현지에서 인터넷 없이도 들리게)
  const countries = trip ? trip.destinations.map((d) => d.countryCode).join(',') : '';
  useEffect(() => {
    if (!countries) return;
    const idle = window.requestIdleCallback ?? ((cb: () => void) => window.setTimeout(cb, 3000));
    idle(() => void prefetchPhraseAudio(countries.split(',')));
  }, [countries]);

  if (trip === null) {
    return (
      <div className="mx-auto min-h-dvh max-w-[560px]">
        <TopBar title={t('trips.notFound')} backTo="/trips" />
        <EmptyState
          icon={Compass}
          title={t('trips.notFound')}
          description={t('trips.notFoundDesc')}
          action={
            <Link
              to="/trips"
              replace
              className="inline-flex h-11 items-center rounded-btn bg-primary px-4 font-semibold text-on-primary"
            >
              {t('trips.backToList')}
            </Link>
          }
        />
      </div>
    );
  }

  const base = `/trips/${encodeURIComponent(tripId)}`;

  return (
    <div className="mx-auto min-h-dvh max-w-[560px]">
      <TopBar
        title={trip ? `${trip.cover.emoji ?? ''} ${trip.title}`.trim() : ''}
        singleLine
        titleToggle={{
          label: t('header.backdropOnly'),
          pressed: backdropOnly,
          onToggle: () => setBackdropFor(backdropOnly ? null : tripId),
          hint: t('header.backdropBack'),
        }}
        {...(trip
          ? {
              subtitle: trip.undated
                ? t('undated.label')
                : `${formatPeriod(trip.startDate, trip.endDate)} · ${formatTripBadge(trip.startDate, trip.endDate, todayIn(trip.timezone))}`,
            }
          : {})}
        backTo="/"
        actions={
          <>
            <SyncStatusIcon />
            {/* 함께 쓰는 여행이면 멤버 수 — 누르면 공유·멤버 시트 (사용자 요청 2026-10-24) */}
            {members > 1 && (
              <button
                type="button"
                onClick={() => setShareOpen(true)}
                aria-label={t('share.membersCount', { n: members })}
                className="tabular flex h-9 shrink-0 items-center gap-1 rounded-full bg-primary-weak px-2.5 text-caption font-medium text-primary"
              >
                <Users aria-hidden="true" className="size-4" />
                {members}
              </button>
            )}
            <IconButton
              label={t('header.more')}
              icon={<Ellipsis />}
              onClick={() => setMenuOpen(true)}
            />
          </>
        }
      />
      {trip && !canEdit && (
        <p
          role="status"
          className="mx-5 mb-2 rounded-btn bg-bg-subtle px-3 py-2 text-caption text-fg-sub"
        >
          <InlineIcon icon={Eye} />
          {t('share.readOnly.banner')}
        </p>
      )}
      <main className="pb-[calc(56px+env(safe-area-inset-bottom)+88px)]">{trip && <Outlet />}</main>
      <WeatherBackdrop tripId={tripId} />
      {trip && <QuickMenuButton inTrip />}
      <TripMenuSheet trip={trip ?? null} keys={TRIP_MENU} />
      <TabBar
        viewTransition
        label={t('tripNav.label')}
        items={[
          { to: `${base}/plan`, label: t('tripNav.plan'), icon: CalendarDays },
          { to: `${base}/places`, label: t('tripNav.places'), icon: Search },
          { to: `${base}/bookings`, label: t('tripNav.bookings'), icon: Ticket },
          { to: `${base}/checklist`, label: t('tripNav.checklist'), icon: ListChecks },
        ]}
      />
    </div>
  );
}
