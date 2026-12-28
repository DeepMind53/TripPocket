import {
  cycleFact,
  LODGING_FACT_GROUPS,
  type LodgingFactGroup,
  type LodgingFacts,
} from '@trippocket/shared';
import { Check, X } from 'lucide-react';
import { useTranslation } from '../../i18n';
import { cn } from '../../shared/lib/cn';

const GROUPS = Object.keys(LODGING_FACT_GROUPS) as LodgingFactGroup[];

/** 숙소 후기 세부 항목 고르기 (2026-12-28 사용자 요청): 누를 때마다 있음 → 없음 → 모름 */
export function LodgingFactsField({
  facts,
  domestic,
  onChange,
}: {
  facts: LodgingFacts;
  /** 국내 숙소는 "한국 플러그"를 묻지 않는다 */
  domestic: boolean;
  onChange: (facts: LodgingFacts) => void;
}) {
  const { t } = useTranslation();
  return (
    <section aria-label={t('review.facts')} className="flex flex-col gap-2.5">
      <p className="flex flex-wrap items-baseline gap-x-2 text-body-2 font-medium">
        {t('review.facts')}
        <span className="text-caption font-normal text-fg-muted">{t('review.factsHint')}</span>
      </p>
      {GROUPS.map((g) => (
        <div
          key={g}
          role="group"
          aria-label={t(`review.factGroup.${g}`)}
          className="flex flex-col gap-1.5"
        >
          <span className="text-caption text-fg-muted">{t(`review.factGroup.${g}`)}</span>
          <div className="flex flex-wrap gap-1.5">
            {LODGING_FACT_GROUPS[g].map((id) => {
              if (id === 'krPlug' && domestic) return null;
              const v = facts[id];
              const name = t(`review.fact.${id}`);
              return (
                <button
                  key={id}
                  type="button"
                  aria-label={`${name} ${t(v === undefined ? 'review.factUnknown' : v ? 'review.factYes' : 'review.factNo')}`}
                  onClick={() => onChange(cycleFact(facts, id))}
                  className={cn(
                    'flex h-9 items-center gap-1 rounded-full border px-3 text-caption font-medium',
                    v === undefined && 'border-line text-fg-sub',
                    v === true && 'border-primary bg-primary-weak text-primary',
                    v === false && 'border-line bg-bg-subtle text-fg-muted line-through',
                  )}
                >
                  {v === true && <Check aria-hidden="true" className="size-3.5" />}
                  {v === false && <X aria-hidden="true" className="size-3.5" />}
                  {name}
                </button>
              );
            })}
          </div>
        </div>
      ))}
    </section>
  );
}
