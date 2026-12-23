import { todayIn, type Trip } from '@trippocket/shared';
import { Clapperboard, Download } from 'lucide-react';
import { useEffect, useState } from 'react';
import { tripPhotosApi, type RemotePhoto } from '../../data/api/tripPhotos';
import { useLab } from '../../data/labsStore';
import { markStageShown, shownStages, tripSaved } from '../../data/photoSaved';
import { tripRepo } from '../../data/repositories/tripRepo';
import { daysLeft, keepReminder, keepStage, type KeepStage } from '../../domain/photoKeep';
import { useTranslation } from '../../i18n';
import { formatMonthDay } from '../../shared/lib/dateFormat';
import { BottomSheet, Button } from '../../shared/ui';
import { TripPhotosSaveSheet } from './TripPhotosSaveSheet';

interface Notice {
  trip: Trip;
  stage: KeepStage;
  keepUntil: string;
  count: number;
}

/**
 * 공유 사진 받기 안내 (2026-12-23 사용자 요청): 서버는 여행 끝나고 30일만 보관하니, 그 안에 사진·경로 영상을
 * 기기에 받도록 여행이 끝난 뒤·마감 7일 전·하루 전에 한 번씩 창으로. 이 계정이 이 여행을 한 번이라도 받았으면 안 띄운다
 */
export function PhotoKeepReminder({ onGoRecords }: { onGoRecords: () => void }) {
  const { t } = useTranslation();
  const [notice, setNotice] = useState<Notice | null>(null);
  const [remote, setRemote] = useState<RemotePhoto[] | null>(null);
  // 경로 영상은 실험실 "여행 경로 다시 보기"를 켰을 때만 기록 탭에 있다
  const replayOn = useLab('routeReplay');
  useEffect(() => {
    if (navigator.onLine === false) return;
    let alive = true;
    void (async () => {
      const r = await tripPhotosApi.keep();
      if (!r.ok) return;
      for (const k of r.data.trips) {
        const trip = await tripRepo.get(k.tripId);
        if (!trip) continue;
        const stage = keepReminder(
          keepStage(todayIn(trip.timezone), k.endDate, k.keepUntil),
          shownStages(trip.id),
          tripSaved(trip.id),
        );
        if (!stage) continue;
        markStageShown(trip.id, stage);
        if (alive) setNotice({ trip, stage, keepUntil: k.keepUntil, count: k.count });
        return;
      }
    })();
    return () => {
      alive = false;
    };
  }, []);
  if (!notice) return null;
  const { trip, stage } = notice;
  const close = () => setNotice(null);
  if (remote)
    return (
      <TripPhotosSaveSheet tripId={trip.id} title={trip.title} remote={remote} onClose={close} />
    );
  const left = daysLeft(todayIn(trip.timezone), notice.keepUntil);
  return (
    <BottomSheet
      open
      onOpenChange={(o) => !o && close()}
      title={t(`photoKeep.title.${stage}`, { title: trip.title, n: left })}
      autoFocusInput={false}
    >
      <div className="flex flex-col gap-3 pb-2">
        <p className="tabular text-body-2 whitespace-pre-line text-fg-sub">
          {t('photoKeep.body', { n: notice.count, date: formatMonthDay(notice.keepUntil) })}
        </p>
        <Button
          fullWidth
          leading={<Download aria-hidden="true" className="size-4" />}
          onClick={() =>
            void tripPhotosApi.list(trip.id).then((r) => setRemote(r.ok ? r.data.photos : []))
          }
        >
          {t('photoKeep.saveAll')}
        </Button>
        {replayOn && (
          <Button
            variant="secondary"
            fullWidth
            leading={<Clapperboard aria-hidden="true" className="size-4" />}
            onClick={() => {
              close();
              onGoRecords();
            }}
          >
            {t('photoKeep.video')}
          </Button>
        )}
        <Button variant="ghost" fullWidth onClick={close}>
          {t('photoKeep.later')}
        </Button>
      </div>
    </BottomSheet>
  );
}
