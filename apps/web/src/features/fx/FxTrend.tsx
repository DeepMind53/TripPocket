import { useEffect, useState } from 'react';
import { fetchFxTrend } from '../../data/api/labInfo';
import { useLab } from '../../data/labsStore';
import { fxTrendSummary, sparkPoints, type FxTrendSummary } from '../../domain/labTrend';
import { useTranslation } from '../../i18n';
import { fxShortLabel, fxUnit } from './fxTargetLabel';

const fmt = (v: number) => v.toLocaleString('ko', { maximumFractionDigits: 2 });
const one = (v: number) =>
  Math.abs(v).toLocaleString('ko', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
/** 부호 붙인 소수 첫째 자리 "+34.3" · "-2.0" · "0.0" */
const signed = (v: number) => `${v > 0 ? '+' : v < 0 ? '-' : ''}${one(v)}`;

/**
 * 환율 2주 흐름 한 칸 (2026-12-15 사용자 요청으로 바꿈): 왼쪽에 최고·최저 값, 꺾은선,
 * 오른쪽에 어제 대비 · 최고·최저 대비 · "2주일 통계치". 값만 받아 그린다 — 샘플도 같이 쓴다
 */
export function FxTrendView({ label, summary: s }: { label: string; summary: FxTrendSummary }) {
  const { t } = useTranslation();
  const W = 88;
  const H = 40;
  return (
    <section
      aria-label={t('labTrend.title')}
      className="flex items-center gap-3 rounded-card border border-line px-3 py-2"
    >
      <span className="flex shrink-0 items-stretch gap-1">
        <span className="tabular flex flex-col justify-between text-right text-micro text-fg-muted">
          <span>{fmt(s.max)}</span>
          <span>{fmt(s.min)}</span>
        </span>
        <svg viewBox={`0 0 ${W} ${H}`} className="h-10 w-[88px]" aria-hidden="true">
          <polyline
            points={sparkPoints(s.values, W, H)}
            fill="none"
            stroke="currentColor"
            strokeWidth={1.75}
            strokeLinejoin="round"
            strokeLinecap="round"
            className="text-primary"
          />
        </svg>
      </span>
      <span className="tabular flex min-w-0 flex-col text-caption text-fg-sub">
        <span className="font-medium text-fg">
          {t('labTrend.fxDay', { label, v: signed(s.dayChange), pct: one(s.dayPct) })}
        </span>
        <span className="flex flex-wrap gap-x-1">
          <span>{t('labTrend.fxFromMax', { v: signed(s.fromMax), pct: one(s.fromMaxPct) })}</span>
          <span aria-hidden="true">|</span>
          <span>{t('labTrend.fxFromMin', { v: signed(s.fromMin), pct: one(s.fromMinPct) })}</span>
        </span>
        <span className="text-micro text-fg-muted">{t('labTrend.fxNote')}</span>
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
  return summary ? <FxTrendView label={fxShortLabel(currency)} summary={summary} /> : null;
}
