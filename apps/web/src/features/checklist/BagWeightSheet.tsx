import type { ChecklistItem } from '@trippocket/shared';
import { useState } from 'react';
import { checklistRepo } from '../../data/repositories/checklistRepo';
import { bagTotal, formatWeight, parseWeight } from '../../domain/labWorld';
import { useTranslation } from '../../i18n';
import { BottomSheet, Chip } from '../../shared/ui';

/** 고를 수 있는 수하물 한도 (kg) — 기내 7 · 저비용 15·20 · 일반석 23 · 상위 좌석 32 */
const LIMITS = [7, 15, 20, 23, 32];
const KEY = 'tp-bag-limit';

function loadLimit(tripId: string): number {
  try {
    const v = (JSON.parse(localStorage.getItem(KEY) ?? '{}') as Record<string, unknown>)[tripId];
    return typeof v === 'number' && LIMITS.includes(v) ? v : 23;
  } catch {
    return 23;
  }
}
function saveLimit(tripId: string, kg: number): void {
  try {
    const all = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Record<string, number>;
    localStorage.setItem(KEY, JSON.stringify({ ...all, [tripId]: kg }));
  } catch {
    // 저장 못 해도 이번에는 적용
  }
}

/**
 * 실험실 "짐 무게 어림" (2026-12-14): 저장한 준비물마다 무게를 적으면 모두 더해 고른 수하물 한도와 비교.
 * 무게는 준비물에 저장(동기화), 한도는 이 기기에 여행마다
 */
export function BagWeightSheet({
  open,
  onOpenChange,
  tripId,
  items,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  tripId: string;
  items: readonly ChecklistItem[];
}) {
  const { t } = useTranslation();
  const [limit, setLimit] = useState(() => loadLimit(tripId));
  const total = bagTotal(items.map((i) => i.weightG));
  const over = total - limit * 1000;
  return (
    <BottomSheet
      open={open}
      onOpenChange={onOpenChange}
      title={t('labx.bagButton')}
      autoFocusInput={false}
    >
      <div className="flex flex-col gap-4">
        <div className="flex flex-col gap-1">
          <p aria-live="polite" className="tabular text-body-1 font-semibold">
            {t('labx.bagTotal', { total: formatWeight(total), limit: `${limit}kg` })}
          </p>
          {over > 0 && (
            <p className="text-caption text-danger">
              {t('labx.bagOver', { over: formatWeight(over) })}
            </p>
          )}
        </div>
        <div
          className="flex flex-wrap items-center gap-2"
          role="group"
          aria-label={t('labx.bagLimit')}
        >
          <span className="text-caption font-medium text-fg-sub">{t('labx.bagLimit')}</span>
          {LIMITS.map((kg) => (
            <Chip
              key={kg}
              selected={kg === limit}
              onClick={() => {
                setLimit(kg);
                saveLimit(tripId, kg);
              }}
            >
              {t('labx.bagLimitKg', { n: kg })}
            </Chip>
          ))}
        </div>
        {items.length === 0 ? (
          <p className="text-body-2 text-fg-muted">{t('labx.bagNoItems')}</p>
        ) : (
          <ul className="flex flex-col divide-y divide-line">
            {items.map((i) => (
              <WeightRow key={i.id} item={i} />
            ))}
          </ul>
        )}
      </div>
    </BottomSheet>
  );
}

function WeightRow({ item }: { item: ChecklistItem }) {
  const { t } = useTranslation();
  const [text, setText] = useState(item.weightG ? formatWeight(item.weightG) : '');
  const commit = () => {
    const g = text.trim() ? parseWeight(text) : undefined;
    if (text.trim() && g === undefined) {
      setText(item.weightG ? formatWeight(item.weightG) : '');
      return;
    }
    if (g !== item.weightG) void checklistRepo.setWeight(item.id, g);
    setText(g ? formatWeight(g) : '');
  };
  return (
    <li className="flex min-h-12 items-center gap-3">
      <span className="min-w-0 flex-1 truncate text-body-2">{item.text}</span>
      <input
        aria-label={t('labx.bagWeightOf', { name: item.text })}
        inputMode="decimal"
        placeholder={t('labx.bagPlaceholder')}
        value={text}
        onChange={(e) => setText(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
        className="tabular h-10 w-32 rounded-btn border border-line bg-bg-subtle px-3 text-body-2 outline-none focus:border-primary"
      />
    </li>
  );
}
