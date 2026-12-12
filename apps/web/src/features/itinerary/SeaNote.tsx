import { Waves } from 'lucide-react';
import { useTranslation } from '../../i18n';
import type { KrBeachDay } from './useKrBeaches';

/**
 * 바다 일정 아래 줄 (실험실 "해변 파도·자외선", docs/34 §4.3): "파도 1.8m · 자외선 11 (Open-Meteo)".
 * 국내 공식 해수욕장이면 기상청 값이 먼저: "파도 0.5m · 수온 10.6℃ (기상청)", 6~8월은 물때 한 줄 더.
 * 받은 값과 출처만, 판단 문구는 붙이지 않는다 (docs/33 §0-6)
 */
export function SeaNote({
  wave,
  uv,
  kr,
}: {
  wave: number | undefined;
  uv: number | undefined;
  kr?: KrBeachDay | undefined;
}) {
  const { t } = useTranslation();
  const parts: string[] = [];
  let uvShown = false;
  const kw = kr?.wave?.toFixed(1);
  const kt = kr?.waterTemp?.toFixed(1);
  if (kw && kt) parts.push(t('sea.kmaTemp', { m: kw, t: kt }));
  else if (kw) parts.push(t('sea.kma', { m: kw }));
  else if (kt) parts.push(t('sea.kmaTempOnly', { t: kt }));
  // 기상청 파고가 없는 날(4일 뒤부터)은 Open-Meteo 파고
  if (!kw && wave !== undefined) {
    parts.push(
      uv === undefined
        ? t('sea.wave', { m: wave.toFixed(1) })
        : t('sea.waveUv', { m: wave.toFixed(1), uv }),
    );
    uvShown = true;
  }
  if (!uvShown && uv !== undefined && parts.length > 0) parts.push(t('sea.uvOnly', { uv }));
  const tides = kr?.tides ?? [];
  if (parts.length === 0 && tides.length === 0) return null;
  return (
    <div className="tabular pl-12 text-caption text-fg-muted">
      {parts.length > 0 && (
        <p className="flex items-center gap-1">
          <Waves aria-hidden="true" className="size-3.5 shrink-0 text-primary" />
          <span>{parts.join(' · ')}</span>
        </p>
      )}
      {tides.length > 0 && (
        <p className="pl-[1.125rem]">
          {tides
            .map((x) => t(x.type === 'high' ? 'sea.high' : 'sea.low', { time: x.time }))
            .join(' · ')}
          {` ${t('sea.tideBy')}`}
        </p>
      )}
    </div>
  );
}
