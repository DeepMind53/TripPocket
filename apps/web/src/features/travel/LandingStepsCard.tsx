import { ChevronRight, Circle, CircleCheck } from 'lucide-react';
import type { ReactNode } from 'react';
import { LANDING_STEPS, type LandingStep } from '../../domain/landingFirstHour';
import { useTranslation } from '../../i18n';
import { cn } from '../../shared/lib/cn';

export type LandingAction = { href: string } | { onClick: () => void };

/**
 * 실험실 "도착 첫 한 시간" 카드 모양 (2026-12-15): 4단계 순서 + 체크. 다 하면 한 줄로 접힌다.
 * 상태·저장은 부르는 쪽(LandingFirstHour), [샘플]도 이 부품을 그대로 쓴다
 */
export function LandingStepsCard({
  done,
  onToggle,
  actions,
  extra,
  folded,
  onUnfold,
}: {
  done: ReadonlySet<LandingStep>;
  onToggle: (step: LandingStep) => void;
  /** 단계를 누르면 여는 곳 (없으면 체크만) */
  actions: Partial<Record<LandingStep, LandingAction>>;
  /** 단계 아래 펼친 내용 (교통카드 목록) */
  extra?: Partial<Record<LandingStep, ReactNode>>;
  folded: boolean;
  onUnfold: () => void;
}) {
  const { t } = useTranslation();
  const title = t('lab3.landingFirstHour.title');
  if (folded)
    return (
      <section
        aria-label={title}
        className="flex min-h-12 items-center gap-2 rounded-card bg-bg-subtle px-4 text-caption text-fg-sub"
      >
        <CircleCheck aria-hidden="true" className="size-4 shrink-0 text-primary" />
        <span className="flex-1">{t('lab3.landingFirstHour.done')}</span>
        <button type="button" onClick={onUnfold} className="min-h-10 px-2 font-medium text-primary">
          {t('lab3.landingFirstHour.reopen')}
        </button>
      </section>
    );
  return (
    <section aria-label={title} className="flex flex-col rounded-card bg-bg-subtle px-2 py-2">
      <span className="flex items-center justify-between px-2 pb-1 text-caption font-medium text-fg-muted">
        {title}
        <span className="tabular">
          {t('lab3.landingFirstHour.progress', { done: done.size, total: LANDING_STEPS.length })}
        </span>
      </span>
      <ol className="flex flex-col">
        {LANDING_STEPS.map((s) => {
          const name = t(`lab3.landingFirstHour.step.${s}`);
          const on = done.has(s);
          const a = actions[s];
          const label = cn('flex-1 text-body-2', on ? 'text-fg-muted line-through' : 'font-medium');
          return (
            <li key={s} className="flex flex-col">
              <div className="flex items-center">
                <button
                  type="button"
                  role="checkbox"
                  aria-checked={on}
                  aria-label={name}
                  onClick={() => onToggle(s)}
                  className="flex size-12 shrink-0 items-center justify-center"
                >
                  {on ? (
                    <CircleCheck aria-hidden="true" className="size-5 text-primary" />
                  ) : (
                    <Circle aria-hidden="true" className="size-5 text-fg-muted" />
                  )}
                </button>
                {a ? (
                  <ActionLink action={a} label={t('lab3.landingFirstHour.open', { step: name })}>
                    <span className={label}>{name}</span>
                    <ChevronRight aria-hidden="true" className="size-4 shrink-0 text-fg-muted" />
                  </ActionLink>
                ) : (
                  <span className={cn(label, 'pr-2')}>{name}</span>
                )}
              </div>
              {extra?.[s] && <div className="pb-2 pl-12">{extra[s]}</div>}
            </li>
          );
        })}
      </ol>
    </section>
  );
}

function ActionLink({
  action,
  label,
  children,
}: {
  action: LandingAction;
  label: string;
  children: ReactNode;
}) {
  const cls = 'flex min-h-12 flex-1 items-center gap-2 pr-2 text-left';
  return 'href' in action ? (
    <a
      href={action.href}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={label}
      className={cls}
    >
      {children}
    </a>
  ) : (
    <button type="button" onClick={action.onClick} aria-label={label} className={cls}>
      {children}
    </button>
  );
}
