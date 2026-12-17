import { TRANSIT_LEG_MODES, type ItineraryItem, type LegMode } from '@trippocket/shared';
import { useState } from 'react';
import { itemRepo } from '../../data/repositories/itemRepo';
import { useTripBookings } from '../../data/hooks';
import { legModesOf, legModesPatch, rentalCarOn } from '../../domain/legModes';
import { useTranslation } from '../../i18n';
import { cn } from '../../shared/lib/cn';
import { runWithToast } from '../../shared/lib/runWithToast';
import { BottomSheet } from '../../shared/ui';
import { LEG_MODE_ICON, LEG_MODES } from './legModes';

const isTransit = (m: LegMode) => (TRANSIT_LEG_MODES as readonly string[]).includes(m);

/**
 * 일정 사이 이동 수단 고르기 (사용자 요청 2026-12-06): 선 아이콘 + 이름, 고른 것은 강조.
 * 버스·지하철·기차는 여러 개를 함께 (그 조합으로 가장 빠른 길을 잰다, 2026-12-07) — [확인]으로 닫는다.
 * 나머지는 누르면 그것 하나로 바로 닫는다. 고른 값은 도착하는 일정에 — 일행과도 같이 보인다
 */
export function LegModeSheet({ item, onClose }: { item: ItineraryItem; onClose: () => void }) {
  const { t } = useTranslation();
  const [picked, setPicked] = useState<LegMode[]>(() => legModesOf(item));
  // 자차는 늘, 렌터카는 그날 렌터카 예약이 있을 때만 "렌터카 (차종)"으로 (2026-12-17 사용자 요청)
  const rental = rentalCarOn(useTripBookings(item.tripId) ?? [], item.date);
  const shown = LEG_MODES.filter((m) => m !== 'rental' || rental || picked.includes(m));
  const label = (m: LegMode) =>
    m === 'rental' && rental ? t('legMode.rentalModel', { model: rental }) : t(`legMode.${m}`);
  const save = (modes: LegMode[]) =>
    void runWithToast(async () => {
      await itemRepo.update(item.id, legModesPatch(modes));
      onClose();
    }, t('common.failed'));
  const tap = (m: LegMode) => {
    if (!isTransit(m)) return save([m]);
    // 대중교통끼리만 함께 — 다른 수단이 골라져 있었으면 새로 시작
    const base = picked.filter(isTransit);
    setPicked(base.includes(m) ? base.filter((x) => x !== m) : [...base, m]);
  };
  const transitPicked = picked.some(isTransit);
  return (
    <BottomSheet
      open
      onOpenChange={(o) => !o && onClose()}
      title={t('legMode.title')}
      description={t('legMode.multi')}
      autoFocusInput={false}
    >
      <div className="flex flex-col gap-3 pb-2">
        <ul className="grid grid-cols-3 gap-2">
          {shown.map((m) => {
            const Icon = LEG_MODE_ICON[m];
            const on = picked.includes(m);
            return (
              <li key={m}>
                <button
                  type="button"
                  aria-pressed={on}
                  onClick={() => tap(m)}
                  className={cn(
                    'flex w-full flex-col items-center gap-1.5 rounded-card border py-3',
                    on ? 'border-primary bg-primary-weak text-primary' : 'border-line bg-surface',
                  )}
                >
                  <Icon aria-hidden="true" className="size-6" />
                  <span className="max-w-full truncate px-1 text-caption font-medium">
                    {label(m)}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
        {transitPicked && (
          <button
            type="button"
            onClick={() => save(picked.filter(isTransit))}
            className="h-12 rounded-btn bg-primary text-body-1 font-semibold text-on-primary"
          >
            {t('legMode.done')}
          </button>
        )}
        {legModesOf(item).length > 0 && (
          <button
            type="button"
            onClick={() => save([])}
            className="min-h-10 self-center text-caption text-fg-muted"
          >
            {t('legMode.clear')}
          </button>
        )}
      </div>
    </BottomSheet>
  );
}
