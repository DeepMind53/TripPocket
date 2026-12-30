import type { ItineraryItem, LocalDate } from '@trippocket/shared';
import { atomic } from '../../data/repositories/atomic';
import { itemRepo } from '../../data/repositories/itemRepo';
import { useTranslation } from '../../i18n';
import { useBottomInset } from '../../shared/hooks/useBottomInset';
import { useRouteSheet } from '../../shared/hooks/useRouteSheet';
import { Button, snackbar } from '../../shared/ui';
import { MoveDaySheet } from './MoveDaySheet';

/**
 * 실험실 "여러 개 골라 옮기기" (multiPick, 2026-12-22): 편집 모드에서 고른 일정을 다른 날 맨 뒤로 한 번에.
 * 알림의 [실행 취소]로 원래 날·자리로 돌린다
 */
export function MultiPickBar({
  ids,
  items,
  days,
  onDone,
  planOn,
}: {
  ids: readonly string[];
  items: readonly ItineraryItem[];
  days: LocalDate[];
  onDone: () => void;
  /** 그날 보이는 대안 플랜 — 옮긴 일정이 그 플랜에 들어가 바로 보이게 */
  planOn?: ((date: LocalDate | null) => string | undefined) | undefined;
}) {
  const { t } = useTranslation();
  const [open, setOpen] = useRouteSheet('multi-move');
  useBottomInset(56 + 72);
  const picked = items.filter((i) => ids.includes(i.id));

  async function moveTo(date: LocalDate | null) {
    // 원래 자리 (실행 취소용): 날마다 앞에서부터
    const before = picked.map((i) => ({
      id: i.id,
      date: i.date,
      planId: i.planId,
      among: items.filter((x) => x.date === i.date).map((x) => x.id),
      index: items.filter((x) => x.date === i.date).findIndex((x) => x.id === i.id),
    }));
    const planId = planOn?.(date);
    await atomic(async () => {
      for (const i of picked) await itemRepo.move(i.id, date, Number.MAX_SAFE_INTEGER, { planId });
    });
    setOpen(false);
    onDone();
    snackbar(t('multiPick.moved', { n: picked.length }), {
      label: t('common.undo'),
      onAction: () =>
        void atomic(async () => {
          for (const b of [...before].sort((a, z) => a.index - z.index))
            await itemRepo.move(b.id, b.date, b.index, b);
        }),
    });
  }

  return (
    <>
      <div
        role="region"
        data-bottom-bar=""
        aria-label={t('multiPick.bar')}
        className="tp-above-tabbar fixed inset-x-0 z-30 mx-auto flex w-full max-w-[560px] items-center gap-2 px-4"
      >
        <Button variant="cancel" size="lg" className="flex-1 shadow-card" onClick={onDone}>
          {t('multiPick.clear')}
        </Button>
        <Button size="lg" className="flex-[2] shadow-card" onClick={() => setOpen(true)}>
          {t('multiPick.move', { n: picked.length })}
        </Button>
      </div>
      <MoveDaySheet
        open={open}
        onOpenChange={setOpen}
        days={days}
        items={[...items]}
        current={undefined}
        onPick={(d) => void moveTo(d)}
      />
    </>
  );
}
