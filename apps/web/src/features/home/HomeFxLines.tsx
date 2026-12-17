import { useEffect, useState } from 'react';
import { fetchFxTrend } from '../../data/api/labInfo';
import { getFxYear } from '../../data/services/fxYearService';
import { fxYearRange, type FxYearPoint } from '../../domain/fxYearRange';
import { fxTrendSummary } from '../../domain/labTrend';
import { useTranslation } from '../../i18n';
import { fxUnit } from '../fx/fxTargetLabel';

const one = (v: number) =>
  `${v > 0 ? '+' : v < 0 ? '-' : ''}${Math.abs(v).toLocaleString('ko', { maximumFractionDigits: 1 })}`;

/**
 * 홈 환율 칸 아래 줄 (2026-12-17 사용자 요청): 환율 화면과 같은 값으로
 * 2주 최고·최저 대비와 1년 중 자리(낮은 편·하위 %). 값이 모이기 전이면 줄을 숨긴다
 */
export function HomeFxLines({ currency }: { currency: string }) {
  const { t } = useTranslation();
  const unit = fxUnit(currency);
  const [got, setGot] = useState<{
    code: string;
    trend: { date: string; rate: number }[];
    year: FxYearPoint[] | null;
  }>({ code: '', trend: [], year: null });
  useEffect(() => {
    let alive = true;
    void Promise.all([
      fetchFxTrend(currency).catch(() => []),
      getFxYear(currency, unit).catch(() => null),
    ]).then(([trend, year]) => alive && setGot({ code: currency, trend, year }));
    return () => {
      alive = false;
    };
  }, [currency, unit]);
  if (got.code !== currency) return null;
  const s = fxTrendSummary(got.trend, unit);
  const y = got.year ? fxYearRange(got.year) : null;
  if (!s && !y) return null;
  return (
    <span className="tabular flex flex-col text-caption text-fg-sub">
      {s && (
        // 반쪽 칸이라 휴대폰에서는 한 줄에 다 들어가지 않는다 → 최고·최저 두 줄 ("|" 없이)
        <span className="flex flex-col">
          <span className="whitespace-nowrap">
            {t('prep.fxTwoWeeksMax', { v: one(s.fromMax) })}
          </span>
          <span className="whitespace-nowrap">
            {t('prep.fxTwoWeeksMin', { v: one(s.fromMin) })}
          </span>
        </span>
      )}
      {y && <span className="text-fg">{t(`prep.fxYear.${y.level}`, { pct: y.pct })}</span>}
    </span>
  );
}
