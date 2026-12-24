import { Sparkles } from 'lucide-react';
import type { ReactNode } from 'react';
import { ENTRY_CUSTOMS } from '../../../data/customs.data';
import { useTranslation } from '../../../i18n';
import { CustomsCard } from '../../home/CustomsCard';

const box = (children: ReactNode) => (
  <div className="flex flex-col gap-2 rounded-card border border-line bg-surface p-3 text-body-2">
    {children}
  </div>
);

/**
 * 실험실 4차 (2026-12-22) [샘플] — 실제 부품에 샘플 값. 2026-12-24 정식 뒤에는 설정 "일정"의
 * 면세·검역 주의·별 보기 좋은 밤만 남았다 (나머지는 늘 켜짐이라 열 곳이 없다)
 */
export function Lab4Sample({ id }: { id: 'customsCheck' | 'starNight' }) {
  const { t } = useTranslation();
  switch (id) {
    case 'customsCheck':
      return <CustomsCard region={ENTRY_CUSTOMS.JP!} entry />;
    case 'starNight':
      return box(
        <p className="flex items-center gap-1.5 text-caption text-fg-sub">
          <Sparkles aria-hidden="true" className="size-3.5 text-primary" />
          {t('starNight.line', { moon: 8 })}
        </p>,
      );
    default:
      return null;
  }
}
