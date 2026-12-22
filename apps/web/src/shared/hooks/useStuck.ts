import { useEffect, type RefObject } from 'react';

/**
 * 위에 붙은(sticky) 줄이 실제로 붙어 있는 동안 `data-stuck` 속성을 단다 (2026-12-23 사용자 요청 "흰 띠가 배경과 어색").
 * 평소엔 투명하게 두고, 붙어서 아래 글이 지나갈 때만 반투명 유리를 깔기 위함.
 * 판단: 바로 앞 형제(높이 0 표지)가 줄보다 위로 올라갔으면 붙은 것. React 상태를 쓰지 않아 스크롤 중 다시 그리지 않는다.
 * 스크롤 감시는 하나만 두고 등록된 줄을 한 프레임에 한 번씩 살핀다.
 */
const watched = new Set<HTMLElement>();
let raf = 0;

function check() {
  raf = 0;
  for (const el of watched) {
    const mark = el.previousElementSibling;
    if (!mark) continue;
    const stuck = mark.getBoundingClientRect().top < el.getBoundingClientRect().top - 0.5;
    if (stuck !== el.hasAttribute('data-stuck')) el.toggleAttribute('data-stuck', stuck);
  }
}

function schedule() {
  if (!raf) raf = requestAnimationFrame(check);
}

export function useStuck(ref: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (watched.size === 0) {
      document.addEventListener('scroll', schedule, { passive: true, capture: true });
      window.addEventListener('resize', schedule, { passive: true });
    }
    watched.add(el);
    schedule();
    return () => {
      watched.delete(el);
      el.removeAttribute('data-stuck');
      if (watched.size === 0) {
        document.removeEventListener('scroll', schedule, { capture: true });
        window.removeEventListener('resize', schedule);
        if (raf) cancelAnimationFrame(raf);
        raf = 0;
      }
    };
  }, [ref]);
}
