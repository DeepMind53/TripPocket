import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useEffect, useMemo, useRef } from 'react';
import { tripPhotoUrl } from '../../data/api/tripPhotos';
import { useTranslation } from '../../i18n';
import { BottomSheet } from '../../shared/ui';
import { LocalPhotoPanel } from './LocalPhotoPanel';
import { MemberPhotoPanel } from './MemberPhotoPanel';
import { entryOf, type PhotoEntry } from './photoEntry';
import { TranslatedPhoto } from './TranslatedPhoto';

const SWIPE = 50;

/**
 * 사진 크게 보기 (ADR-0012 → 2026-12-23 사용자 요청 새 모습): 위는 사진(좌우로 밀거나 화살표로 넘기기),
 * 아래는 설정 칸 — 내 사진은 붙은 일정·멤버와 공유·종류·영수증 분석·저장·지우기, 멤버 사진은 저장·숨기기
 */
export function PhotoViewer({
  entries,
  index,
  onIndex,
  currencyOf,
  onClose,
}: {
  entries: readonly PhotoEntry[];
  index: number;
  onIndex: (i: number) => void;
  currencyOf?: (tripId: string) => string | undefined;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const entry = entries[Math.min(index, entries.length - 1)];
  const local = entry?.kind === 'local' ? entry.row : null;
  // 크게 볼 때는 원본 (목록은 축소판)
  const id = entry ? entryOf.id(entry) : '';
  const blob = local?.blob;
  const url = useMemo(
    () => (blob ? URL.createObjectURL(blob) : id ? tripPhotoUrl(id) : ''),
    [id, blob],
  );
  useEffect(() => () => void (blob && URL.revokeObjectURL(url)), [url, blob]);
  const start = useRef<number | null>(null);
  if (!entry) return null;
  const n = entries.length;
  const go = (d: -1 | 1) => onIndex((index + d + n) % n);
  const rows = local?.rows;
  const arrow =
    'absolute top-1/2 grid size-11 -translate-y-1/2 place-items-center rounded-full bg-black/45 text-white';

  return (
    <BottomSheet
      open
      onOpenChange={(o) => !o && onClose()}
      title={t(local?.kind === 'receipt' ? 'photos.receipt' : 'photos.photo')}
      {...(n > 1 ? { description: t('photoShare.pos', { i: index + 1, n }) } : {})}
      autoFocusInput={false}
    >
      <div className="flex flex-col gap-4 pb-2">
        <div
          className="relative touch-pan-y overflow-hidden rounded-card bg-[#111418] select-none"
          onPointerDown={(e) => (start.current = e.clientX)}
          onPointerUp={(e) => {
            const s = start.current;
            start.current = null;
            if (s === null || n < 2) return;
            const dx = e.clientX - s;
            if (Math.abs(dx) > SWIPE) go(dx < 0 ? 1 : -1);
          }}
          onPointerCancel={() => (start.current = null)}
        >
          {rows?.some((r) => r.box && r.ko) ? (
            <TranslatedPhoto url={url} lines={rows} />
          ) : (
            <img
              src={url}
              alt=""
              draggable={false}
              className="mx-auto max-h-[50dvh] w-full object-contain"
            />
          )}
          {n > 1 && (
            <>
              <button
                type="button"
                aria-label={t('photoShare.prev')}
                onClick={() => go(-1)}
                className={`${arrow} left-2`}
              >
                <ChevronLeft aria-hidden="true" className="size-5" />
              </button>
              <button
                type="button"
                aria-label={t('photoShare.next')}
                onClick={() => go(1)}
                className={`${arrow} right-2`}
              >
                <ChevronRight aria-hidden="true" className="size-5" />
              </button>
            </>
          )}
        </div>
        {local ? (
          <LocalPhotoPanel
            key={local.id}
            photo={local}
            currency={currencyOf?.(local.tripId)}
            onClose={onClose}
          />
        ) : entry.kind === 'remote' ? (
          <MemberPhotoPanel key={entry.r.id} photo={entry.r} onClose={onClose} />
        ) : null}
      </div>
    </BottomSheet>
  );
}
