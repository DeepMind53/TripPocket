import { todayIn, type Trip } from '@trippocket/shared';
import { FileWarning } from 'lucide-react';
import { useEffect, useState } from 'react';
import { attachmentRepo } from '../../data/repositories/attachmentRepo';
import { useTranslation } from '../../i18n';
import { runWithToast } from '../../shared/lib/runWithToast';
import { Button } from '../../shared/ui';

/**
 * 여행 마지막 날: 내일 서버에서 정리될 문서 중 이 기기에 아직 없는 것 (docs/35 B10, 알림을 안 켠 사람도 보게).
 * [받기] = 예약 화면을 열 때와 같은 맞추기
 */
export function DocsExpiryCard({ trip }: { trip: Trip }) {
  const { t } = useTranslation();
  const lastDay = todayIn(trip.timezone) === trip.endDate;
  const [n, setN] = useState(0);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!lastDay || !navigator.onLine) return;
    let alive = true;
    void attachmentRepo
      .missingRemote(trip)
      .then((m) => alive && setN(m))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [lastDay, trip]);
  if (!lastDay || n === 0) return null;
  return (
    <section
      aria-label={t('docsExpiry.title', { trip: trip.title, n })}
      className="flex items-center gap-3 rounded-card border border-line bg-surface px-4 py-3"
    >
      <FileWarning aria-hidden="true" className="size-5 shrink-0 text-warning" />
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="text-body-2 font-semibold">
          {t('docsExpiry.title', { trip: trip.title, n })}
        </span>
        <span className="text-caption text-fg-muted">{t('docsExpiry.desc')}</span>
      </span>
      <Button
        size="sm"
        loading={busy}
        onClick={() => {
          setBusy(true);
          void runWithToast(async () => {
            await attachmentRepo.syncTrip(trip, { force: true });
            setN(await attachmentRepo.missingRemote(trip));
          }, t('offlinePrep.failed')).finally(() => setBusy(false));
        }}
      >
        {t('docsExpiry.get')}
      </Button>
    </section>
  );
}
