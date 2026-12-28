import { useTranslation } from '../../i18n';
import { BottomSheet } from '../../shared/ui';
import { PhotoStage } from '../photos/PhotoStage';

/** 후기 사진 크게 보기 (좌우로 넘기기) */
export function ReviewPhotoViewer({
  urls,
  index,
  onIndex,
  onClose,
}: {
  urls: readonly string[];
  index: number;
  onIndex: (i: number) => void;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const n = urls.length;
  return (
    <BottomSheet
      open
      onOpenChange={(o) => !o && onClose()}
      title={t('review.photoTitle')}
      {...(n > 1 ? { description: t('photoShare.pos', { i: index + 1, n }) } : {})}
      autoFocusInput={false}
    >
      <div className="pb-2">
        <PhotoStage n={n} onGo={(d) => onIndex((index + d + n) % n)}>
          <img
            src={urls[index]}
            alt=""
            draggable={false}
            className="mx-auto max-h-[60dvh] w-full object-contain"
          />
        </PhotoStage>
      </div>
    </BottomSheet>
  );
}
