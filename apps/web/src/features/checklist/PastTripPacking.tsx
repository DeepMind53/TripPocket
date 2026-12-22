import { useLiveQuery } from 'dexie-react-hooks';
import { History } from 'lucide-react';
import { useTrips } from '../../data/hooks';
import { useLab } from '../../data/labsStore';
import { checklistRepo, type NewChecklistEntry } from '../../data/repositories/checklistRepo';
import { useTranslation } from '../../i18n';

/** 보여 줄 지난 여행 수 */
const MAX = 5;

/**
 * 실험실 "지난 여행 준비물" (pastTripPacking, 2026-12-22): 템플릿 시트 위에 다른 여행 준비물 목록(최근 5개).
 * 고르면 그 준비물을 지금 목록에 넣는다 (이미 있는 것은 빼고 — 템플릿 적용과 같음, 체크는 풀린 채로)
 */
export function PastTripPacking({
  tripId,
  onApply,
}: {
  tripId: string;
  onApply: (entries: NewChecklistEntry[]) => void;
}) {
  const { t } = useTranslation();
  const on = useLab('pastTripPacking');
  const trips = useTrips();
  const others = on
    ? (trips ?? [])
        .filter((tr) => tr.id !== tripId)
        .sort((a, z) => z.startDate.localeCompare(a.startDate))
    : [];
  const lists = useLiveQuery(
    async () =>
      Promise.all(
        others.map(async (tr) => ({ trip: tr, items: await checklistRepo.list(tr.id, 'packing') })),
      ),
    [others.map((tr) => tr.id).join(',')],
  );
  const shown = (lists ?? []).filter((l) => l.items.length > 0).slice(0, MAX);
  if (!on || shown.length === 0) return null;
  return (
    <section aria-label={t('pastPacking.title')} className="flex flex-col gap-1">
      <h3 className="flex items-center gap-1.5 text-caption font-medium text-fg-muted">
        <History aria-hidden="true" className="size-4" />
        {t('pastPacking.title')}
      </h3>
      <ul className="flex flex-col divide-y divide-line">
        {shown.map(({ trip, items }) => (
          <li key={trip.id}>
            <button
              type="button"
              onClick={() =>
                onApply(
                  items.map((i) => ({
                    text: i.text,
                    ...(i.category ? { category: i.category } : {}),
                  })),
                )
              }
              aria-label={t('pastPacking.apply', { name: trip.title })}
              className="flex min-h-12 w-full items-center gap-3 text-left"
            >
              <span className="min-w-0 flex-1 truncate text-body-1">
                {`${trip.cover.emoji ?? ''} ${trip.title}`.trim()}
              </span>
              <span className="tabular shrink-0 text-caption text-fg-muted">
                {t('checklist.templateCount', { n: items.length })}
              </span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
