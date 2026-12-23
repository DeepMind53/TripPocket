import { useLiveQuery } from 'dexie-react-hooks';
import { Download, EyeOff, Trash2 } from 'lucide-react';
import type { RemotePhoto } from '../../data/api/tripPhotos';
import { tripPhotoUrl, tripPhotosApi } from '../../data/api/tripPhotos';
import { hidePhoto, markTripSaved } from '../../data/photoSaved';
import { itemRepo } from '../../data/repositories/itemRepo';
import { useTranslation } from '../../i18n';
import { Button, toast } from '../../shared/ui';
import { forgetRemotePhotos } from './useRemotePhotos';

/**
 * 멤버가 공유한 사진 창 아래 칸 (2026-12-23 사용자 요청): 누가 올렸는지, 휴대폰에 저장, 내 화면에서 숨기기.
 * 일정 바꾸기·지우기는 올린 사람만 — 다른 기기에서 올린 내 사진이면 [공유 끄기]
 */
export function MemberPhotoPanel({ photo, onClose }: { photo: RemotePhoto; onClose: () => void }) {
  const { t } = useTranslation();
  const item = useLiveQuery(() => itemRepo.get(photo.itemId), [photo.itemId]);
  const save = async () => {
    try {
      const res = await fetch(tripPhotoUrl(photo.id), { credentials: 'same-origin' });
      if (!res.ok) throw new Error('fetch');
      const blob = await res.blob();
      const { saveFile } = await import('../backup/backupUtils');
      if (
        await saveFile(
          `trippocket-${photo.id.slice(-8)}.jpg`,
          blob,
          item?.title ?? '',
          'image/jpeg',
        )
      ) {
        markTripSaved(photo.tripId);
        toast(t('photoShare.savedOne'));
      }
    } catch {
      toast(t('photoShare.err.offline'));
    }
  };
  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center gap-3">
        <span
          aria-hidden="true"
          className="grid size-9 shrink-0 place-items-center rounded-full bg-primary-weak text-body-2 font-semibold text-primary"
        >
          {photo.owner.slice(0, 1)}
        </span>
        <div className="flex min-w-0 flex-col">
          <span className="truncate text-body-1 font-semibold">
            {photo.mine
              ? t('photoShare.mineOther')
              : t('photoShare.byMember', { name: photo.owner })}
          </span>
          {item && <span className="truncate text-caption text-fg-muted">{item.title}</span>}
        </div>
      </div>
      <div className="flex flex-col gap-1">
        <Button
          variant="secondary"
          fullWidth
          leading={<Download aria-hidden="true" className="size-4" />}
          onClick={() => void save()}
        >
          {t('photoShare.saveOne')}
        </Button>
        {photo.mine ? (
          <Button
            variant="ghost"
            fullWidth
            className="text-danger"
            leading={<Trash2 aria-hidden="true" className="size-4" />}
            onClick={() =>
              void tripPhotosApi.remove(photo.id).then((r) => {
                if (!r.ok) return toast(t('photoShare.err.offline'));
                forgetRemotePhotos(photo.tripId);
                toast(t('photoShare.off'));
                onClose();
              })
            }
          >
            {t('photoShare.stop')}
          </Button>
        ) : (
          <Button
            variant="ghost"
            fullWidth
            leading={<EyeOff aria-hidden="true" className="size-4" />}
            onClick={() => {
              hidePhoto(photo.id);
              forgetRemotePhotos(photo.tripId);
              toast(t('photoShare.hidden'));
              onClose();
            }}
          >
            {t('photoShare.hide')}
          </Button>
        )}
      </div>
      <p className="text-caption whitespace-pre-line text-fg-muted">{t('photoShare.memberNote')}</p>
    </div>
  );
}
