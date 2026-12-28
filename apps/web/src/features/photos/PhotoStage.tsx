import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useRef, type ReactNode } from 'react';
import { useTranslation } from '../../i18n';

const SWIPE = 50;

/** 큰 사진 칸: 좌우로 밀거나 화살표로 넘기기 (사진 창·후기 사진 공용) */
export function PhotoStage({
  n,
  onGo,
  children,
}: {
  /** 사진 수 — 1장이면 넘기기 없음 */
  n: number;
  onGo: (d: -1 | 1) => void;
  children: ReactNode;
}) {
  const { t } = useTranslation();
  const start = useRef<number | null>(null);
  const arrow =
    'absolute top-1/2 grid size-11 -translate-y-1/2 place-items-center rounded-full bg-black/45 text-white';
  return (
    <div
      className="relative touch-pan-y overflow-hidden rounded-card bg-[#111418] select-none"
      onPointerDown={(e) => (start.current = e.clientX)}
      onPointerUp={(e) => {
        const s = start.current;
        start.current = null;
        if (s === null || n < 2) return;
        const dx = e.clientX - s;
        if (Math.abs(dx) > SWIPE) onGo(dx < 0 ? 1 : -1);
      }}
      onPointerCancel={() => (start.current = null)}
    >
      {children}
      {n > 1 && (
        <>
          <button
            type="button"
            aria-label={t('photoShare.prev')}
            onClick={() => onGo(-1)}
            className={`${arrow} left-2`}
          >
            <ChevronLeft aria-hidden="true" className="size-5" />
          </button>
          <button
            type="button"
            aria-label={t('photoShare.next')}
            onClick={() => onGo(1)}
            className={`${arrow} right-2`}
          >
            <ChevronRight aria-hidden="true" className="size-5" />
          </button>
        </>
      )}
    </div>
  );
}
