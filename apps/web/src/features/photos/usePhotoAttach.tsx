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
import { exifShotTime, type ShotTime } from '../../domain/photoTime';

/** 첫 사진의 찍은 시각 (EXIF, 앞 128KB만 읽는다) — 못 읽으면 null */
async function shotTimeOf(file: File | undefined): Promise<ShotTime | null> {
  if (!file || !/jpe?g/i.test(file.type)) return null;
  try {
    return exifShotTime(await file.slice(0, 128 * 1024).arrayBuffer());
  } catch {
    return null;
  }
}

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
  /** 찍은 시각으로 고른 일정이면 true — [지금] 대신 [찍은 때] */
  shot?: boolean;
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
  // 사진 찍은 시각으로 (2026-12-28 정식): 사진만, 찍은 날이 여행 날이고 그날 일정이 있을 때
  const target =
    trip ??
    trips?.find(
      (tr) => getTripStatus(tr.startDate, tr.endDate, todayIn(tr.timezone)) === 'ongoing',
    );

  const ask = async (files: File[], kind: 'photo' | 'receipt') => {
    if (!target) return void toast(t('photos.noTrip'));
    const all = (await itemRepo.listByTrip(target.id)).filter((i) => i.kind !== 'note');
    if (!all.length) return void toast(t('photos.noItems'));
    const shot = kind === 'photo' ? await shotTimeOf(files[0]) : null;
    const shotDay = shot ? all.filter((i) => i.date === shot.date) : [];
    if (shot && shotDay.length) {
      const guess = photoTarget(shotDay, shot.time);
      setPending({ files, kind, trip: target, today: shot.date, guess, shot: true });
      return;
    }
    const today = todayIn(target.timezone);
    const guess = photoTarget(
      all.filter((i) => i.date === today),
      timeIn(target.timezone, new Date()) ?? '00:00',
    );
    setPending({ files, kind, trip: target, today, guess });
  };

  const save = async (p: Pending, itemId: string, title: string) => {
    setPending(null);
    let saved = 0;
    try {
      for (const file of p.files) {
        const blob = await shrinkImage(file);
        await photoRepo.add({ tripId: p.trip.id, itemId, kind: p.kind, blob });
        saved++;
      }
      toast(
        p.files.length > 1
          ? t('photos.attachedN', { title, n: p.files.length })
          : t('photos.attached', { title }),
      );
    } catch {
      // 앞 장은 저장됐다 — 모두 실패로 알면 다시 골라 두 번 들어간다
      toast(saved ? t('photoShare.partFailed', { n: p.files.length - saved }) : t('photos.failed'));
    }
  };

  const sheet = pending && (
    <Suspense fallback={null}>
      <AttachPickSheet
        trip={pending.trip}
        today={pending.today}
        guessId={pending.guess}
        {...(pending.shot ? { guessLabel: t('lab5.shot') } : {})}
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
