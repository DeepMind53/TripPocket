import { useEffect, useRef, type RefObject } from 'react';
import { revealBlock } from '../lib/reveal';

/**
 * 누른 결과가 화면 밖에 생기면 그쪽으로 옮긴다 (사용자 요청 2026-12-03): AI 추천 결과·최저가 결과·방금 넣은 준비물 등.
 * key가 바뀔 때마다(처음 그릴 때와 빈 값은 빼고) 그린 뒤 ref 칸이 보이게
 */
export function useRevealOn(ref: RefObject<Element | null>, key: unknown): void {
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    if (key === null || key === undefined || key === false || key === 0 || key === '') return;
    const id = window.requestAnimationFrame(() => {
      if (ref.current) revealBlock(ref.current);
    });
    return () => window.cancelAnimationFrame(id);
  }, [ref, key]);
}
