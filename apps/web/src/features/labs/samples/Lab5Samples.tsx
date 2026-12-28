import { Shirt } from 'lucide-react';
import type { ReactNode } from 'react';
import { useTranslation } from '../../../i18n';

const box = (children: ReactNode) => (
  <div className="flex flex-col gap-2 rounded-card border border-line bg-surface p-3 text-body-2">
    {children}
  </div>
);

/** 설정 "일정"으로 옮긴 실험실 5차 두 항목의 [샘플] — 실제 화면 모양에 샘플 값 */
export function Lab5Sample({ id }: { id: 'outfitTip' | 'pastStamp' }) {
  const { t } = useTranslation();
  switch (id) {
    case 'outfitTip':
      return box(
        <p className="flex items-center gap-1.5 text-caption text-fg-sub">
          <Shirt aria-hidden="true" className="size-3.5 text-primary" />
          {t('lab5.outfit.top.long')} + {t('lab5.outfit.extra.jacket')} ·{' '}
          {t('lab5.outfit.swing', { n: 11 })}
        </p>,
      );
    case 'pastStamp':
      return (
        <div className="relative overflow-hidden rounded-card border border-line bg-surface p-4 opacity-70">
          <span className="font-semibold">{t('sample.intro.flightHeader')}</span>
          <span className="absolute top-3 right-4 -rotate-8 rounded-chip border-2 border-fg-muted px-2 py-0.5 text-caption font-semibold text-fg-muted">
            {t('lab5.stamp.boarded')}
          </span>
        </div>
      );
  }
}
