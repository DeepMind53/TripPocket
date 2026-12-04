import { Luggage } from 'lucide-react';
import { useState } from 'react';
import { luggageKeyword, type LuggageGap } from '../../domain/luggage';
import { useTranslation } from '../../i18n';
import { openMapLink, placeLink, type MapApp } from '../../shared/lib/directions';
import { BottomSheet, Button } from '../../shared/ui';

/**
 * 체크아웃 날 짐 맡기기 (실험실 "짐 맡기기 안내", docs/35 B7): "출발까지 8시간 · 짐 맡기기" →
 * 시트에서 숙소·출발역 근처 보관함을 지도 앱으로 찾는다 (외부 호출 없이 지도 앱 검색 링크)
 */
export function LuggageHint({
  gap,
  mapApp,
  countryCode,
}: {
  gap: LuggageGap;
  mapApp: MapApp;
  countryCode: string | undefined;
}) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const keyword = luggageKeyword(countryCode);
  // 지도 앱 검색: 구글은 좌표 근처에서 낱말로, 네이버·카카오는 장소 이름을 붙여 찾는다
  const find = (near: { name: string; coords: { lat: number; lng: number } | undefined }) =>
    openMapLink(
      placeLink(
        mapApp,
        mapApp === 'google' && near.coords
          ? { name: keyword, coords: near.coords }
          : { name: `${near.name} ${keyword}` },
        window.location.hostname,
      ),
    );
  const local = keyword !== 'luggage storage' && countryCode !== 'KR';
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="mt-1 flex min-h-9 items-center gap-1.5 self-start px-3 text-caption font-medium text-primary"
      >
        <Luggage aria-hidden="true" className="size-3.5" />
        {t('luggage.chip', { h: gap.hours })}
      </button>
      {open && (
        <BottomSheet open onOpenChange={setOpen} title={t('luggage.title')} autoFocusInput={false}>
          <div className="flex flex-col gap-3 pb-2">
            <p className="text-body-2 whitespace-pre-line text-fg-sub">{t('luggage.tip')}</p>
            <Button
              variant="secondary"
              onClick={() => find({ name: gap.stay.title, coords: gap.stay.coords })}
            >
              {t('luggage.nearStay')}
            </Button>
            {gap.depart && (
              <Button variant="secondary" onClick={() => find(gap.depart!)}>
                {t('luggage.nearStation', { name: gap.depart.name })}
              </Button>
            )}
            {local && (
              <p className="text-caption text-fg-muted">
                {t('luggage.local', { phrase: keyword })}
              </p>
            )}
          </div>
        </BottomSheet>
      )}
    </>
  );
}
