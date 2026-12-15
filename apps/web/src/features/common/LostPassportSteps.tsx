import { ChevronDown, ExternalLink } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from '../../i18n';
import { cn } from '../../shared/lib/cn';

/** 외교부 해외안전여행 "위기상황별 대처매뉴얼 — 분실/도난" (확인일 CHECKED_AT — 월간 갱신 때 다시 확인) */
const SOURCE_URL = 'https://www.0404.go.kr/bbs/contsPst/MST0000000000125/25/detail#tab01';
const CHECKED_AT = '2026-12-15';

const STEPS = [
  ['police', 'policeSub'],
  ['mission', 'missionSub'],
  ['reissue', 'reissueSub'],
  ['docs', 'docsSub'],
] as const;

/**
 * 실험실 "여권 잃었을 때" (2026-12-15): 긴급 연락처 안 접힌 단계 안내.
 * 앱에 든 글자라 오프라인에서도 보인다. 공관 번호는 위 재외공관 연락처를 쓰게 안내
 */
export function LostPassportSteps({ defaultOpen = false }: { defaultOpen?: boolean }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(defaultOpen);
  return (
    <section className="flex flex-col rounded-card border border-line">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className="flex min-h-12 items-center gap-2 px-3 text-left text-body-1 font-semibold"
      >
        <span className="flex-1">{t('lab3.lostPassportSteps.title')}</span>
        <ChevronDown
          aria-hidden="true"
          className={cn('size-4 text-fg-muted transition-transform', open && 'rotate-180')}
        />
      </button>
      {open && (
        <div className="flex flex-col gap-3 px-3 pb-3">
          <ol className="flex flex-col gap-2.5">
            {STEPS.map(([head, sub], i) => (
              <li key={head} className="flex gap-2.5">
                <span className="tabular flex size-6 shrink-0 items-center justify-center rounded-full bg-bg-subtle text-caption font-semibold text-fg-sub">
                  {i + 1}
                </span>
                <span className="flex min-w-0 flex-col">
                  <span className="text-body-2 font-medium">
                    {t(`lab3.lostPassportSteps.${head}`)}
                  </span>
                  <span className="text-caption whitespace-pre-line text-fg-sub">
                    {t(`lab3.lostPassportSteps.${sub}`)}
                  </span>
                </span>
              </li>
            ))}
          </ol>
          <p className="rounded-btn bg-bg-subtle px-3 py-2 text-caption whitespace-pre-line text-fg-sub">
            {t('lab3.lostPassportSteps.warn')}
          </p>
          <span className="flex flex-wrap items-center justify-between gap-2">
            <a
              href={SOURCE_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="flex min-h-10 items-center gap-1 text-caption font-medium text-primary"
            >
              {t('lab3.lostPassportSteps.source')}
              <ExternalLink aria-hidden="true" className="size-3.5" />
            </a>
            <span className="text-micro text-fg-muted">
              {t('lab3.lostPassportSteps.checked', { date: CHECKED_AT })}
            </span>
          </span>
        </div>
      )}
    </section>
  );
}
