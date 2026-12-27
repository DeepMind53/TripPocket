import { useTranslation } from '../../i18n';

/**
 * 경로 다시 보기 사진 줄 (2026-12-27 사용자 요청): 지도 위 카드 안에 있던 그 장소 사진을 지도 아래로 —
 * 카드는 장소 이름·정보가 잘리지 않게 글자만. 사진이 있는 여행이면 줄 높이를 늘 잡아 두어 재생 중 화면이 흔들리지 않게
 */
export function ReplayPhotoStrip({
  title,
  photos,
  onOpen,
}: {
  title: string;
  photos: readonly string[];
  onOpen?: ((i: number) => void) | undefined;
}) {
  const { t } = useTranslation();
  return (
    <div className="flex h-16 items-center gap-2 overflow-x-auto">
      {photos.map((src, i) => (
        <button
          key={src}
          type="button"
          disabled={!onOpen}
          aria-label={t('routeReplay.openPhotos', { title })}
          onClick={() => onOpen?.(i)}
          className="tp-roll shrink-0"
        >
          <img src={src} alt="" className="size-16 rounded-btn object-cover" />
        </button>
      ))}
    </div>
  );
}
