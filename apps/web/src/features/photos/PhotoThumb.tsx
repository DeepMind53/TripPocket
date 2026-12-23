import { Check, ReceiptText, Users } from 'lucide-react';
import { useRef } from 'react';
import { tripPhotoUrl } from '../../data/api/tripPhotos';
import { useTranslation } from '../../i18n';
import type { PhotoEntry } from './photoEntry';

const HOLD_MS = 500;

/**
 * 사진 작은 칸 (모아보기·일정 상세, 2026-12-23): 영수증·공유함·멤버 이름 표시.
 * 고르기 중이면 체크, 꾹 누르면 고르기 시작 (onHold)
 */
export function PhotoThumb({
  entry,
  thumb,
  label,
  orphan = false,
  selecting = false,
  selected = false,
  onOpen,
  onHold,
}: {
  entry: PhotoEntry;
  /** 내 사진 축소판 주소 (멤버 사진은 서버 주소) */
  thumb?: string | undefined;
  label: string;
  orphan?: boolean;
  selecting?: boolean;
  selected?: boolean;
  onOpen: () => void;
  onHold?: () => void;
}) {
  const { t } = useTranslation();
  const timer = useRef(0);
  const held = useRef(false);
  const remote = entry.kind === 'remote';
  // 멤버 사진은 고를 수 없다 (바꾸기·지우기는 올린 사람만)
  const disabled = selecting && remote;
  const src = remote ? tripPhotoUrl(entry.r.id) : thumb;
  const cancel = () => window.clearTimeout(timer.current);
  return (
    <button
      type="button"
      disabled={disabled}
      aria-label={orphan ? `${label}, ${t('album.orphan')}` : label}
      {...(selecting && !remote ? { 'aria-pressed': selected } : {})}
      onPointerDown={() => {
        held.current = false;
        if (!onHold || selecting || remote) return;
        timer.current = window.setTimeout(() => {
          held.current = true;
          navigator.vibrate?.(20);
          onHold();
        }, HOLD_MS);
      }}
      onPointerUp={cancel}
      onPointerLeave={cancel}
      onPointerCancel={cancel}
      onContextMenu={(e) => e.preventDefault()}
      onClick={() => {
        if (held.current) {
          held.current = false;
          return;
        }
        onOpen();
      }}
      className={`relative block aspect-square w-full overflow-hidden rounded-btn bg-bg-subtle select-none disabled:opacity-40 ${
        selected ? 'outline-3 -outline-offset-3 outline-primary' : ''
      }`}
    >
      <img
        src={src}
        alt=""
        loading="lazy"
        decoding="async"
        draggable={false}
        className={
          orphan || selected ? 'size-full object-cover opacity-70' : 'size-full object-cover'
        }
      />
      {entry.kind === 'local' && entry.row.kind === 'receipt' && (
        <span className="absolute right-1 bottom-1 grid size-6 place-items-center rounded-full bg-surface/90">
          <ReceiptText aria-hidden="true" className="size-4 text-primary" />
        </span>
      )}
      {entry.kind === 'local' && entry.row.sharedAt && (
        <span className="absolute bottom-1 left-1 grid size-6 place-items-center rounded-full bg-surface/90">
          <Users aria-hidden="true" className="size-3.5 text-primary" />
        </span>
      )}
      {remote && (
        <span className="absolute top-1 right-1 max-w-[80%] truncate rounded-full bg-surface/90 px-1.5 text-micro font-semibold text-fg-sub">
          {entry.r.mine ? t('photoShare.me') : entry.r.owner}
        </span>
      )}
      {orphan && (
        <span
          aria-hidden="true"
          className="absolute inset-x-1 top-1 truncate rounded bg-surface/90 px-1 text-micro text-fg-sub"
        >
          {t('album.orphan')}
        </span>
      )}
      {selecting && !remote && (
        <span
          aria-hidden="true"
          className={`absolute top-1.5 right-1.5 grid size-6 place-items-center rounded-full border-2 border-white shadow ${
            selected ? 'bg-primary' : 'bg-black/25'
          }`}
        >
          {selected && <Check className="size-3.5 text-white" strokeWidth={3} />}
        </span>
      )}
    </button>
  );
}
