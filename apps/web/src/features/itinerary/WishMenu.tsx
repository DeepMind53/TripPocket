import { SAVED_PLACES_MAX, type ItineraryItem } from '@trippocket/shared';
import { CalendarRange, Heart, HeartPlus, Map as MapIcon, type LucideIcon } from 'lucide-react';
import { useSavedPlaces } from '../../data/hooks';
import { SavedLimitError, savedPlaceRepo } from '../../data/repositories/savedPlaceRepo';
import { useTranslation } from '../../i18n';
import { runWithToast } from '../../shared/lib/runWithToast';
import { BottomSheet, toast } from '../../shared/ui';
import type { DayMenuNext } from './DayMenuSheet';

/**
 * 가고 싶은 곳 ⋯ 메뉴 (2026-12-17 사용자 요청 — 날짜 메뉴의 글로 복사·복제·시간순·동선 짧게 대신):
 * 가까운 날에 나눠 넣기 · 저장 탭에서 가져오기 · 지도에서 모두 보기 · 저장 탭에 모두 담기
 */
export function WishMenu({
  open,
  onOpenChange,
  title,
  items,
  canEdit,
  country,
  onMap,
  onSwitch,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  /** 가고 싶은 곳 일정 */
  items: readonly ItineraryItem[];
  canEdit: boolean;
  country: string | undefined;
  onMap: () => void;
  onSwitch: (next: DayMenuNext) => void;
}) {
  const { t } = useTranslation();
  const saved = useSavedPlaces();
  const places = items.filter((i) => i.kind !== 'note' && i.place?.name);

  const saveAll = () =>
    void runWithToast(async () => {
      const have = new Set((saved ?? []).map((p) => p.name));
      let n = 0;
      try {
        for (const i of places) {
          if (have.has(i.title)) continue;
          await savedPlaceRepo.create({
            name: i.title,
            kind: i.kind === 'transport' ? 'place' : i.kind,
            ...(i.place?.address ? { address: i.place.address } : {}),
            ...(i.place?.coords ? { coords: i.place.coords } : {}),
            ...(i.place?.coordsSource ? { coordsSource: i.place.coordsSource } : {}),
            ...(i.place?.googlePlaceId ? { googlePlaceId: i.place.googlePlaceId } : {}),
            ...(i.place?.naverPlaceUrl ? { naverPlaceUrl: i.place.naverPlaceUrl } : {}),
            ...(country ? { countryCode: country } : {}),
            ...(i.memo ? { memo: i.memo } : {}),
          });
          have.add(i.title);
          n++;
        }
      } catch (e) {
        if (!(e instanceof SavedLimitError)) throw e;
        toast(t('saved.limit', { max: SAVED_PLACES_MAX }));
        return;
      }
      onOpenChange(false);
      toast(n ? t('wishMenu.toSavedDone', { n }) : t('wishMenu.toSavedNone'));
    }, t('common.failed'));

  const row = (Icon: LucideIcon, label: string, desc: string, onClick: () => void) => (
    <button
      type="button"
      onClick={onClick}
      className="flex w-full items-start gap-3 rounded-btn py-3 text-left"
    >
      <Icon aria-hidden="true" className="mt-0.5 size-5 text-fg-sub" />
      <span className="flex flex-col">
        <span className="text-body-1">{label}</span>
        <span className="text-caption text-fg-muted">{desc}</span>
      </span>
    </button>
  );

  return (
    <BottomSheet open={open} onOpenChange={onOpenChange} title={title}>
      {canEdit &&
        places.length > 0 &&
        row(CalendarRange, t('wishMenu.spread'), t('wishMenu.spreadDesc'), () =>
          onSwitch('wish-spread'),
        )}
      {canEdit &&
        row(Heart, t('wishMenu.fromSaved'), t('wishMenu.fromSavedDesc'), () =>
          onSwitch('wish-saved'),
        )}
      {places.length > 0 &&
        row(MapIcon, t('wishMenu.map'), t('wishMenu.mapDesc'), () => {
          onOpenChange(false);
          onMap();
        })}
      {places.length > 0 &&
        row(HeartPlus, t('wishMenu.toSaved'), t('wishMenu.toSavedDesc'), saveAll)}
    </BottomSheet>
  );
}
