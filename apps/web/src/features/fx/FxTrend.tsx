import { useEffect, useState } from 'react';
import { fetchFxTrend } from '../../data/api/labInfo';
import { useLab } from '../../data/labsStore';
import { fxTrendSummary, sparkPoints, type FxTrendSummary } from '../../domain/labTrend';
import { useTranslation } from '../../i18n';
import { fxTargetLabel, fxUnit } from './fxTargetLabel';

const fmt = (v: number) => v.toLocaleString('ko', { maximumFractionDigits: 2 });

/** 환율 2주 흐름 한 칸: 꺾은선 + 첫날 대비 ▲▼ + 최저·최고 (값만 받아 그린다 — 샘플도 같이 쓴다) */
export function FxTrendView({ label, summary }: { label: string; summary: FxTrendSummary }) {
  const { t } = useTranslation();
  const up = summary.change > 0;
  const down = summary.change < 0;
  const W = 120;
  const H = 32;
  return (
    <section
      aria-label={t('labTrend.title')}
      className="flex items-center gap-3 rounded-card border border-line px-3 py-2"
    >
      <svg viewBox={`0 0 ${W} ${H}`} className="h-8 w-[120px] shrink-0" aria-hidden="true">
        <polyline
          points={sparkPoints(summary.values, W, H)}
          fill="none"
          stroke="currentColor"
          strokeWidth={1.75}
          strokeLinejoin="round"
          strokeLinecap="round"
          className="text-primary"
        />
      </svg>
      <span className="tabular flex min-w-0 flex-col text-caption text-fg-sub">
        <span className="font-medium text-fg">
          {t('labTrend.fxLabel', { label })}{' '}
          {up
            ? t('labTrend.fxUp', { v: fmt(summary.change), pct: summary.changePct })
            : down
              ? t('labTrend.fxDown', { v: fmt(-summary.change), pct: -summary.changePct })
              : t('labTrend.fxSame')}
        </span>
        <span>{t('labTrend.fxRange', { min: fmt(summary.min), max: fmt(summary.max) })}</span>
      </span>
    </section>
  );
}

/**
 * 실험실 "환율 2주 흐름" (2026-12-14): 고른 통화의 최근 고시 환율(서버에 쌓인 값).
 * 2일 넘게 모여야 보인다. 원화는 없음
 */
export function FxTrend({ currency }: { currency: string }) {
  const on = useLab('fxTrend');
  const [days, setDays] = useState<{ code: string; list: { date: string; rate: number }[] }>({
    code: '',
    list: [],
  });
  useEffect(() => {
    if (!on || currency === 'KRW') return;
    let alive = true;
    void fetchFxTrend(currency).then((list) => alive && setDays({ code: currency, list }));
    return () => {
      alive = false;
    };
  }, [on, currency]);
  if (!on || currency === 'KRW' || days.code !== currency) return null;
  const summary = fxTrendSummary(days.list, fxUnit(currency));
  return summary ? <FxTrendView label={fxTargetLabel(currency)} summary={summary} /> : null;
}
