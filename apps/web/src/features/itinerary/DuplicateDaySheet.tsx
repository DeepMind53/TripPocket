import { getTripDays, type ItineraryItem, type LocalDate, type Trip } from '@trippocket/shared';
import { useState } from 'react';
import { useTrips } from '../../data/hooks';
import { atomic } from '../../data/repositories/atomic';
import { itemRepo } from '../../data/repositories/itemRepo';
import { canEditTrip } from '../../data/tripRoles';
import { useTranslation } from '../../i18n';
import { formatMonthDay } from '../../shared/lib/dateFormat';
import { BottomSheet, snackbar, toast } from '../../shared/ui';
import { dayColor } from './itemKinds';

/**
 * 실험실 "하루 일정 복제" (사용자 요청 2026-10-26): 날짜 메뉴에서 그날 일정을 다른 날·다른 여행으로.
 * 고칠 수 있는 여행만 고를 수 있고, 고른 날의 맨 뒤에 붙는다
 */
export function DuplicateDaySheet({
  open,
  onOpenChange,
  trip,
  from,
  items,
  undo = false,
  planOn,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  trip: Trip;
  /** 복제할 날 (가고 싶은 곳이면 null) */
  from: LocalDate | null;
  items: readonly ItineraryItem[];
  /** 실험실 "실행 취소 넓히기": 알림에서 복제한 일정을 지운다 */
  undo?: boolean;
  /** 그날 보이는 대안 플랜 — 옮긴 일정이 그 플랜에 들어가 바로 보이게 */
  planOn?: (date: LocalDate) => string | undefined;
}) {
  const { t } = useTranslation();
  const trips = (useTrips() ?? []).filter((tr) => canEditTrip(tr.id));
  const [targetId, setTargetId] = useState(trip.id);
  const target = trips.find((tr) => tr.id === targetId) ?? trip;
  const days = getTripDays(target.startDate, target.endDate);

  async function pick(date: LocalDate) {
    const before = new Set((await itemRepo.listByDay(target.id, date)).map((i) => i.id));
    const n = await itemRepo.duplicate(
      items,
      target.id,
      date,
      target.id === trip.id ? planOn?.(date) : undefined,
    );
    onOpenChange(false);
    if (!undo) {
      toast(t('duplicate.done', { n }));
      return;
    }
    const added = (await itemRepo.listByDay(target.id, date)).filter((i) => !before.has(i.id));
    snackbar(t('duplicate.done', { n }), {
      label: t('common.undo'),
      onAction: () =>
        void atomic(async () => {
          for (const i of added) await itemRepo.softDelete(i.id);
        }),
    });
  }

  return (
    <BottomSheet open={open} onOpenChange={onOpenChange} title={t('duplicate.title')}>
      <div className="flex flex-col gap-3">
        {trips.length > 1 && (
          <label className="flex flex-col gap-1">
            <span className="text-caption font-medium text-fg-sub">{t('duplicate.trip')}</span>
            <select
              value={target.id}
              onChange={(e) => setTargetId(e.target.value)}
              className="h-11 rounded-btn border border-line bg-surface px-3 text-body-2"
            >
              {trips.map((tr) => (
                <option key={tr.id} value={tr.id}>
                  {`${tr.cover.emoji ?? ''} ${tr.title}`.trim()}
                </option>
              ))}
            </select>
          </label>
        )}
        <ul className="flex flex-col divide-y divide-line">
          {days.map((d, i) => {
            const same = target.id === trip.id && d === from;
            return (
              <li key={d}>
                <button
                  type="button"
                  disabled={same}
                  onClick={() => void pick(d)}
                  className="flex min-h-12 w-full items-center gap-3 px-1 text-left disabled:opacity-50"
                >
                  <span
                    aria-hidden="true"
                    className="size-2.5 rounded-full"
                    style={{ background: dayColor(i) }}
                  />
                  <span className="tabular flex-1 text-body-2 font-medium">
                    {t('plan.dayHeader', { n: i + 1, date: formatMonthDay(d) })}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      </div>
    </BottomSheet>
  );
}
