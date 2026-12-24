import { useLab } from '../../data/labsStore';
import { tempBarSpan } from '../../domain/tempBar';
import { useTranslation } from '../../i18n';

/**
 * 실험실 "기온 범위 막대" (2026-12-24 5차): 그날 최저~최고를 여행 전체 기온 폭(range)에 맞춘 가는 막대.
 * 차가운 쪽 파랑 → 더운 쪽 주의색 (토큰만), 숫자는 고정폭. 실험실이 꺼져 있으면 아무것도 그리지 않는다
 */
export function TempRangeBar({
  min,
  max,
  range,
}: {
  min: number;
  max: number;
  /** 여행 전체 최저·최고 (domain/tempBar tempRange) */
  range: { lo: number; hi: number };
}) {
  const { t } = useTranslation();
  const on = useLab('tempBar');
  if (!on) return null;
  const { left, width } = tempBarSpan({ min, max }, range);
  const lo = Math.round(min);
  const hi = Math.round(max);
  return (
    <span
      role="img"
      aria-label={t('lab5.tempRange', { min: lo, max: hi })}
      className="flex min-w-0 items-center gap-1.5"
    >
      <span aria-hidden="true" className="tabular w-7 shrink-0 text-right text-micro text-fg-muted">
        {lo}°
      </span>
      <span aria-hidden="true" className="relative h-1.5 min-w-10 flex-1 rounded-full bg-bg-subtle">
        <span
          className="absolute inset-y-0 rounded-full bg-[linear-gradient(90deg,var(--tp-primary),var(--tp-warning))]"
          style={{ left: `${left}%`, width: `${width}%` }}
        />
      </span>
      <span aria-hidden="true" className="tabular w-7 shrink-0 text-micro text-fg-muted">
        {hi}°
      </span>
    </span>
  );
}
