import { Check } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from '../../i18n';
import { cn } from '../../shared/lib/cn';
import { CHECKOUT_ITEMS, type CheckoutItem } from '../../domain/checkoutItems';

const keyOf = (date: string, name: string) => `tp-checkout:${date}:${name}`;

function load(key: string): CheckoutItem[] {
  try {
    const v = JSON.parse(localStorage.getItem(key) ?? '[]') as unknown;
    return Array.isArray(v) ? CHECKOUT_ITEMS.filter((i) => v.includes(i)) : [];
  } catch {
    return [];
  }
}

/**
 * 실험실 "숙소 떠나기 전 확인" (2026-12-24 5차): 체크아웃 줄 아래 누르는 확인 칩.
 * 이 기기에만 저장 (숙소 이름·날짜마다)
 */
export function CheckoutChecks({ date, name }: { date: string; name: string }) {
  const { t } = useTranslation();
  const key = keyOf(date, name);
  const [done, setDone] = useState<CheckoutItem[]>(() => load(key));
  const toggle = (i: CheckoutItem) => {
    const next = done.includes(i) ? done.filter((x) => x !== i) : [...done, i];
    setDone(next);
    try {
      localStorage.setItem(key, JSON.stringify(next));
    } catch {
      // 저장 못 해도 이번 화면에서는 그대로
    }
  };
  return (
    <div
      role="group"
      aria-label={t('lab5.checkoutTitle', { done: done.length, n: CHECKOUT_ITEMS.length })}
      className="mt-1.5 flex flex-col gap-1.5 px-1"
    >
      <span className="tabular text-caption font-medium text-fg-sub">
        {t('lab5.checkoutTitle', { done: done.length, n: CHECKOUT_ITEMS.length })}
      </span>
      <div className="flex flex-wrap gap-1.5">
        {CHECKOUT_ITEMS.map((i) => {
          const on = done.includes(i);
          return (
            <button
              key={i}
              type="button"
              aria-pressed={on}
              onClick={() => toggle(i)}
              className={cn(
                'flex h-8 items-center gap-1 rounded-full border px-2.5 text-caption',
                on ? 'border-success bg-success/10 text-fg-sub' : 'border-line text-fg-sub',
              )}
            >
              {on && <Check aria-hidden="true" className="size-3.5 text-success" />}
              {t(`lab5.checkoutItem.${i}`)}
            </button>
          );
        })}
      </div>
    </div>
  );
}
