import {
  ArrowLeftRight,
  ReceiptText,
  Image as ImageIcon,
  Trash2,
  Users,
  UserX,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { useTranslation } from '../../i18n';

/**
 * 사진 여러 장 고른 뒤 아래 막대 (2026-12-23 사용자 요청): 일정 바꾸기·멤버와 공유(끄기)·영수증으로(사진으로)·지우기
 */
export function PhotoSelectBar({
  count,
  allShared,
  allReceipts,
  canShare,
  busy,
  onMove,
  onShare,
  onKind,
  onDelete,
}: {
  count: number;
  allShared: boolean;
  allReceipts: boolean;
  canShare: boolean;
  busy: boolean;
  onMove: () => void;
  onShare: () => void;
  onKind: () => void;
  onDelete: () => void;
}) {
  const { t } = useTranslation();
  const actions: {
    key: string;
    label: string;
    Icon: LucideIcon;
    on: () => void;
    danger?: boolean;
    hide?: boolean;
  }[] = [
    { key: 'move', label: t('photoShare.change'), Icon: ArrowLeftRight, on: onMove },
    {
      key: 'share',
      label: t(allShared ? 'photoShare.stopShort' : 'photoShare.share'),
      Icon: allShared ? UserX : Users,
      on: onShare,
      hide: !canShare,
    },
    {
      key: 'kind',
      label: t(allReceipts ? 'photoShare.toPhoto' : 'photoShare.toReceipt'),
      Icon: allReceipts ? ImageIcon : ReceiptText,
      on: onKind,
    },
    { key: 'delete', label: t('photoShare.delete'), Icon: Trash2, on: onDelete, danger: true },
  ];
  const shown = actions.filter((a) => !a.hide);
  return (
    <div
      role="toolbar"
      aria-label={t('photoShare.picked', { n: count })}
      className="fixed inset-x-0 bottom-0 z-50 mx-auto max-w-[560px] border-t border-line bg-surface px-3 pt-3 pb-[max(12px,env(safe-area-inset-bottom))]"
    >
      <div
        className="grid gap-1.5"
        style={{ gridTemplateColumns: `repeat(${shown.length}, minmax(0, 1fr))` }}
      >
        {shown.map((a) => (
          <button
            key={a.key}
            type="button"
            disabled={busy || count === 0}
            onClick={a.on}
            className={`flex min-h-15 flex-col items-center justify-center gap-1 rounded-card bg-bg-subtle text-caption font-medium disabled:opacity-40 ${
              a.danger ? 'text-danger' : 'text-fg'
            }`}
          >
            <a.Icon aria-hidden="true" className="size-5" />
            {a.label}
          </button>
        ))}
      </div>
    </div>
  );
}
