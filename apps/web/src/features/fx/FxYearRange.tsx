import { useEffect, useState } from 'react';
import { useLab } from '../../data/labsStore';
import { getFxYear } from '../../data/services/fxYearService';
import { fxYearRange, type FxYearPoint, type FxYearRange } from '../../domain/fxYearRange';
import { useTranslation } from '../../i18n';
import { fxUnit } from './fxTargetLabel';

const fmt = (v: number) => v.toLocaleString('ko', { maximumFractionDigits: 1 });

/** "지난 1년 중 낮은 편 · 하위 20%" + 최저~최고 막대 위 지금 자리. 값만 받아 그린다 (샘플도 같이 쓴다) */
export function FxYearRangeView({ range: r }: { range: FxYearRange }) {
  const { t } = useTranslation();
  return (
    <section
      aria-label={t('lab3.fxYearRange.title')}
      className="flex flex-col gap-1.5 rounded-card border border-line px-3 py-2"
    >
      <span className="tabular text-caption font-medium text-fg">
        {t(`lab3.fxYearRange.${r.level}`, { pct: r.pct })}
      </span>
      <span aria-hidden="true" className="relative mx-1.5 h-1.5 rounded-full bg-bg-subtle">
        <span
          className="absolute top-1/2 size-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-bg bg-primary"
          style={{ left: `${Math.round(r.pos * 100)}%` }}
        />
      </span>
      <span className="tabular flex justify-between text-micro text-fg-muted">
        <span>{t('lab3.fxYearRange.min', { v: fmt(r.min) })}</span>
        <span>{t('lab3.fxYearRange.max', { v: fmt(r.max) })}</span>
      </span>
    </section>
  );
}

/**
 * 실험실 "1년 중 지금 환율" (fxYearRange, 2026-12-15): 고른 통화의 지금 환율이 지난 1년 중 어디쯤인지.
 * 유럽중앙은행(Frankfurter) 값이라 없는 통화(대만달러·베트남 동 등)·원화는 숨긴다. 사실만, 권유 없음
 */
export function FxYearRangeLine({ currency }: { currency: string }) {
  const on = useLab('fxYearRange');
  const unit = fxUnit(currency);
  const [got, setGot] = useState<{ code: string; list: FxYearPoint[] | null }>({
    code: '',
    list: null,
  });
  useEffect(() => {
    if (!on || currency === 'KRW') return;
    let alive = true;
    void getFxYear(currency, unit).then(
      (list) => alive && setGot({ code: currency, list }),
      () => undefined,
    );
    return () => {
      alive = false;
    };
  }, [on, currency, unit]);
  if (!on || currency === 'KRW' || got.code !== currency || !got.list) return null;
  const range = fxYearRange(got.list);
  return range ? <FxYearRangeView range={range} /> : null;
}
