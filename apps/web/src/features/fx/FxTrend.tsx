import { useEffect, useState } from 'react';
import { fetchFxTrend } from '../../data/api/labInfo';
import { useLab } from '../../data/labsStore';
import { fxTone, fxTrendSummary, sparkPoints, type FxTrendSummary } from '../../domain/labTrend';
import { useTranslation } from '../../i18n';
import { fxShortLabel, fxUnit } from './fxTargetLabel';

const fmt = (v: number) => v.toLocaleString('ko', { maximumFractionDigits: 2 });
const one = (v: number) =>
  Math.abs(v).toLocaleString('ko', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
/** 부호 붙인 소수 첫째 자리 "+34.3" · "-2.0" · "0.0" */
const signed = (v: number) => `${v > 0 ? '+' : v < 0 ? '-' : ''}${one(v)}`;
/** 퍼센트도 바뀐 쪽 부호를 붙인다 (최고대비는 늘 -) */
const signedPct = (change: number, pct: number) =>
  `${change > 0 && pct > 0 ? '+' : change < 0 && pct > 0 ? '-' : ''}${one(pct)}`;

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
        <span
          className="font-medium text-fg"
          style={{ color: fxTone(s.dayChange, s.dayPct, 'var(--color-fg)') }}
        >
          {t('labTrend.fxDay', {
            label,
            v: signed(s.dayChange),
            pct: signedPct(s.dayChange, s.dayPct),
          })}
        </span>
        {/* 한 줄에 "|"로 잇기엔 휴대폰 폭이 좁아 두 줄로 (2026-12-15) */}
        <span style={{ color: fxTone(s.fromMax, s.fromMaxPct, 'var(--color-fg-sub)') }}>
          {t('labTrend.fxFromMax', {
            v: signed(s.fromMax),
            pct: signedPct(s.fromMax, s.fromMaxPct),
          })}
        </span>
        <span style={{ color: fxTone(s.fromMin, s.fromMinPct, 'var(--color-fg-sub)') }}>
          {t('labTrend.fxFromMin', {
            v: signed(s.fromMin),
            pct: signedPct(s.fromMin, s.fromMinPct),
          })}
        </span>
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
