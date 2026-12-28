import { Mail, MailOpen } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Navigate, useNavigate, useParams, Link } from 'react-router';
import { unreachable } from '../../data/api/client';
import { shareApi } from '../../data/api/share';
import { refreshMe, useAuth } from '../../data/authStore';
import { useTranslation } from '../../i18n';
import { EmptyState, Spinner } from '../../shared/ui';
import { OfflineRetry } from './OfflineRetry';

/**
 * S-41 초대 수락: 로그인 → 수락 → 여행을 처음부터 다시 받아 그 여행으로.
 * (이미 받은 rev보다 앞선 여행 기록도 받아야 하므로 마지막 rev를 0으로)
 */
export function InvitePage() {
  const { t } = useTranslation();
  const { token = '' } = useParams();
  const navigate = useNavigate();
  const status = useAuth((s) => s.status);
  const [failed, setFailed] = useState(false);
  // 서버에 닿지 못함 — 초대가 잘못된 것이 아니다. 다시 시도할 때마다 +1
  const [offline, setOffline] = useState(false);
  const [attempt, setAttempt] = useState(0);
  // 소유자의 허용을 기다리는 중 (링크만으로는 권한이 생기지 않음)
  const [pending, setPending] = useState(false);

  useEffect(() => {
    if (status === 'unknown') void refreshMe();
    if (status !== 'user') return;
    let alive = true;
    void shareApi.accept(token).then(async (r) => {
      if (!alive) return;
      if (unreachable(r)) return setOffline(true);
      if (!r.ok) return setFailed(true);
      if (r.data.status === 'pending') return setPending(true);
      try {
        const { resyncFromStart, syncNow } = await import('../../data/sync/syncEngine');
        await resyncFromStart();
        await syncNow();
      } catch {
        // 받기가 실패해도 멤버는 됐다 — 그 여행으로 가면 다음 동기화 때 채워진다 (빙빙 도는 화면에 멈추지 않게)
      }
      if (alive) void navigate(`/trips/${r.data.tripId}/plan`, { replace: true });
    });
    return () => {
      alive = false;
    };
  }, [status, token, navigate, attempt]);

  if (status === 'anon' || status === 'offline')
    return <Navigate to={`/login?returnTo=${encodeURIComponent(`/invite/${token}`)}`} replace />;
  if (offline)
    return (
      <OfflineRetry
        onRetry={() => {
          setOffline(false);
          setAttempt((n) => n + 1);
        }}
      />
    );
  if (pending)
    return (
      <EmptyState
        asPageTitle
        icon={Mail}
        title={t('share.requestSent')}
        description={t('share.requestSentDesc')}
        action={
          <Link
            to="/"
            replace
            className="inline-flex h-11 items-center rounded-btn bg-primary px-4 font-semibold text-on-primary"
          >
            {t('common.goHome')}
          </Link>
        }
      />
    );
  if (failed)
    return (
      <EmptyState
        icon={MailOpen}
        title={t('share.inviteInvalid')}
        description={t('share.inviteInvalidDesc')}
      />
    );
  return (
    <div className="grid min-h-dvh place-items-center">
      <Spinner />
    </div>
  );
}
