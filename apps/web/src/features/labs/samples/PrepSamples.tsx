import { ExternalLink, Search, Sparkles } from 'lucide-react';
import { useTranslation } from '../../../i18n';
import { CONCEPT_PACKING } from '../../../domain/conceptPacking';

/** 실험실 2차 [샘플]: 컨셉 맞춤 준비물·온라인 체크인 열림·빠른 시각·초성으로 찾기 (2026-12-14) */
const note = 'text-caption whitespace-pre-line text-fg-sub';
const pill =
  'tabular inline-flex h-9 items-center rounded-full border px-3 text-caption font-medium';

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

export function CheckinOpenSample() {
  const { t } = useTranslation();
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-col gap-0.5 rounded-card border border-line px-4 py-2 text-caption">
        <span className="text-body-2 font-semibold">{t('labPrep.sampleFlight')}</span>
        <span className="font-medium text-fg">{t('labPrep.checkinOpen')}</span>
        <span className="flex items-center justify-between gap-2 text-fg-muted">
          <span className="tabular">{t('labPrep.checkinLeft', { h: 21 })}</span>
          <span className="inline-flex items-center gap-1 font-medium text-primary">
            {t('labPrep.checkinSearch')}
            <ExternalLink aria-hidden="true" className="size-3.5" />
          </span>
        </span>
      </div>
      <p className={note}>{t('labPrep.sampleCheckin')}</p>
    </div>
  );
}

export function QuickTimesSample() {
  const { t } = useTranslation();
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap gap-2">
        <span className={`${pill} border-line text-fg-sub`}>{t('labPrep.quickAfterPrev')}</span>
        {['09:00', '12:00', '15:00', '18:00'].map((v, i) => (
          <span
            key={v}
            className={`${pill} ${i === 1 ? 'border-primary bg-primary-weak text-primary' : 'border-line text-fg-sub'}`}
          >
            {v}
          </span>
        ))}
      </div>
      <p className={note}>{t('labPrep.sampleQuick')}</p>
    </div>
  );
}

export function ChosungSearchSample() {
  const { t } = useTranslation();
  return (
    <div className="flex flex-col gap-3">
      <span className="flex h-12 items-center gap-2 rounded-btn border border-line bg-bg-subtle px-3 text-body-1">
        <Search aria-hidden="true" className="size-4 text-fg-muted" />
        {t('labPrep.sampleQuery')}
      </span>
      <span className="rounded-card bg-bg-subtle px-3 py-2.5 text-body-2 font-semibold">
        {t('labPrep.sampleCity')}
      </span>
      <p className={note}>{t('labPrep.sampleChosung')}</p>
    </div>
  );
}
