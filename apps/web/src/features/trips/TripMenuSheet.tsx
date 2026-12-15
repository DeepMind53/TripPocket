import type { Trip } from '@trippocket/shared';
import { Compass, Printer, Search, Settings, Share2, UserPlus } from 'lucide-react';
import { lazy, Suspense } from 'react';
import { useNavigate } from 'react-router';
import { useSettings } from '../../data/settingsStore';
import { setTravelMode } from '../../data/travelModeStore';
import { useCanEdit } from '../../data/tripRoles';
import { useTranslation } from '../../i18n';
import { useRouteSheet } from '../../shared/hooks/useRouteSheet';
import { BottomSheet, Button } from '../../shared/ui';

const ShareSheet = lazy(async () => ({
  default: (await import('../share/ShareSheet')).ShareSheet,
}));
const TripSearchSheet = lazy(async () => ({
  default: (await import('./TripSearchSheet')).TripSearchSheet,
}));

/** 메뉴·공유·검색 시트의 히스토리 이름 (한 화면에 메뉴가 둘이면 서로 달라야 한다) */
export interface TripMenuKeys {
  menu: string;
  share: string;
  invite: string;
  search: string;
}

/**
 * 여행 ⋯ 메뉴 (2026-12-15 두 줄씩): 검색 · 여행 모드 / 초대 · 공유·내보내기 / 인쇄용 일정 · 여행 설정·삭제.
 * 복제·삭제는 여행 설정 화면 맨 아래.
 * 여행 안 머리 막대와 홈·목록 카드가 같은 메뉴를 쓴다 (사용자 요청 2026-12-03: 홈 카드 ⋯엔 삭제만 있었음).
 * 다른 화면으로 갈 때는 메뉴 기록을 바꿔서, 거기서 뒤로 가면 메뉴를 연 화면으로 돌아온다
 */
export function TripMenuSheet({ trip, keys }: { trip: Trip | null; keys: TripMenuKeys }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [open, setOpen, switchTo] = useRouteSheet(keys.menu);
  const [shareOpen, setShareOpen] = useRouteSheet(keys.share);
  const [inviteOpen, setInviteOpen] = useRouteSheet(keys.invite);
  const [searchOpen, setSearchOpen] = useRouteSheet(keys.search);
  const travelLab = useSettings((s) => s.tripMode);
  const canEdit = useCanEdit(trip?.id);
  const base = trip ? `/trips/${encodeURIComponent(trip.id)}` : '';
  const item = (icon: typeof Search, label: string, onClick: () => void) => {
    const Icon = icon;
    return (
      <Button
        variant="secondary"
        fullWidth
        className="justify-start px-3"
        leading={<Icon aria-hidden="true" className="size-[18px]" />}
        onClick={onClick}
      >
        {label}
      </Button>
    );
  };

  return (
    <>
      <BottomSheet open={open} onOpenChange={setOpen} title={trip?.title ?? t('trips.menuTitle')}>
        {trip && (
          // 한 줄에 두 개 (2026-12-15 사용자 요청): 검색·여행 모드 / 초대·공유 / 인쇄·설정(복제·삭제는 설정 안)
          <div className="grid grid-cols-2 gap-2">
            {item(Search, t('trips.menuSearch'), () => switchTo(keys.search))}
            {travelLab &&
              item(Compass, t('travel.title'), () => {
                setTravelMode(trip.id, true);
                void navigate(`${base}/go`, { replace: true });
              })}
            {item(UserPlus, t('trips.menuInvite'), () => switchTo(keys.invite))}
            {item(Share2, t('share.title'), () => switchTo(keys.share))}
            {item(
              Printer,
              t('trips.menuPrint'),
              () => void navigate(`${base}/print`, { replace: true }),
            )}
            {canEdit &&
              item(
                Settings,
                t('trips.menuSettings'),
                () => void navigate(`${base}/settings`, { replace: true }),
              )}
          </div>
        )}
      </BottomSheet>
      {trip && searchOpen && (
        <Suspense fallback={null}>
          <TripSearchSheet trip={trip} open={searchOpen} onOpenChange={setSearchOpen} />
        </Suspense>
      )}
      {trip && shareOpen && (
        <Suspense fallback={null}>
          <ShareSheet trip={trip} open={shareOpen} onOpenChange={setShareOpen} />
        </Suspense>
      )}
      {trip && inviteOpen && (
        <Suspense fallback={null}>
          <ShareSheet trip={trip} mode="invite" open={inviteOpen} onOpenChange={setInviteOpen} />
        </Suspense>
      )}
    </>
  );
}
