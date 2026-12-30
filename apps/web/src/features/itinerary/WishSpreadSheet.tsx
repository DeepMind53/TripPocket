import {
  dayNumberOf,
  formatDistance,
  type ItineraryItem,
  type LocalDate,
  type Trip,
} from '@trippocket/shared';
import { atomic } from '../../data/repositories/atomic';
import { itemRepo } from '../../data/repositories/itemRepo';
import { spreadWish } from '../../domain/wishSpread';
import { useTranslation } from '../../i18n';
import { runWithToast } from '../../shared/lib/runWithToast';
import { BottomSheet, Button, snackbar } from '../../shared/ui';

/**
 * 가고 싶은 곳 메뉴 [가까운 날에 나눠 넣기] (2026-12-17 사용자 요청): 어느 날로 갈지 먼저 보여 주고 [옮기기].
 * 옮긴 곳은 그날 맨 뒤에 — [되돌리기]로 가고 싶은 곳에 돌려놓는다
 */
export function WishSpreadSheet({
  open,
  onOpenChange,
  trip,
  items,
  planOn,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  trip: Trip;
  /** 여행 일정 전부 */
  items: readonly ItineraryItem[];
  /** 그날 보이는 대안 플랜 — 옮긴 일정이 그 플랜에 들어가 바로 보이게 */
  planOn: (date: LocalDate) => string | undefined;
}) {
  const { t } = useTranslation();
  const wish = items.filter((i) => i.date === null && i.kind !== 'note');
  const days = new Map<LocalDate, ItineraryItem[]>();
  for (const i of items) if (i.date) days.set(i.date, [...(days.get(i.date) ?? []), i]);
  const { moves, skipped } = spreadWish(wish, days);
  const title = (id: string) => wish.find((w) => w.id === id)?.title ?? '';
  const dayOf = (d: LocalDate) =>
    t('plan.dayN', { n: dayNumberOf(trip.startDate, trip.endDate, d) ?? 1 });

  const apply = () =>
    void runWithToast(async () => {
      await atomic(async () => {
        for (const m of moves)
          await itemRepo.move(m.id, m.date, Number.MAX_SAFE_INTEGER, { planId: planOn(m.date) });
      });
      onOpenChange(false);
      snackbar(t('wishMenu.spreadDone', { n: moves.length }), {
        label: t('common.undo'),
        onAction: () =>
          void atomic(async () => {
            for (const m of moves)
              await itemRepo.move(m.id, null, (await itemRepo.listByDay(trip.id, null)).length);
          }),
      });
    }, t('common.failed'));

  return (
    <BottomSheet open={open} onOpenChange={onOpenChange} title={t('wishMenu.spread')}>
      <div className="flex flex-col gap-3 pb-2">
        {moves.length === 0 ? (
          <p className="text-body-2 whitespace-pre-line text-fg-sub">{t('wishMenu.spreadNone')}</p>
        ) : (
          <ul className="flex flex-col divide-y divide-line">
            {moves.map((m) => (
              <li key={m.id} className="flex flex-col py-2">
                <span className="text-body-2 font-medium">{title(m.id)}</span>
                <span className="tabular text-caption text-fg-muted">
                  {t('wishMenu.spreadRow', {
                    day: dayOf(m.date),
                    near: m.near,
                    km: formatDistance(m.km),
                  })}
                </span>
              </li>
            ))}
          </ul>
        )}
        {skipped.length > 0 && (
          <p className="text-caption text-fg-muted">
            {t('wishMenu.spreadSkip', { n: skipped.length })}
          </p>
        )}
        {moves.length > 0 && (
          <Button size="lg" onClick={apply}>
            {t('wishMenu.spreadApply', { n: moves.length })}
          </Button>
        )}
      </div>
    </BottomSheet>
  );
}
