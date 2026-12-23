import { useTranslation } from '../../i18n';
import type { ReplayStop } from '../../domain/routeReplay';

/** 경로 다시 보기 추억 카드 (2026-12-23): 도착한 장소 이름·일차·시간과 그곳에서 찍은 사진 (기기 안에서만) */
export function ReplayStopCard({ stop, photos }: { stop: ReplayStop; photos: readonly string[] }) {
  const { t } = useTranslation();
  return (
    <div className="tp-roll absolute inset-x-3 bottom-3 flex items-center gap-3 rounded-card bg-surface/90 p-2.5 shadow-lg backdrop-blur-md">
      {photos.length > 0 && (
        <span className="flex shrink-0 -space-x-3">
          {photos.slice(0, 3).map((src, k) => (
            <img
              key={src}
              src={src}
              alt=""
              className="size-12 rounded-btn border-2 border-surface object-cover"
              style={{ transform: `rotate(${(k - 1) * 6}deg)` }}
            />
          ))}
        </span>
      )}
      <span className="flex min-w-0 flex-col">
        <span className="truncate text-body-2 font-semibold">{stop.title}</span>
        <span className="tabular text-caption text-fg-muted">
          {t('routeReplay.day', { day: stop.day + 1 })}
          {stop.time && ` · ${stop.time}`}
          {photos.length > 3 && ` · ${t('routeReplay.morePhotos', { n: photos.length - 3 })}`}
        </span>
      </span>
    </div>
  );
}
