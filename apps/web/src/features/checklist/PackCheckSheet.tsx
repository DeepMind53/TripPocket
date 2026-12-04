import { Check, X } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from '../../i18n';
import { BottomSheet, Button } from '../../shared/ui';
import type { DraftItem } from './useChecklistDraft';

/**
 * 준비물 마지막 확인 (실험실 "준비물 마지막 확인", docs/35 B15): 안 챙긴 것만 큰 글씨로 한 장씩.
 * [챙겼어요] = 체크, [안 가져가요] = 이번 여행 목록에서 빼기. 닫으면 부르는 쪽이 저장한다
 */
export function PackCheckSheet({
  open,
  onOpenChange,
  items,
  onPacked,
  onSkip,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** 처음 열 때의 안 챙긴 준비물 */
  items: DraftItem[];
  onPacked: (key: string) => void;
  onSkip: (key: string) => void;
}) {
  const { t } = useTranslation();
  const [at, setAt] = useState(0);
  const cur = items[at];
  const next = () => setAt((i) => i + 1);
  return (
    <BottomSheet
      open={open}
      onOpenChange={onOpenChange}
      title={t('packCheck.button')}
      autoFocusInput={false}
    >
      {cur ? (
        <div className="flex flex-col items-center gap-6 py-6 text-center">
          <p className="tabular text-caption text-fg-muted">
            {t('packCheck.left', { n: items.length - at })}
          </p>
          <div className="flex min-h-32 flex-col items-center justify-center gap-1">
            <p className="text-title-1 font-semibold break-keep">{cur.text}</p>
            {cur.category && <p className="text-caption text-fg-muted">{cur.category}</p>}
          </div>
          <div className="grid w-full grid-cols-2 gap-2">
            <Button
              size="lg"
              variant="secondary"
              leading={<X aria-hidden="true" className="size-5" />}
              onClick={() => {
                onSkip(cur.key);
                next();
              }}
            >
              {t('packCheck.skip')}
            </Button>
            <Button
              size="lg"
              leading={<Check aria-hidden="true" className="size-5" />}
              onClick={() => {
                onPacked(cur.key);
                next();
              }}
            >
              {t('packCheck.packed')}
            </Button>
          </div>
        </div>
      ) : (
        <div className="flex flex-col items-center gap-4 py-10">
          <Check aria-hidden="true" className="size-10 text-success" />
          <p className="text-title-2 font-semibold">{t('packCheck.done')}</p>
          <Button fullWidth onClick={() => onOpenChange(false)}>
            {t('tripRecap.close')}
          </Button>
        </div>
      )}
    </BottomSheet>
  );
}
