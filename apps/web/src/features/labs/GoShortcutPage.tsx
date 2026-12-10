import { getTripStatus, todayIn } from '@trippocket/shared';
import { useEffect } from 'react';
import { useNavigate, useParams } from 'react-router';
import { useTrips } from '../../data/hooks';
import { useLab } from '../../data/labsStore';
import { useTranslation } from '../../i18n';
import { toast } from '../../shared/ui';

/**
 * 실험실 "앱 아이콘 바로가기" (2026-12-11): manifest shortcuts → /go/today·/go/fx·/go/phrases.
 * 실험을 끈 기기는 홈으로. 오늘 일정은 진행 중인 여행의 일정 화면 (없으면 홈 + 안내)
 */
export function GoShortcutPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { target = '' } = useParams();
  const on = useLab('appShortcuts');
  const trips = useTrips();
  useEffect(() => {
    if (!on) {
      void navigate('/', { replace: true });
      return;
    }
    if (target === 'fx' || target === 'phrases') {
      void navigate(`/${target}`, { replace: true });
      return;
    }
    if (!trips) return;
    const ongoing = trips.find(
      (x) => getTripStatus(x.startDate, x.endDate, todayIn(x.timezone)) === 'ongoing',
    );
    if (!ongoing) toast(t('idea.shortcutNoTrip'));
    void navigate(ongoing ? `/trips/${ongoing.id}/plan` : '/', { replace: true });
  }, [on, target, trips, navigate, t]);
  return null;
}
