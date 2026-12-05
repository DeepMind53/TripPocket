import type { Trip } from '@trippocket/shared';
import { Compass, CopyPlus, Printer, Search, Settings, Share2, Trash2 } from 'lucide-react';
import { lazy, Suspense, useState } from 'react';
import { useNavigate } from 'react-router';
import { useSettings } from '../../data/settingsStore';
import { setTravelMode } from '../../data/travelModeStore';
import { useCanEdit } from '../../data/tripRoles';
import { useTranslation } from '../../i18n';
import { useLab } from '../../data/labsStore';
import { useRouteSheet } from '../../shared/hooks/useRouteSheet';
import { BottomSheet, Button } from '../../shared/ui';
import { deleteTripWithUndo } from './tripActions';

const CloneTripSheet = lazy(async () => ({
  default: (await import('./CloneTripSheet')).CloneTripSheet,
}));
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
  search: string;
}

/**
 * 여행 ⋯ 메뉴: 검색 · 여행 모드 · 인쇄용 일정표 · 공유·내보내기 · 여행 설정 · 삭제.
 * 여행 안 머리 막대와 홈·목록 카드가 같은 메뉴를 쓴다 (사용자 요청 2026-12-03: 홈 카드 ⋯엔 삭제만 있었음).
 * 다른 화면으로 갈 때는 메뉴 기록을 바꿔서, 거기서 뒤로 가면 메뉴를 연 화면으로 돌아온다
 */
export function TripMenuSheet({
  trip,
  keys,
  inTrip = false,
}: {
  trip: Trip | null;
  keys: TripMenuKeys;
  /** 여행 안에서 열었으면 삭제 뒤 여행 목록으로 */
  inTrip?: boolean;
}) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [open, setOpen, switchTo] = useRouteSheet(keys.menu);
  const [shareOpen, setShareOpen] = useRouteSheet(keys.share);
  const [searchOpen, setSearchOpen] = useRouteSheet(keys.search);
  const travelLab = useSettings((s) => s.tripMode);
  const canEdit = useCanEdit(trip?.id);
  const cloneOn = useLab('cloneTrip');
  const [cloneOpen, setCloneOpen] = useState(false);
  const base = trip ? `/trips/${encodeURIComponent(trip.id)}` : '';
  const item = (icon: typeof Search, label: string, onClick: () => void, danger = false) => {
    const Icon = icon;
    return (
      <Button
        variant="secondary"
        fullWidth
        className={danger ? 'justify-start text-danger' : 'justify-start'}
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
          <div className="flex flex-col gap-2">
            {item(Search, t('tripSearch.title'), () => switchTo(keys.search))}
            {travelLab &&
              item(Compass, t('travel.title'), () => {
                setTravelMode(trip.id, true);
                void navigate(`${base}/go`, { replace: true });
              })}
            {item(
              Printer,
              t('print.title'),
              () => void navigate(`${base}/print`, { replace: true }),
            )}
            {item(Share2, t('share.title'), () => switchTo(keys.share))}
            {/* 실험실 "여행 복제" (docs/35 B19①) */}
            {cloneOn && item(CopyPlus, t('cloneTrip.menu'), () => setCloneOpen(true))}
            {canEdit && (
              <>
                {item(
                  Settings,
                  t('trips.settings'),
                  () => void navigate(`${base}/settings`, { replace: true }),
                )}
                {item(
                  Trash2,
                  t('trips.delete'),
                  () => {
                    if (!inTrip) setOpen(false);
                    void deleteTripWithUndo(trip).then(
                      (gone) => gone && inTrip && void navigate('/trips', { replace: true }),
                    );
                  },
                  true,
                )}
              </>
            )}
          </div>
        )}
      </BottomSheet>
      {trip && cloneOpen && (
        <Suspense fallback={null}>
          <CloneTripSheet
            trip={trip}
            open
            onOpenChange={(o) => {
              setCloneOpen(o);
              if (!o) setOpen(false);
            }}
          />
        </Suspense>
      )}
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
    </>
  );
}
