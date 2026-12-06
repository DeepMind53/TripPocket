import type { ItineraryItem, LegMode } from '@trippocket/shared';
import { itemRepo } from '../../data/repositories/itemRepo';
import { useTranslation } from '../../i18n';
import { cn } from '../../shared/lib/cn';
import { runWithToast } from '../../shared/lib/runWithToast';
import { BottomSheet } from '../../shared/ui';
import { LEG_MODE_ICON, LEG_MODES } from './legModes';

/**
 * 일정 사이 이동 수단 고르기 (사용자 요청 2026-12-06): 선 아이콘 + 이름, 고른 것은 강조.
 * 고른 값은 도착하는 일정(item.legMode)에 — 일행과도 같이 보인다
 */
export function LegModeSheet({ item, onClose }: { item: ItineraryItem; onClose: () => void }) {
  const { t } = useTranslation();
  const pick = (legMode: LegMode | undefined) =>
    void runWithToast(async () => {
      await itemRepo.update(item.id, { legMode });
      onClose();
    }, t('common.failed'));
  return (
    <BottomSheet
      open
      onOpenChange={(o) => !o && onClose()}
      title={t('legMode.title')}
      description={t('legMode.to', { to: item.title })}
      autoFocusInput={false}
    >
      <div className="flex flex-col gap-3 pb-2">
        <ul className="grid grid-cols-3 gap-2">
          {LEG_MODES.map((m) => {
            const Icon = LEG_MODE_ICON[m];
            const on = item.legMode === m;
            return (
              <li key={m}>
                <button
                  type="button"
                  aria-pressed={on}
                  onClick={() => pick(m)}
                  className={cn(
                    'flex w-full flex-col items-center gap-1.5 rounded-card border py-3',
                    on ? 'border-primary bg-primary-weak text-primary' : 'border-line bg-surface',
                  )}
                >
                  <Icon aria-hidden="true" className="size-6" />
                  <span className="text-caption font-medium">{t(`legMode.${m}`)}</span>
                </button>
              </li>
            );
          })}
        </ul>
        {item.legMode && (
          <button
            type="button"
            onClick={() => pick(undefined)}
            className="min-h-10 self-center text-caption text-fg-muted"
          >
            {t('legMode.clear')}
          </button>
        )}
      </div>
    </BottomSheet>
  );
}
