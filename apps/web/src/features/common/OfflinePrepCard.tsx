import { addDays, todayIn, type Trip } from '@trippocket/shared';
import { useLiveQuery } from 'dexie-react-hooks';
import { CloudDownload } from 'lucide-react';
import { useState } from 'react';
import { attachmentRepo } from '../../data/repositories/attachmentRepo';
import { lastPrepAt, prepSteps, runOfflinePrep } from '../../data/services/offlinePrep';
import { useTranslation } from '../../i18n';
import { useTimeText } from '../../shared/hooks/useTimeText';
import { formatMonthDay } from '../../shared/lib/dateFormat';
import { Button, toast } from '../../shared/ui';
import { useSettings } from '../../data/settingsStore';

/**
 * 출발 전 오프라인 준비 카드 (실험실 "오프라인 준비", docs/35 B1): 출발 2일 전부터 여행이 끝날 때까지 홈·여행 일정 위에.
 * [한 번에 받기] → 예약 문서·회화 소리·날씨·환율, 다 받으면 "준비 끝 · 시각" 한 줄로 접힌다
 */
export function OfflinePrepCard({ trip }: { trip: Trip }) {
  const { t } = useTranslation();
  const { time } = useTimeText();
  const on = useSettings((st) => st.offlinePrep);
  const today = todayIn(trip.timezone);
  const docs = useLiveQuery(() => attachmentRepo.listByTrip(trip.id), [trip.id]);
  const [progress, setProgress] = useState<[number, number] | null>(null);
  const [doneAt, setDoneAt] = useState(() => lastPrepAt(trip.id));
  if (!on || today < addDays(trip.startDate, -2) || today > trip.endDate) return null;
  if (doneAt && !progress) {
    const at = new Date(doneAt);
    const hhmm = `${String(at.getHours()).padStart(2, '0')}:${String(at.getMinutes()).padStart(2, '0')}`;
    const local = `${at.getFullYear()}-${String(at.getMonth() + 1).padStart(2, '0')}-${String(at.getDate()).padStart(2, '0')}`;
    return (
      <p className="flex items-center gap-1.5 text-caption text-fg-muted">
        <CloudDownload aria-hidden="true" className="size-3.5" />
        {t('offlinePrep.done', { time: `${formatMonthDay(local)} ${time(hhmm) ?? hhmm}` })}
      </p>
    );
  }
  const steps = prepSteps(trip);
  const run = async () => {
    const r = await runOfflinePrep(trip, (done, total) => setProgress([done, total]));
    setProgress(null);
    if (r.ok) setDoneAt(lastPrepAt(trip.id));
    else toast(t('offlinePrep.failed'));
  };
  return (
    <section
      aria-label={t('offlinePrep.title')}
      className="flex flex-col gap-2 rounded-card border border-line bg-surface p-4"
    >
      <h2 className="flex items-center gap-2 text-body-1 font-semibold">
        <CloudDownload aria-hidden="true" className="size-5 text-primary" />
        {t('offlinePrep.title')}
      </h2>
      <p className="text-caption text-fg-sub">{t('offlinePrep.desc')}</p>
      <p className="text-caption text-fg-muted">
        {steps
          .map((s) =>
            s === 'docs' ? t('offlinePrep.docs', { n: docs?.length ?? 0 }) : t(`offlinePrep.${s}`),
          )
          .join(' · ')}
      </p>
      <Button disabled={!!progress} onClick={() => void run()}>
        {progress
          ? t('offlinePrep.progress', { done: progress[0], total: progress[1] })
          : t('offlinePrep.run')}
      </Button>
      <p className="text-caption whitespace-pre-line text-fg-muted">{t('offlinePrep.map')}</p>
    </section>
  );
}
