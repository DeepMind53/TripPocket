import { Sparkles } from 'lucide-react';
import { useTranslation } from '../../../i18n';
import { CONCEPT_PACKING } from '../../../domain/conceptPacking';

/** 실험실 [샘플]: 컨셉 맞춤 준비물 (2026-12-14) */
const note = 'text-caption whitespace-pre-line text-fg-sub';

export function ConceptPackingSample() {
  const { t } = useTranslation();
  return (
    <div className="flex flex-col gap-3">
      <span className="inline-flex h-10 items-center gap-1.5 self-start rounded-btn bg-bg-subtle px-3 text-body-2 font-medium">
        <Sparkles aria-hidden="true" className="size-4" />
        {t('labPrep.conceptButton', { concept: t('tripCover.c.rest') })}
      </span>
      <ul className="flex flex-col divide-y divide-line rounded-card border border-line">
        {CONCEPT_PACKING.rest.slice(0, 4).map((x) => (
          <li key={x} className="px-3 py-2 text-body-2">
            {x}
          </li>
        ))}
      </ul>
      <p className={note}>{t('labPrep.sampleConcept')}</p>
    </div>
  );
}
