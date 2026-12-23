import { getTripDays, todayIn } from '@trippocket/shared';
import { useLiveQuery } from 'dexie-react-hooks';
import { Download, Trash2, Users } from 'lucide-react';
import { lazy, Suspense, useState } from 'react';
import { useAuth } from '../../data/authStore';
import type { PhotoRow } from '../../data/db';
import { useTrip } from '../../data/hooks';
import { markTripSaved } from '../../data/photoSaved';
import { itemRepo } from '../../data/repositories/itemRepo';
import {
  movePhoto,
  removePhoto,
  setPhotoKind,
  sharePhoto,
  unsharePhoto,
  type ShareResult,
} from '../../data/services/photoShare';
import { useTranslation } from '../../i18n';
import { formatMonthDay } from '../../shared/lib/dateFormat';
import { Button, confirmDelete, SegmentedControl, Switch, toast } from '../../shared/ui';
import { LandmarkFinder } from './LandmarkFinder';
import { ReceiptPanel } from './ReceiptPanel';
import { forgetRemotePhotos } from './useRemotePhotos';

const AttachPickSheet = lazy(() =>
  import('./AttachPickSheet').then((m) => ({ default: m.AttachPickSheet })),
);

/**
 * 내 사진 창 아래 설정 칸 (2026-12-23 사용자 요청): 붙은 일정 [바꾸기], 멤버와 공유, 사진·영수증,
 * 영수증 분석·사진 속 장소, 휴대폰에 저장, 지우기
 */
export function LocalPhotoPanel({
  photo,
  currency,
  onClose,
}: {
  photo: PhotoRow;
  currency?: string | undefined;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const trip = useTrip(photo.tripId);
  const items = useLiveQuery(() => itemRepo.listByTrip(photo.tripId), [photo.tripId]);
  const loggedIn = useAuth((s) => s.status === 'user');
  const [picking, setPicking] = useState(false);
  const [busy, setBusy] = useState(false);
  const item = items?.find((i) => i.id === photo.itemId);
  const days = trip ? getTripDays(trip.startDate, trip.endDate) : [];
  const meta = !item
    ? t('album.orphan')
    : item.date
      ? [
          days.includes(item.date)
            ? t('photos.dayN', { n: days.indexOf(item.date) + 1 })
            : formatMonthDay(item.date),
          item.startTime,
        ]
          .filter(Boolean)
          .join(' · ')
      : t('photos.wish');

  const told = (r: ShareResult) => {
    if (r !== 'ok') toast(t(`photoShare.err.${r}`));
  };
  const toggleShare = async (on: boolean) => {
    setBusy(true);
    try {
      const r = on ? await sharePhoto(photo) : await unsharePhoto(photo);
      told(r);
      if (r === 'ok') {
        forgetRemotePhotos(photo.tripId);
        toast(t(on ? 'photoShare.on' : 'photoShare.off'));
      }
    } finally {
      setBusy(false);
    }
  };

  const save = () =>
    void import('../backup/backupUtils')
      .then((m) =>
        m.saveFile(
          `trippocket-${photo.id.slice(-8)}.jpg`,
          photo.blob,
          item?.title ?? '',
          'image/jpeg',
        ),
      )
      .then((ok) => {
        if (!ok) return;
        markTripSaved(photo.tripId);
        toast(t('photoShare.savedOne'));
      })
      .catch(() => toast(t('photos.failed')));

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center gap-3 rounded-card bg-bg-subtle px-3.5 py-3">
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="text-caption text-fg-muted">{t('photoShare.attachedTo')}</span>
          <span className="truncate text-body-1 font-semibold">
            {item?.title ?? t('album.orphan')}
          </span>
          {item && <span className="tabular text-caption text-fg-sub">{meta}</span>}
        </div>
        <Button variant="secondary" size="sm" disabled={!trip} onClick={() => setPicking(true)}>
          {t('photoShare.changeShort')}
        </Button>
      </div>

      {photo.kind === 'photo' && loggedIn && (
        <div className="flex flex-col gap-1.5 rounded-card border border-line px-3.5 py-3">
          <div className="flex items-center gap-3">
            <Users aria-hidden="true" className="size-5 shrink-0 text-primary" />
            <span className="flex-1 text-body-1 font-semibold">{t('photoShare.share')}</span>
            <Switch
              checked={!!photo.sharedAt}
              label={t('photoShare.share')}
              disabled={busy}
              onCheckedChange={(on) => void toggleShare(on)}
            />
          </div>
          <span className="pl-8 text-caption whitespace-pre-line text-fg-muted">
            {t(photo.sharedAt ? 'photoShare.onNote' : 'photoShare.offNote')}
          </span>
        </div>
      )}

      <div className="flex flex-col gap-1.5">
        <span className="text-caption font-semibold text-fg-sub">{t('photoShare.kind')}</span>
        <SegmentedControl
          label={t('photoShare.kind')}
          value={photo.kind}
          onChange={(k) => void setPhotoKind(photo, k).then(told)}
          options={[
            { value: 'photo', label: t('photos.photo') },
            { value: 'receipt', label: t('photos.receipt') },
          ]}
        />
      </div>

      {photo.kind === 'receipt' ? (
        <ReceiptPanel key={photo.id} photo={photo} currency={currency} />
      ) : (
        <LandmarkFinder photo={photo} />
      )}

      <div className="flex flex-col gap-1">
        <Button
          variant="secondary"
          fullWidth
          leading={<Download aria-hidden="true" className="size-4" />}
          onClick={save}
        >
          {t('photoShare.saveOne')}
        </Button>
        <Button
          variant="ghost"
          fullWidth
          className="text-danger"
          leading={<Trash2 aria-hidden="true" className="size-4" />}
          onClick={() =>
            void confirmDelete(
              t(photo.sharedAt ? 'photoShare.deleteShared' : 'photos.deleteConfirm'),
            ).then((ok) => {
              if (!ok) return;
              void removePhoto(photo).then(() => forgetRemotePhotos(photo.tripId));
              onClose();
            })
          }
        >
          {t('photos.delete')}
        </Button>
      </div>

      {picking && trip && (
        <Suspense fallback={null}>
          <AttachPickSheet
            trip={trip}
            today={todayIn(trip.timezone)}
            guessId={photo.itemId}
            label={t('photoShare.changeTo')}
            onPick={(id, title) => {
              setPicking(false);
              void movePhoto(photo, id).then(() => toast(t('photos.attached', { title })));
            }}
            onClose={() => setPicking(false)}
          />
        </Suspense>
      )}
    </div>
  );
}
