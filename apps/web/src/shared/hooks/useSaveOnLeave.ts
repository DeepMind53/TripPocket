import { useEffect, useRef } from 'react';

/**
 * 칸을 벗어날 때 저장하는 입력(onBlur)의 빈틈: 입력하던 채로 화면이 사라지거나 앱이 뒤로 가면
 * blur가 오지 않아 글이 사라진다 — 그때도 저장한다. save는 바뀐 것이 없으면 아무 일도 하지 않아야 한다
 */
export function useSaveOnLeave(save: () => void): void {
  const latest = useRef(save);
  useEffect(() => {
    latest.current = save;
  });
  useEffect(() => {
    const onHide = () => {
      if (document.visibilityState === 'hidden') latest.current();
    };
    document.addEventListener('visibilitychange', onHide);
    return () => {
      document.removeEventListener('visibilitychange', onHide);
      latest.current();
    };
  }, []);
}
