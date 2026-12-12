import { Waves } from 'lucide-react';
import { useTranslation } from '../../i18n';

/**
 * 바다 일정 아래 한 줄 (실험실 "해변 파도·자외선", docs/34 §4.3): "파도 1.8m · 자외선 11".
 * 받은 값과 출처만, 판단 문구는 붙이지 않는다 (docs/33 §0-6)
 */
export function SeaNote({ wave, uv }: { wave: number; uv: number | undefined }) {
  const { t } = useTranslation();
  return (
    <p className="tabular flex items-center gap-1 pl-12 text-caption text-fg-muted">
      <Waves aria-hidden="true" className="size-3.5 shrink-0 text-primary" />
      {uv === undefined
        ? t('sea.wave', { m: wave.toFixed(1) })
        : t('sea.waveUv', { m: wave.toFixed(1), uv })}
    </p>
  );
}
