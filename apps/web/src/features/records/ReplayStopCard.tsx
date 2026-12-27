import { useTranslation } from '../../i18n';
import type { ReplayStop } from '../../domain/routeReplay';
import { KIND_ICON } from '../itinerary/itemKinds';

/**
 * 경로 다시 보기 추억 카드 (2026-12-23): 도착한 장소 이름·종류(맛집·관광 등)·일차·시간,
 * 내 메모 첫 줄. 사진은 지도 아래 ReplayPhotoStrip으로 (2026-12-27 사용자 요청 — 글자가 잘려서)
 */
export function ReplayStopCard({ stop }: { stop: ReplayStop }) {
  const { t } = useTranslation();
  const KindIcon = KIND_ICON[stop.kind];
  return (
    <div className="tp-roll absolute inset-x-3 bottom-3 flex items-center gap-3 rounded-card bg-surface/90 p-2.5 shadow-lg backdrop-blur-md">
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="flex min-w-0 items-center gap-1.5">
          <span className="flex shrink-0 items-center gap-1 rounded-full bg-primary-weak px-2 py-0.5 text-micro font-semibold text-primary">
            <KindIcon aria-hidden="true" className="size-3" />
            {t(`kind.${stop.kind}`)}
          </span>
          <span className="truncate text-body-2 font-semibold">{stop.title}</span>
        </span>
        {stop.memo && <span className="truncate text-caption text-fg-sub">{stop.memo}</span>}
        <span className="tabular text-caption text-fg-muted">
          {t('routeReplay.day', { day: stop.day + 1 })}
          {stop.time && ` · ${stop.time}`}
        </span>
      </span>
    </div>
  );
}
