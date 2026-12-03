/**
 * 화면 이동 계산 (사용자 요청 2026-12-03 "입력칸·버튼을 누른 뒤 생기는 것이 가려지지 않게").
 * 입력칸·버튼(anchor)은 화면 안에 두고, 그 아래 함께 봐야 할 것(아래 끝 bottom)이 가려지면 그만큼 올린다.
 * anchor가 화면 위로 밀려 나가지는 않게 한다. 숫자는 모두 화면(client) 좌표
 */
export interface RevealBox {
  /** 보이는 칸 위·아래 (머리 막대·자판 뺀 것) */
  viewTop: number;
  viewBottom: number;
  /** 누른 칸 위·아래 */
  anchorTop: number;
  anchorBottom: number;
  /** 함께 보여 줄 것의 아래 끝 (없으면 anchorBottom) */
  bottom: number;
}

/** 이만큼 띄워서 보여 준다 (px) */
export const REVEAL_GAP = 12;

/** 얼마나 내려야(+)·올려야(−) 하는지. 0이면 그대로 */
export function revealDelta(b: RevealBox, gap = REVEAL_GAP): number {
  // 누른 칸이 위로 가려졌으면 먼저 그 칸이 보이게
  if (b.anchorTop < b.viewTop + gap) return b.anchorTop - b.viewTop - gap;
  const need = Math.max(b.bottom, b.anchorBottom) + gap - b.viewBottom;
  if (need <= 0) return 0;
  const room = b.anchorTop - b.viewTop - gap;
  return Math.max(0, Math.min(need, room));
}

/**
 * 입력칸을 눌렀을 때: 보이는 칸 위쪽 45% 밖이면 위쪽으로 올려 아래(검색 결과·버튼) 자리를 만든다 (2026-11-02 규칙).
 * 시트 안도 같은 규칙 — 시트 안 스크롤만 움직인다
 */
export function focusDelta(b: Omit<RevealBox, 'bottom'>, gap = REVEAL_GAP): number {
  const h = b.viewBottom - b.viewTop;
  if (b.anchorTop >= b.viewTop + gap && b.anchorBottom <= b.viewTop + h * 0.45) return 0;
  return b.anchorTop - b.viewTop - gap;
}

/** 스크롤되는 가장 가까운 칸 (없으면 문서) */
export function scrollParent(el: Element): HTMLElement {
  for (let p = el.parentElement; p; p = p.parentElement) {
    const oy = getComputedStyle(p).overflowY;
    if ((oy === 'auto' || oy === 'scroll') && p.scrollHeight > p.clientHeight) return p;
  }
  return (document.scrollingElement as HTMLElement | null) ?? document.documentElement;
}

/** 스크롤 칸에서 실제로 보이는 위·아래 (자판·머리 막대 뺀 것) */
export function viewOf(scroller: HTMLElement): { viewTop: number; viewBottom: number } {
  const vv = window.visualViewport;
  const visBottom = vv ? vv.offsetTop + vv.height : window.innerHeight;
  const isDoc = scroller === document.scrollingElement || scroller === document.documentElement;
  let view: { viewTop: number; viewBottom: number };
  if (isDoc) {
    const bar = Number.parseFloat(
      getComputedStyle(document.documentElement).getPropertyValue('--topbar-h'),
    );
    view = {
      viewTop: (vv?.offsetTop ?? 0) + (Number.isFinite(bar) ? bar : 0),
      viewBottom: visBottom,
    };
  } else {
    const r = scroller.getBoundingClientRect();
    view = { viewTop: r.top, viewBottom: Math.min(r.bottom, visBottom) };
  }
  return { ...view, viewBottom: Math.min(view.viewBottom, bottomBarTop(scroller, isDoc, view)) };
}

/** 아래에 붙은 줄(탭 바·[여행 만들기]·저장/취소)이 덮는 곳은 보이는 칸에서 뺀다. 같은 층(시트 안/밖)만 */
const BOTTOM_BARS = '[data-bottom-bar], [data-sheet-footer], .tp-tabbar, [data-kb-hide]';
function bottomBarTop(
  scroller: HTMLElement,
  isDoc: boolean,
  view: { viewTop: number; viewBottom: number },
): number {
  const layer = isDoc ? null : scroller.closest('[role=dialog]');
  let top = Infinity;
  document.querySelectorAll(BOTTOM_BARS).forEach((bar) => {
    if ((bar.closest('[role=dialog]') ?? null) !== layer) return;
    const r = bar.getBoundingClientRect();
    // 보이는 칸 아래쪽 절반에 걸친 것만 (화면 중간에 있는 같은 표시는 무시)
    const mid = (view.viewTop + view.viewBottom) / 2;
    if (r.height > 0 && r.top < view.viewBottom && r.top > mid) top = Math.min(top, r.top);
  });
  return top;
}

const smooth = (): ScrollBehavior =>
  window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth';

function scrollByIn(scroller: HTMLElement, delta: number) {
  if (Math.abs(delta) < 2) return;
  const isDoc = scroller === document.scrollingElement || scroller === document.documentElement;
  if (isDoc) window.scrollBy?.({ top: delta, behavior: smooth() });
  else scroller.scrollBy?.({ top: delta, behavior: smooth() });
}

/** anchor는 보이게 두고, 그 아래 bottomEl(들)까지 보이게 화면을 옮긴다 */
export function reveal(anchor: Element, below: readonly Element[] = []): void {
  const scroller = scrollParent(anchor);
  const a = anchor.getBoundingClientRect();
  if (a.height === 0 && a.width === 0) return;
  const bottoms = below.map((e) => e.getBoundingClientRect()).filter((r) => r.height > 0);
  const delta = revealDelta({
    ...viewOf(scroller),
    anchorTop: a.top,
    anchorBottom: a.bottom,
    bottom: Math.max(a.bottom, ...bottoms.map((r) => r.bottom)),
  });
  scrollByIn(scroller, delta);
}

/** 입력칸을 눌렀을 때 (위 focusDelta) */
export function revealFocused(input: Element): void {
  const scroller = scrollParent(input);
  const a = input.getBoundingClientRect();
  scrollByIn(
    scroller,
    focusDelta({ ...viewOf(scroller), anchorTop: a.top, anchorBottom: a.bottom }),
  );
}

/**
 * 결과·오류 같은 새로 생긴 칸을 보이게 (화면 밖일 때만). 위가 보이게 두고, 다 들어가면 아래 끝까지.
 * 위쪽으로 지나갔으면 그 칸 위로
 */
export function revealBlock(el: Element): void {
  const scroller = scrollParent(el);
  const r = el.getBoundingClientRect();
  if (r.height === 0 && r.width === 0) return;
  const v = viewOf(scroller);
  let delta = 0;
  if (r.top < v.viewTop + REVEAL_GAP) delta = r.top - v.viewTop - REVEAL_GAP;
  else if (r.bottom + REVEAL_GAP > v.viewBottom)
    delta = Math.min(r.bottom + REVEAL_GAP - v.viewBottom, r.top - v.viewTop - REVEAL_GAP);
  scrollByIn(scroller, delta);
}

/**
 * 저장할 때 빠진·틀린 칸으로 옮기고 바로 입력하게 (사용자 요청 2026-12-03).
 * 그 칸이 지금 화면에 없으면(다른 종류 칸) 아무것도 안 한다
 */
export function focusField(id: string): void {
  const el = document.getElementById(id);
  if (!(el instanceof HTMLElement)) return;
  el.focus({ preventScroll: true });
  revealBlock(el.closest('label') ?? el);
}
