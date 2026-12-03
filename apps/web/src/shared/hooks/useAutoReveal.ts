import { useEffect } from 'react';
import { reveal, revealFocused } from '../lib/reveal';

const TEXT_TYPES = new Set(['text', 'search', 'tel', 'url', 'email', 'number', '']);
/** 누른 뒤 아래에 생기는 것을 지켜보는 시간 (검색 결과는 서버를 다녀와서 늦게 온다) */
const WATCH_MS = 20_000;

/** 화면에 붙어 있는(position: fixed) 칸 안인지 */
function isPinned(el: Element): boolean {
  for (let p: Element | null = el; p && p !== document.body; p = p.parentElement)
    if (getComputedStyle(p).position === 'fixed') return true;
  return false;
}

const isTextInput = (el: EventTarget | null): el is HTMLInputElement | HTMLTextAreaElement =>
  el instanceof HTMLTextAreaElement || (el instanceof HTMLInputElement && TEXT_TYPES.has(el.type));

/**
 * 입력칸·펼치기 버튼이 가려지지 않게 화면을 옮긴다 (사용자 요청 2026-11-02, 2026-12-03 넓힘).
 * - 입력칸을 누르면 자판이 뜬 뒤 그 칸을 보이는 칸 위쪽으로 (시트 안이면 시트 안에서만) — A1
 * - 글자를 친 뒤 그 아래 생기는 [장소 검색]·검색 결과·후보·안내도 보이게 (입력칸은 화면 밖으로 밀지 않음) — A2
 * - 입력하는 동안 아래 탭 바·빠른 메뉴 버튼을 숨긴다 (자판 위로 따라 올라와 입력칸을 가림, index.css `kb-open`) — A3
 * - 펼치기 버튼(aria-expanded)을 눌러 아래로 열린 목록이 화면 밖이면 보이게 — A4
 * 자판 관련(A1·A3)은 터치 화면에서만. 화면 크기·자판 높이가 폰마다 달라 visualViewport로 실제 보이는 높이를 쓴다
 */
export function useAutoReveal(): void {
  useEffect(() => {
    const touch = !!window.matchMedia?.('(pointer: coarse)').matches;
    const root = document.documentElement;
    let focusTimer = 0;
    let kbTimer = 0;
    let stopWatch: (() => void) | null = null;

    // anchor 아래에 새로 생기는 것을 지켜보다가 보이게 (지켜보는 시간이 지나거나 다른 것을 누르면 그만)
    const watch = (anchor: Element, keepWhile?: () => boolean) => {
      stopWatch?.();
      let pending: Element[] = [];
      let timer = 0;
      const flush = () => {
        timer = 0;
        if (!anchor.isConnected || (keepWhile && !keepWhile())) return;
        const a = anchor.getBoundingClientRect();
        const limit = a.bottom + (window.visualViewport?.height ?? window.innerHeight);
        let pinned = false;
        const below = pending.filter((e) => {
          if (!e.isConnected) return false;
          // 화면에 붙어 있는 것(저장 줄·알림)은 따라 내릴 대상이 아니다 — 그것이 입력칸을 가리면 입력칸만 보이게
          if (isPinned(e)) return !(pinned = true);
          const r = e.getBoundingClientRect();
          return r.height > 0 && r.top >= a.top && r.top <= limit;
        });
        pending = [];
        if (below.length > 0 || pinned) reveal(anchor, below);
      };
      const mo = new MutationObserver((records) => {
        for (const r of records)
          r.addedNodes.forEach((n) => {
            if (n instanceof Element) pending.push(n);
            else if (n.parentElement) pending.push(n.parentElement);
          });
        if (pending.length && !timer) timer = window.setTimeout(flush, 120);
      });
      mo.observe(document.body, { childList: true, subtree: true });
      const end = window.setTimeout(() => stop(), WATCH_MS);
      const stop = () => {
        mo.disconnect();
        window.clearTimeout(timer);
        window.clearTimeout(end);
        if (stopWatch === stop) stopWatch = null;
      };
      stopWatch = stop;
    };

    const onFocusIn = (e: FocusEvent) => {
      const el = e.target;
      if (!isTextInput(el)) {
        // 입력칸 밖을 누르면(버튼 등) 지켜보던 것은 그대로 — 버튼이 결과를 늦게 띄울 수 있다
        return;
      }
      window.clearTimeout(kbTimer);
      if (touch) root.classList.add('kb-open');
      watch(el);
      if (!touch) return;
      window.clearTimeout(focusTimer);
      // 자판이 올라오는 동안 기다렸다가
      focusTimer = window.setTimeout(() => {
        if (document.activeElement === el) revealFocused(el);
      }, 350);
    };
    const onFocusOut = () => {
      window.clearTimeout(kbTimer);
      // 다음 입력칸으로 바로 옮겨 가면 탭 바가 깜빡이지 않게 조금 기다린다
      kbTimer = window.setTimeout(() => {
        if (!isTextInput(document.activeElement)) root.classList.remove('kb-open');
      }, 150);
    };
    // 펼치기 버튼: 누르기 직전부터 지켜본다 (React가 그리기 전에) — 열렸을 때만 옮긴다
    const onClick = (e: MouseEvent) => {
      const btn = (e.target as Element | null)?.closest?.('[aria-expanded]');
      if (!btn || btn.getAttribute('aria-expanded') === 'true') return;
      watch(btn, () => btn.getAttribute('aria-expanded') === 'true');
    };

    // 사용자가 직접 화면을 움직이면 그때부터는 따라가지 않는다
    const onUserScroll = () => stopWatch?.();

    document.addEventListener('focusin', onFocusIn);
    document.addEventListener('focusout', onFocusOut);
    document.addEventListener('click', onClick, true);
    document.addEventListener('touchmove', onUserScroll, { passive: true });
    document.addEventListener('wheel', onUserScroll, { passive: true });
    return () => {
      window.clearTimeout(focusTimer);
      window.clearTimeout(kbTimer);
      stopWatch?.();
      root.classList.remove('kb-open');
      document.removeEventListener('focusin', onFocusIn);
      document.removeEventListener('focusout', onFocusOut);
      document.removeEventListener('click', onClick, true);
      document.removeEventListener('touchmove', onUserScroll);
      document.removeEventListener('wheel', onUserScroll);
    };
  }, []);
}
