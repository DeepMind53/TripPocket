import { Check, ChevronDown, CloudSun, Luggage, Search, Shirt } from 'lucide-react';
import type { ReactNode } from 'react';
import type { LabId } from '../../../data/labsStore';
import { useTranslation } from '../../../i18n';
import { cn } from '../../../shared/lib/cn';
import { CHECKOUT_ITEMS } from '../../../domain/checkoutItems';
import { tempBarSpan } from '../../../domain/tempBar';
import { withNightQty } from '../../../domain/nightQty';
import { TEMPLATES } from '../../checklist/templates';

const box = (children: ReactNode) => (
  <div className="flex flex-col gap-2 rounded-card border border-line bg-surface p-3 text-body-2">
    {children}
  </div>
);

const row = (time: string, title: string, opts: { hot?: boolean; dim?: boolean } = {}) => (
  <div
    key={`${time}-${title}`}
    className={cn(
      'flex items-center gap-3 rounded-btn px-2 py-1.5',
      opts.hot && 'bg-primary-weak font-semibold',
      opts.dim && 'opacity-60',
    )}
  >
    <span className="tabular w-11 shrink-0 text-caption text-fg-sub">{time}</span>
    <span className="min-w-0 flex-1 truncate">{title}</span>
  </div>
);

const chip = (label: string, on = false) => (
  <span
    key={label}
    className={cn(
      'tabular inline-flex h-8 items-center gap-1 rounded-full border px-3 text-caption font-medium',
      on ? 'border-primary bg-primary-weak text-primary' : 'border-line text-fg-sub',
    )}
  >
    {label}
  </span>
);

export type Lab5Id = Extract<
  LabId,
  | 'timeInsert'
  | 'addAnother'
  | 'stayChips'
  | 'editUndo'
  | 'longUndo'
  | 'checkedSink'
  | 'nightQty'
  | 'checkoutList'
  | 'outfitTip'
  | 'forecastShift'
  | 'tempBar'
  | 'pastStamp'
  | 'photoTime'
  | 'searchOpen'
>;

