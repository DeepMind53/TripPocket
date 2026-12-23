import { Camera, Zap } from 'lucide-react';
import { useEffect, useRef, useState, type PointerEvent } from 'react';
import { createPortal } from 'react-dom';
import { create } from 'zustand';

/**
 * 빠른 메뉴 ⚡ 플로팅 버튼 — 누르면 메뉴, 누른 채 끌었다 놓으면 그 자리로 옮긴다.
 * 놓으면 가까운 옆 가장자리에 붙고, 위치는 이 기기에 저장 (화면마다 같은 자리).
 * 처음 자리: 오른쪽, 하단 탭 바로 위 (엄지 영역 — 2026-10-24 사용자 결정, docs/16 A1).
 * 스크롤하는 동안은 작고 흐리게(아래 내용을 가리지 않게), 멈추면 0.8초 뒤 원래대로.
 * 화면 목록 끝에는 버튼 높이만큼 여백(AppShell·TripLayout main)
 */
const SIZE = 52;
const EDGE = 16;
/** 앱 화면 폭 (AppShell·TripLayout max-w-[560px]) — 태블릿 등 넓은 화면에서도 앱 영역 안쪽 가장자리에 붙게 (사용자 요청 2026-10-26) */
const APP_MAX = 560;
/** 화면 끝 또는 앱 영역 끝 중 안쪽 + 여백 */
const sideInset = (side: 'left' | 'right') =>
  `max(${EDGE}px, calc((100vw - ${APP_MAX}px) / 2 + ${EDGE}px), env(safe-area-inset-${side}, 0px))`;
/** 하단 탭(약 64px) + 여유 — 탭을 가리지 않게 */
const BOTTOM_RESERVED = 84;
const TOP_RESERVED = 72;
const KEY = 'tp-quick-fab';
const DRAG_START = 8;
/** 이만큼 꾹 누르면 놓을 때 사진 찍기 (2026-12-23 사용자 요청) */
const HOLD_MS = 2000;
/** 누르고 이만큼 지나면 채워지는 고리를 보여 준다 (짧게 누를 때는 안 보이게) */
const RING_AFTER = 300;

interface FabPos {
  side: 'left' | 'right';
  /** 버튼 위쪽 위치 / 화면 높이 (0~1) — 화면 크기가 바뀌어도 비슷한 자리 */
  y: number;
}
// y = 1 → 아래 한계(하단 탭 위)에 붙음
const DEFAULT: FabPos = { side: 'right', y: 1 };
// 스크롤을 멈추고 이만큼 뒤에 원래 크기·밝기로 (사용자 요청 2026-11-10)
const SETTLE_MS = 2000;

function load(): FabPos {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? 'null') as FabPos | null;
    if (v && (v.side === 'left' || v.side === 'right') && v.y >= 0 && v.y <= 1) return v;
  } catch {
    // 저장소를 못 쓰면 기본 자리
  }
  return DEFAULT;
}
const usePos = create<FabPos>(load);
function save(p: FabPos) {
  usePos.setState(p);
  try {
    localStorage.setItem(KEY, JSON.stringify(p));
  } catch {
    // 저장 못 해도 이번에는 그 자리
  }
}

const clampTop = (top: number, h: number) =>
  Math.min(Math.max(top, TOP_RESERVED), Math.max(TOP_RESERVED, h - BOTTOM_RESERVED - SIZE));

/** 설정의 "⚡ 버튼 위치 처음으로" */
// eslint-disable-next-line react-refresh/only-export-components -- 설정 화면에서 부르는 함수, 개발 중 새로고침 방식에만 영향
export function resetQuickButtonPosition(): void {
  save(DEFAULT);
}

