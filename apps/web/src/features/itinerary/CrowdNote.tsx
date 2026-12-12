import { Users } from 'lucide-react';
import { useTranslation } from '../../i18n';

/**
 * 관광지 일정 아래 한 줄 (실험실 "관광지 방문 집중률"): "방문 집중률 예측 98% (한국관광공사)".
 * 공사 예측값과 출처만, 붐빈다·한산하다 같은 판단 문구는 붙이지 않는다 (docs/33 §0-6)
 */
export function CrowdNote({ rate }: { rate: number }) {
  const { t } = useTranslation();
  return (
    <p className="tabular flex items-center gap-1 pl-12 text-caption text-fg-muted">
      <Users aria-hidden="true" className="size-3.5 shrink-0 text-primary" />
      {t('crowd.rate', { rate })}
      <span className="text-micro">{t('crowd.by')}</span>
    </p>
  );
}
