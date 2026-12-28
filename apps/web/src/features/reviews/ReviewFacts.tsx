import type { FactSummary } from '@trippocket/shared';
import { useState } from 'react';
import { useTranslation } from '../../i18n';

const FIRST = 5;

/** 숙소 세부 항목 모음 (2026-12-28): "USB-C  있음 4명 · 없음 1명  2026.12" — 많이 답한 것부터 5개, 누르면 전부 */
export function ReviewFacts({ facts }: { facts: readonly FactSummary[] | undefined }) {
  const { t } = useTranslation();
  const [all, setAll] = useState(false);
  if (!facts?.length) return null;
  const shown = all ? facts : facts.slice(0, FIRST);
  return (
    <section
      aria-label={t('review.facts')}
      className="flex flex-col gap-1 rounded-card bg-bg-subtle px-3 py-2.5 text-caption"
    >
      <ul className="flex flex-col gap-1">
        {shown.map((f) => (
          <li key={f.id} className="tabular flex items-baseline gap-2">
            <span className="min-w-0 flex-1">{t(`review.fact.${f.id}`)}</span>
            <span className="font-medium">
              {[
                f.yes > 0 && t('review.factYesN', { n: f.yes }),
                f.no > 0 && t('review.factNoN', { n: f.no }),
              ]
                .filter(Boolean)
                .join(' · ')}
            </span>
            <span className="text-micro text-fg-muted">
              <span className="sr-only">{t('review.factLast')} </span>
              {f.lastOn.slice(0, 7).replace('-', '.')}
            </span>
          </li>
        ))}
      </ul>
      {!all && facts.length > FIRST && (
        <button
          type="button"
          onClick={() => setAll(true)}
          className="min-h-9 self-start font-medium text-primary"
        >
          {t('review.factsMore', { n: facts.length - FIRST })}
        </button>
      )}
    </section>
  );
}