/** 실험실 5차 (2026-12-24) [샘플] — 실제 화면 모양에 샘플 값 */
export function Lab5Sample({ id }: { id: Lab5Id }) {
  const { t } = useTranslation();
  const toastBar = (msg: string, long: boolean) => (
    <div className="relative flex min-h-12 items-center gap-3 overflow-hidden rounded-btn bg-toast px-4 py-2.5 text-body-2 text-on-toast">
      <span className="flex-1">{msg}</span>
      <span className="font-semibold text-primary">{t('common.undo')}</span>
      {long && <span className="absolute bottom-0 left-0 h-0.5 w-3/5 bg-primary" />}
    </div>
  );
  switch (id) {
    case 'timeInsert':
      return box(
        <>
          {row('09:00', t('sample.tsukiji'))}
          {row('10:30', t('sample.sensoji'), { hot: true })}
          {row('12:00', t('sample.ichiran'))}
          {row('15:00', t('sample.skytree'))}
        </>,
      );
    case 'addAnother':
      return box(
        <>
          <span className="rounded-btn border border-line px-3 py-2.5 text-center font-medium">
            {t('lab5.addAnother')}
          </span>
          <span className="rounded-btn bg-primary px-3 py-2.5 text-center font-semibold text-on-primary">
            {t('form.add')}
          </span>
        </>,
      );
    case 'stayChips':
      return box(
        <>
          <span className="tabular text-caption text-fg-sub">
            {t('form.start')} 10:30 · {t('form.end')} 11:30
          </span>
          <div className="flex flex-wrap gap-2">
            {chip(t('lab5.stay30'))}
            {chip(t('lab5.stay60'), true)}
            {chip(t('lab5.stay120'))}
          </div>
        </>,
      );
    case 'editUndo':
      return toastBar(t('form.saved'), false);
    case 'longUndo':
      return toastBar(t('form.saved'), true);
    case 'checkedSink':
      return box(
        <>
          {[t('lab5.checkoutItem.passport'), t('lab5.checkoutItem.charger')].map((x) => (
            <span key={x} className="flex items-center gap-3">
              <span className="size-6 rounded-chip border-2 border-line" />
              {x}
            </span>
          ))}
          <span className="flex items-center gap-1.5 text-caption font-medium text-fg-muted">
            <Check aria-hidden="true" className="size-4 text-success" />
            {t('lab5.sunk', { n: 4 })}
            <ChevronDown aria-hidden="true" className="size-4" />
          </span>
        </>,
      );
    case 'nightQty':
      // 해외 기본 템플릿의 의류를 4박 여행에 넣으면
      return box(
        <>
          {withNightQty(
            (TEMPLATES[0]?.packing ?? []).filter((e) => e.category === '의류'),
            4,
          ).map((e) => (
            <span key={e.text}>{e.text}</span>
          ))}
        </>,
      );
    case 'checkoutList':
      return box(
        <>
          <p className="flex items-center gap-2 rounded-btn bg-warning/10 px-3 py-2 text-caption text-fg-sub">
            <Luggage aria-hidden="true" className="size-4 text-primary" />
            {t('labs.checkoutAt', { time: '11:00', name: t('sample.shinjukuHotel') })}
          </p>
          <span className="tabular text-caption font-medium text-fg-sub">
            {t('lab5.checkoutTitle', { done: 2, n: CHECKOUT_ITEMS.length })}
          </span>
          <div className="flex flex-wrap gap-1.5">
            {CHECKOUT_ITEMS.map((i, n) => chip(t(`lab5.checkoutItem.${i}`), n < 2))}
          </div>
        </>,
      );
    case 'outfitTip':
      return box(
        <p className="flex items-center gap-1.5 text-caption text-fg-sub">
          <Shirt aria-hidden="true" className="size-3.5 text-primary" />
          {t('lab5.outfit.top.long')} + {t('lab5.outfit.extra.jacket')} ·{' '}
          {t('lab5.outfit.swing', { n: 11 })}
        </p>,
      );
    case 'forecastShift':
      return box(
        <p className="flex items-center gap-1.5 text-caption text-warning">
          <CloudSun aria-hidden="true" className="size-3.5" />
          {t('lab5.shiftPop', { d: '+40' })}
        </p>,
      );
    case 'tempBar':
      return box(
        <>
          {[
            [8, 15],
            [11, 19],
            [6, 12],
          ].map(([min, max]) => {
            const s = tempBarSpan({ min: min!, max: max! }, { lo: 6, hi: 19 });
            return (
              <span
                key={min}
                className="tabular flex items-center gap-1.5 text-micro text-fg-muted"
              >
                <span className="w-7 text-right">{min}°</span>
                <span className="relative h-1.5 flex-1 rounded-full bg-bg-subtle">
                  <span
                    className="absolute inset-y-0 rounded-full bg-[linear-gradient(90deg,var(--tp-primary),var(--tp-warning))]"
                    style={{ left: `${s.left}%`, width: `${s.width}%` }}
                  />
                </span>
                <span className="w-7">{max}°</span>
              </span>
            );
          })}
        </>,
      );
    case 'pastStamp':
      return (
        <div className="relative overflow-hidden rounded-card border border-line bg-surface p-4 opacity-70">
          <span className="font-semibold">{t('sample.intro.flightHeader')}</span>
          <span className="absolute top-3 right-4 -rotate-8 rounded-chip border-2 border-fg-muted px-2 py-0.5 text-caption font-semibold text-fg-muted">
            {t('lab5.stamp.boarded')}
          </span>
        </div>
      );
    case 'photoTime':
      return box(
        <div className="flex items-center gap-3 font-semibold">
          <span className="tabular w-11 text-caption text-fg-sub">11:00</span>
          <span className="flex-1">{t('sample.sensoji')}</span>
          <span className="rounded-full bg-primary-weak px-2 py-0.5 text-micro text-primary">
            {t('lab5.shot')}
          </span>
        </div>,
      );
    case 'searchOpen':
      return box(
        <>
          <span className="flex items-center gap-2 rounded-btn border border-line px-3 py-2 text-fg-sub">
            <Search aria-hidden="true" className="size-4" />
            {t('sample.ichiran')}
          </span>
          {row('12:00', t('sample.ichiran'), { hot: true })}
        </>,
      );
  }
}
