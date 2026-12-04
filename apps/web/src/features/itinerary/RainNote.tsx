import { CloudRain } from 'lucide-react';
import { indoorKeyword } from '../../domain/rainHours';
import { useTranslation } from '../../i18n';
import { openMapLink, placeLink, type MapApp } from '../../shared/lib/directions';

/**
 * 일정 시각에 비 (실험실 "비 오는 시간 일정", docs/35 B18): "14시 비 70%" +
 * Plan B가 있으면 [Plan B로 바꾸기], 없으면 [근처 실내 찾기](지도 앱 검색, 외부 호출 없음)
 */
export function RainNote({
  rain,
  onPlanB,
  near,
  mapApp,
  countryCode,
}: {
  rain: { h: number; p: number };
  onPlanB: (() => void) | undefined;
  near: { name: string; coords: { lat: number; lng: number } | undefined };
  mapApp: MapApp;
  countryCode: string | undefined;
}) {
  const { t } = useTranslation();
  const keyword = indoorKeyword(countryCode);
  const findIndoor = () =>
    openMapLink(
      placeLink(
        mapApp,
        mapApp === 'google' && near.coords
          ? { name: keyword, coords: near.coords }
          : { name: `${near.name} ${keyword}` },
        window.location.hostname,
      ),
    );
  return (
    <div className="flex flex-wrap items-center gap-x-2 pl-12 text-caption">
      <span className="tabular flex items-center gap-1 font-medium text-primary">
        <CloudRain aria-hidden="true" className="size-3.5 shrink-0" />
        {t('rainHours.chip', { h: rain.h, p: rain.p })}
      </span>
      <button
        type="button"
        onClick={onPlanB ?? findIndoor}
        className="min-h-8 font-semibold text-primary"
      >
        {onPlanB ? t('rainHours.planB') : t('rainHours.indoor')}
      </button>
    </div>
  );
}
