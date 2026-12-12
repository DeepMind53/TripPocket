import type { Booking, ItineraryItem, Trip } from '@trippocket/shared';
import { BedDouble, CircleCheck, Circle, MapPin, Plane, X } from 'lucide-react';
import { useState } from 'react';
import { useSettings } from '../../data/settingsStore';
import { firstTripSteps } from '../../domain/labIdeas';
import { useTranslation } from '../../i18n';
import { cn } from '../../shared/lib/cn';

const KEY = 'tp-first-guide-hidden';

function hiddenTrips(): string[] {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? '[]') as unknown;
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

/**
 * 실험실 "첫 여행 시작 안내" (2026-12-11): 일정 화면 위 3단계 (항공 → 숙소 → 첫 일정). 하면 체크, 셋 다 하면 사라진다.
 * [닫기]는 이 여행만 이 기기에서 숨긴다
 */
export function FirstTripGuide({
  trip,
  bookings,
  items,
  canEdit,
  onBookings,
  onAddPlan,
}: {
  trip: Trip;
  bookings: readonly Booking[];
  items: readonly ItineraryItem[];
  canEdit: boolean;
  onBookings: () => void;
  onAddPlan: () => void;
}) {
  const { t } = useTranslation();
  const on = useSettings((st) => st.firstTripGuide);
  const [hidden, setHidden] = useState(() => hiddenTrips().includes(trip.id));
  if (!on || !canEdit || hidden) return null;
  const done = firstTripSteps(bookings, items);
  if (done.flight && done.lodging && done.plan) return null;
  const steps = [
    { key: 'flight', icon: Plane, label: t('idea.guideFlight'), ok: done.flight, go: onBookings },
    {
      key: 'lodging',
      icon: BedDouble,
      label: t('idea.guideLodging'),
      ok: done.lodging,
      go: onBookings,
    },
    { key: 'plan', icon: MapPin, label: t('idea.guidePlan'), ok: done.plan, go: onAddPlan },
  ];
  return (
    <section
      aria-label={t('idea.guideTitle')}
      className="flex flex-col gap-1 rounded-card border border-line bg-surface p-3"
    >
      <div className="flex items-center justify-between">
        <h2 className="text-body-2 font-semibold">{t('idea.guideTitle')}</h2>
        <button
          type="button"
          aria-label={t('idea.guideHide')}
          onClick={() => {
            setHidden(true);
            try {
              localStorage.setItem(KEY, JSON.stringify([...hiddenTrips(), trip.id].slice(-50)));
            } catch {
              // 저장 못 해도 이번에는 숨김
            }
          }}
          className="grid size-9 place-items-center text-fg-muted"
        >
          <X aria-hidden="true" className="size-4" />
        </button>
      </div>
      <ol className="flex flex-col">
        {steps.map((s, i) => {
          const Icon = s.icon;
          const Mark = s.ok ? CircleCheck : Circle;
          return (
            <li key={s.key}>
              <button
                type="button"
                disabled={s.ok}
                onClick={s.go}
                className="flex min-h-10 w-full items-center gap-2 text-left text-body-2"
              >
                <Mark
                  aria-hidden="true"
                  className={cn('size-5 shrink-0', s.ok ? 'text-primary' : 'text-fg-muted')}
                />
                <Icon aria-hidden="true" className="size-4 shrink-0 text-fg-sub" />
                <span className={cn(s.ok && 'text-fg-muted line-through')}>
                  {i + 1}. {s.label}
                </span>
                {s.ok && <span className="sr-only">{t('idea.guideDone')}</span>}
              </button>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
