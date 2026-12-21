import { Square, SquareCheck } from 'lucide-react';
import { itemRepo } from '../../data/repositories/itemRepo';
import { useTranslation } from '../../i18n';
import { cn } from '../../shared/lib/cn';

/** 일정 상세 "예약 완료" 체크 (사용자 요청 2026-12-21) — 누르면 바로 저장, 일정 목록 장소명 옆에 [예약완료] */
export function ReservedCheck({ itemId, checked }: { itemId: string; checked: boolean }) {
  const { t } = useTranslation();
  const Icon = checked ? SquareCheck : Square;
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={checked}
      onClick={() => void itemRepo.update(itemId, { reserved: !checked })}
      className={cn(
        'flex min-h-11 shrink-0 items-center gap-1.5 rounded-btn px-2 text-body-2 active:bg-bg-subtle',
        checked ? 'text-primary' : 'text-fg-sub',
      )}
    >
      <Icon aria-hidden="true" className="size-[18px]" />
      {t('detail.reserved')}
    </button>
  );
}
