import { Download } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { RemotePhoto } from '../../data/api/tripPhotos';
import { markTripSaved } from '../../data/photoSaved';
import { collectTripFiles, saveFiles } from '../../data/services/photoDownload';
import { useTranslation } from '../../i18n';
import { BottomSheet, Button, toast } from '../../shared/ui';

/**
 * 여행 사진 모두 받기 (2026-12-23 사용자 요청): 내 사진과 멤버가 공유한 사진을 먼저 모은 뒤
 * [휴대폰에 저장]을 누르면 공유 시트로 (휴대폰은 누른 순간에만 저장 창을 열 수 있어 두 단계)
 */
export function TripPhotosSaveSheet({
  tripId,
  title,
  remote,
  onClose,
}: {
  tripId: string;
  title: string;
  remote: readonly RemotePhoto[];
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const [files, setFiles] = useState<File[] | null>(null);
  const [missed, setMissed] = useState(0);
  const [progress, setProgress] = useState({ done: 0, total: 0 });
  // 연 순간의 목록으로 모은다 (화면이 다시 그려져도 다시 모으지 않게)
  const [list] = useState(remote);
  useEffect(() => {
    let alive = true;
    void collectTripFiles(tripId, title, list, (done, total) => {
      if (alive) setProgress({ done, total });
    }).then((r) => {
      if (!alive) return;
      setMissed(r.missed);
      setFiles(r.files);
    });
    return () => {
      alive = false;
    };
  }, [tripId, title, list]);
  const save = async () => {
    if (!files) return;
    if (await saveFiles(files, title)) {
      // 빠진 사진이 있으면 "받음"으로 적지 않는다 — 보관 기간이 끝나기 전에 다시 안내하게 (2026-12-30)
      if (missed) toast(t('photoShare.missed', { n: missed }));
      else {
        markTripSaved(tripId);
        toast(t('photoShare.savedAll', { n: files.length }));
      }
      onClose();
    }
  };
  return (
    <BottomSheet
      open
      onOpenChange={(o) => !o && onClose()}
      title={t('photoShare.saveAllTitle', { title })}
      autoFocusInput={false}
    >
      <div className="flex flex-col gap-3 pb-2">
        <p className="tabular text-body-2 text-fg-sub">
          {files
            ? files.length
              ? t('photoShare.ready', { n: files.length })
              : t('photoShare.none')
            : t('photoShare.collecting', { done: progress.done, total: progress.total })}
        </p>
        {missed > 0 && (
          <p role="status" className="text-caption whitespace-pre-line text-warning">
            {t('photoShare.missed', { n: missed })}
          </p>
        )}
        <Button
          fullWidth
          loading={!files}
          disabled={!files?.length}
          leading={<Download aria-hidden="true" className="size-4" />}
          onClick={() => void save()}
        >
          {t('photoShare.toPhone')}
        </Button>
        <p className="text-caption whitespace-pre-line text-fg-muted">{t('photoShare.saveNote')}</p>
      </div>
    </BottomSheet>
  );
}
