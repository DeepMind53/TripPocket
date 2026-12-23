import { getTripStatus, todayIn, type Trip } from '@trippocket/shared';
import { lazy, Suspense, useState, type ReactNode } from 'react';
import { useTrips } from '../../data/hooks';
import { itemRepo } from '../../data/repositories/itemRepo';
import { photoRepo } from '../../data/repositories/photoRepo';
import { photoTarget } from '../../domain/receipt';
import { useTranslation } from '../../i18n';
import { timeIn } from '../../shared/hooks/useMinuteClock';
import { shrinkImage } from '../../shared/lib/shrinkImage';
import { toast } from '../../shared/ui';

// eslint-disable-next-line react-refresh/only-export-components -- 훅이 띄우는 시트를 처음 쓸 때 불러온다
const AttachPickSheet = lazy(() =>
  import('./AttachPickSheet').then((m) => ({ default: m.AttachPickSheet })),
);

type Pending = {
  files: File[];
  kind: 'photo' | 'receipt';
  trip: Trip;
  today: string;
  guess: string | null;
};

/**
 * 사진·영수증을 일정에 붙이는 흐름 (빠른 메뉴 [사진]·[영수증], ⚡ 꾹 누르기 사진 — 2026-12-23 나눔):
 * 붙일 일정을 고르는 시트(지금 일정에 [지금])를 띄우고 이 기기에만 저장한다.
 * trip이 없으면 지금 여행 중인 여행을 쓴다
 */
export function usePhotoAttach(trip?: Trip): {
  ask: (files: File[], kind: 'photo' | 'receipt') => Promise<void>;
  sheet: ReactNode;
  /** 붙일 여행을 정할 수 있는지 (여행 목록을 다 읽었는지) */
  ready: boolean;
} {
  const { t } = useTranslation();
  const trips = useTrips();
  const [pending, setPending] = useState<Pending | null>(null);
  const target =
    trip ??
    trips?.find(
      (tr) => getTripStatus(tr.startDate, tr.endDate, todayIn(tr.timezone)) === 'ongoing',
    );

  const ask = async (files: File[], kind: 'photo' | 'receipt') => {
    if (!target) return void toast(t('photos.noTrip'));
    const all = (await itemRepo.listByTrip(target.id)).filter((i) => i.kind !== 'note');
    if (!all.length) return void toast(t('photos.noItems'));
    const today = todayIn(target.timezone);
    const guess = photoTarget(
      all.filter((i) => i.date === today),
      timeIn(target.timezone, new Date()) ?? '00:00',
    );
    setPending({ files, kind, trip: target, today, guess });
  };

  const save = async (p: Pending, itemId: string, title: string) => {
    setPending(null);
    try {
      for (const file of p.files) {
        const blob = await shrinkImage(file);
        await photoRepo.add({ tripId: p.trip.id, itemId, kind: p.kind, blob });
      }
      toast(
        p.files.length > 1
          ? t('photos.attachedN', { title, n: p.files.length })
          : t('photos.attached', { title }),
      );
    } catch {
      toast(t('photos.failed'));
    }
  };

  const sheet = pending && (
    <Suspense fallback={null}>
      <AttachPickSheet
        trip={pending.trip}
        today={pending.today}
        guessId={pending.guess}
        label={t('photos.attachCount', {
          kind: t(`photos.${pending.kind}`),
          n: pending.files.length,
        })}
        onPick={(id, title) => void save(pending, id, title)}
        onClose={() => setPending(null)}
      />
    </Suspense>
  );
  return { ask, sheet, ready: !!trip || trips !== undefined };
}
