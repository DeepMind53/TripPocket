import type { ItineraryItem, Trip } from '@trippocket/shared';
import { useState } from 'react';
import { useSavedPlaces } from '../../data/hooks';
import { atomic } from '../../data/repositories/atomic';
import { itemRepo } from '../../data/repositories/itemRepo';
import { useTranslation } from '../../i18n';
import { runWithToast } from '../../shared/lib/runWithToast';
import { BottomSheet, Button, toast } from '../../shared/ui';

/**
 * 가고 싶은 곳 메뉴 [저장 탭에서 가져오기] (2026-12-17 사용자 요청): 이 여행 나라에 저장한 곳 중
 * 아직 가고 싶은 곳에 없는 것을 골라 한 번에 넣는다 (이름·종류·주소·좌표·메모)
 */
export function WishSavedSheet({
  open,
  onOpenChange,
  trip,
  items,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  trip: Trip;
  items: readonly ItineraryItem[];
}) {
  const { t } = useTranslation();
  const countries = trip.destinations.flatMap((d) => (d.countryCode ? [d.countryCode] : []));
  const have = new Set(items.filter((i) => i.date === null).map((i) => i.title));
  const list = (useSavedPlaces() ?? []).filter(
    (p) => p.countryCode && countries.includes(p.countryCode) && !have.has(p.name),
  );
  const [picked, setPicked] = useState<ReadonlySet<string>>(new Set());
  const toggle = (id: string) =>
    setPicked((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });

  const apply = () =>
    void runWithToast(async () => {
      const chosen = list.filter((p) => picked.has(p.id));
      await atomic(async () => {
        for (const p of chosen)
          await itemRepo.create({
            tripId: trip.id,
            date: null,
            kind: p.kind,
            title: p.name,
            place: {
              name: p.name,
              ...(p.address ? { address: p.address } : {}),
              ...(p.coords ? { coords: p.coords } : {}),
              ...(p.coordsSource ? { coordsSource: p.coordsSource } : {}),
              ...(p.coordsFetchedAt ? { coordsFetchedAt: p.coordsFetchedAt } : {}),
              ...(p.googlePlaceId ? { googlePlaceId: p.googlePlaceId } : {}),
              ...(p.naverPlaceUrl ? { naverPlaceUrl: p.naverPlaceUrl } : {}),
            },
            ...(p.memo ? { memo: p.memo } : {}),
          });
      });
      setPicked(new Set());
      onOpenChange(false);
      toast(t('wishMenu.savedDone', { n: chosen.length }));
    }, t('common.failed'));

  return (
    <BottomSheet open={open} onOpenChange={onOpenChange} title={t('wishMenu.fromSaved')}>
      <div className="flex flex-col gap-3 pb-2">
        {list.length === 0 ? (
          <p className="text-body-2 text-fg-sub">{t('wishMenu.savedNone')}</p>
        ) : (
          <ul className="flex flex-col divide-y divide-line">
            {list.map((p) => (
              <li key={p.id}>
                <label className="flex min-h-12 items-center gap-3 py-2">
                  <input
                    type="checkbox"
                    checked={picked.has(p.id)}
                    onChange={() => toggle(p.id)}
                    className="size-5 shrink-0 accent-[var(--tp-primary)]"
                  />
                  <span className="flex min-w-0 flex-col">
                    <span className="truncate text-body-2 font-medium">{p.name}</span>
                    {p.address && (
                      <span className="truncate text-caption text-fg-muted">{p.address}</span>
                    )}
                  </span>
                </label>
              </li>
            ))}
          </ul>
        )}
        {list.length > 0 && (
          <Button size="lg" disabled={picked.size === 0} onClick={apply}>
            {t('wishMenu.savedApply', { n: picked.size })}
          </Button>
        )}
      </div>
    </BottomSheet>
  );
}
