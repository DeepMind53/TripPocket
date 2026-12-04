import { useRef, type MouseEvent, type PointerEvent, type TouchEvent } from 'react';

/**
 * 일정 목록 손동작 (PlanPage에서 뺌, docs/35 A3).
 * C5: 하루 보기에서 목록을 옆으로 밀면 이전·다음 날 / C4: 일정을 꾹 누르면 편집 모드 (2026-10-26 정식)
 */
export function usePlanGestures({
  day,
  dayCount,
  swipeOn,
  pressOn,
  onDay,
  onLongPress,
}: {
  /** 하루 보기면 그날 번호(1부터), 아니면 null */
  day: number | null;
  dayCount: number;
  swipeOn: boolean;
  pressOn: boolean;
  onDay: (day: number) => void;
  onLongPress: () => void;
}) {
  const touch = useRef<{ x: number; y: number } | null>(null);
  const press = useRef<{ x: number; y: number; timer: number } | null>(null);
  const swallowClick = useRef(false);
  const cancelPress = () => {
    if (press.current) window.clearTimeout(press.current.timer);
    press.current = null;
  };
  return {
    ...(swipeOn && day !== null
      ? {
          onTouchStart: (e: TouchEvent) => {
            const p = e.touches[0]!;
            touch.current = { x: p.clientX, y: p.clientY };
          },
          onTouchEnd: (e: TouchEvent) => {
            const s = touch.current;
            touch.current = null;
            const p = e.changedTouches[0];
            if (!s || !p) return;
            const dx = p.clientX - s.x;
            const dy = p.clientY - s.y;
            if (Math.abs(dx) < 60 || Math.abs(dx) < Math.abs(dy) * 2) return;
            const next = day + (dx < 0 ? 1 : -1);
            if (next >= 1 && next <= dayCount) onDay(next);
          },
        }
      : {}),
    ...(pressOn
      ? {
          onPointerDown: (e: PointerEvent) => {
            if (!(e.target as Element).closest('[data-item-row]')) return;
            cancelPress();
            const timer = window.setTimeout(() => {
              press.current = null;
              swallowClick.current = true;
              navigator.vibrate?.(15);
              onLongPress();
            }, 500);
            press.current = { x: e.clientX, y: e.clientY, timer };
          },
          onPointerMove: (e: PointerEvent) => {
            const p = press.current;
            if (p && Math.hypot(e.clientX - p.x, e.clientY - p.y) > 10) cancelPress();
          },
          onPointerUp: cancelPress,
          onPointerCancel: cancelPress,
          onContextMenu: (e: MouseEvent) => {
            if ((e.target as Element).closest('[data-item-row]')) e.preventDefault();
          },
          onClickCapture: (e: MouseEvent) => {
            if (!swallowClick.current) return;
            swallowClick.current = false;
            e.stopPropagation();
            e.preventDefault();
          },
        }
      : {}),
  };
}