/** 위·아래 어느 쪽이든 스크롤하는 동안 작고 흐리게, 멈추고 2초 뒤 원래대로 (사용자 요청 2026-11-10, 전에는 아래로만) */
function useScrolling(): boolean {
  const [on, setOn] = useState(false);
  useEffect(() => {
    let timer = 0;
    const onScroll = () => {
      window.clearTimeout(timer);
      setOn(true);
      timer = window.setTimeout(() => setOn(false), SETTLE_MS);
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      window.clearTimeout(timer);
    };
  }, []);
  return on;
}

function useViewport() {
  const [vp, setVp] = useState(() => ({ w: window.innerWidth, h: window.innerHeight }));
  useEffect(() => {
    const on = () => setVp({ w: window.innerWidth, h: window.innerHeight });
    window.addEventListener('resize', on);
    return () => window.removeEventListener('resize', on);
  }, []);
  return vp;
}

/** 처음 한 번 "자주 쓰는 기능은 여기" 말풍선 (docs/16 G1) — 이 기기에 기록 */
const HINT_KEY = 'tp-quick-hint';
const hintSeen = () => {
  try {
    return localStorage.getItem(HINT_KEY) === '1';
  } catch {
    return true;
  }
};

export function FloatingQuickButton({
  label,
  onOpen,
  hintText,
  onLongPress,
  holdText,
}: {
  label: string;
  onOpen: () => void;
  /** 처음 한 번 보여 줄 안내 */
  hintText?: string;
  /** 2초 꾹 눌렀다 놓으면 (사진 찍기) — 카메라는 놓는 순간(사용자 동작 안)에 열어야 아이폰에서도 열린다 */
  onLongPress?: () => void;
  /** 2초가 차면 버튼 옆에 보이는 말 ("놓으면 사진 찍기") */
  holdText?: string;
}) {
  const [hint, setHint] = useState(() => !!hintText && !hintSeen());
  const closeHint = () => {
    setHint(false);
    try {
      localStorage.setItem(HINT_KEY, '1');
    } catch {
      // 기록 못 하면 다음에 한 번 더 보일 뿐
    }
  };
  useEffect(() => {
    if (!hint) return;
    const id = window.setTimeout(closeHint, 8000);
    return () => window.clearTimeout(id);
  }, [hint]);
  const pos = usePos();
  const vp = useViewport();
  const compact = useScrolling();
  const [drag, setDrag] = useState<{ x: number; y: number } | null>(null);
  const start = useRef<{ x: number; y: number; moved: boolean } | null>(null);
  /** 끌기로 끝난 누름은 클릭(메뉴 열기)으로 치지 않는다 */
  const swallowClick = useRef(false);
  // 꾹 누르기: holding = 고리 채우는 중, armed = 2초가 차서 놓으면 사진
  const [hold, setHold] = useState<'idle' | 'holding' | 'armed'>('idle');
  const holdTimers = useRef<number[]>([]);
  const clearHold = () => {
    holdTimers.current.forEach((id) => window.clearTimeout(id));
    holdTimers.current = [];
  };
  useEffect(() => clearHold, []);

  const onPointerDown = (e: PointerEvent<HTMLButtonElement>) => {
    start.current = { x: e.clientX, y: e.clientY, moved: false };
    e.currentTarget.setPointerCapture?.(e.pointerId);
    if (!onLongPress) return;
    clearHold();
    holdTimers.current = [
      window.setTimeout(() => setHold('holding'), RING_AFTER),
      window.setTimeout(() => {
        setHold('armed');
        navigator.vibrate?.(30);
      }, HOLD_MS),
    ];
  };
  const onPointerMove = (e: PointerEvent<HTMLButtonElement>) => {
    const s = start.current;
    if (!s) return;
    if (!s.moved && Math.hypot(e.clientX - s.x, e.clientY - s.y) < DRAG_START) return;
    s.moved = true;
    // 끌기 시작하면 꾹 누르기는 취소
    clearHold();
    setHold('idle');
    setDrag({ x: e.clientX - SIZE / 2, y: e.clientY - SIZE / 2 });
  };
  const onPointerUp = (e: PointerEvent<HTMLButtonElement>) => {
    const s = start.current;
    start.current = null;
    clearHold();
    if (hold === 'holding') setHold('idle');
    if (!s?.moved) return;
    swallowClick.current = true;
    setDrag(null);
    const top = clampTop(e.clientY - SIZE / 2, vp.h);
    save({ side: e.clientX < vp.w / 2 ? 'left' : 'right', y: top / vp.h });
  };

  // 끌 때도 앱 영역 안에서만
  const appWidth = Math.min(vp.w, APP_MAX);
  const appLeft = (vp.w - appWidth) / 2;
  const top = drag ? drag.y : clampTop(pos.y * vp.h, vp.h);
  const sideStyle = drag
    ? { left: Math.min(Math.max(drag.x, appLeft), appLeft + appWidth - SIZE) }
    : pos.side === 'left'
      ? { left: sideInset('left') }
      : { right: sideInset('right') };

  return createPortal(
    <>
      {hint && !drag && (
        <button
          type="button"
          onClick={closeHint}
          style={{
            top: top - 52,
            ...(pos.side === 'left' ? { left: sideInset('left') } : { right: sideInset('right') }),
          }}
          className="fixed z-40 max-w-[220px] rounded-btn bg-fg px-3 py-2 text-left text-caption text-bg shadow-lg"
        >
          {hintText} ✕
        </button>
      )}
      <button
        type="button"
        aria-label={label}
        data-dragging={drag ? '' : undefined}
        data-compact={compact && !drag ? '' : undefined}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={() => {
          start.current = null;
          setDrag(null);
          clearHold();
          setHold('idle');
        }}
        // 꾹 누를 때 휴대폰 메뉴(복사·저장)가 뜨지 않게
        onContextMenu={(e) => e.preventDefault()}
        onClick={() => {
          if (hint) closeHint();
          if (swallowClick.current) {
            swallowClick.current = false;
            setHold('idle');
            return;
          }
          if (hold === 'armed' && onLongPress) {
            setHold('idle');
            onLongPress();
            return;
          }
          setHold('idle');
          onOpen();
        }}
        data-quick-fab=""
        style={{ top, width: SIZE, height: SIZE, ...sideStyle }}
        className="fixed z-40 grid touch-none place-items-center rounded-full bg-primary text-on-primary shadow-lg transition-[left,right,top,scale,opacity] duration-200 select-none data-[compact]:scale-75 data-[compact]:opacity-60 data-[dragging]:scale-110 data-[dragging]:transition-none [&>svg]:size-6"
      >
        {hold === 'armed' ? <Camera aria-hidden="true" /> : <Zap aria-hidden="true" />}
        {hold !== 'idle' && (
          // 2초까지 채워지는 고리
          <svg
            aria-hidden="true"
            viewBox="0 0 56 56"
            className="pointer-events-none absolute -inset-1 size-[calc(100%+8px)]! -rotate-90"
          >
            <circle
              cx="28"
              cy="28"
              r="26"
              fill="none"
              stroke="currentColor"
              strokeWidth="3"
              strokeLinecap="round"
              pathLength={100}
              className={hold === 'armed' ? 'text-primary' : 'tp-hold-ring text-primary'}
              strokeDasharray="100"
              strokeDashoffset={hold === 'armed' ? 0 : 100}
            />
          </svg>
        )}
      </button>
      {hold === 'armed' && holdText && (
        <span
          role="status"
          style={{
            top: top - 40,
            ...(pos.side === 'left' ? { left: sideInset('left') } : { right: sideInset('right') }),
          }}
          className="pointer-events-none fixed z-40 rounded-btn bg-fg px-3 py-1.5 text-caption font-medium whitespace-nowrap text-bg shadow-lg"
        >
          {holdText}
        </span>
      )}
    </>,
    document.body,
  );
}
