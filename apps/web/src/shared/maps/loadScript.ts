const loading = new Map<string, Promise<void>>();

/** 지도 SDK 스크립트를 한 번만 넣는다 (npm 패키지 없이 제공자 공식 스크립트) */
export function loadScript(src: string, ready: () => boolean): Promise<void> {
  if (ready()) return Promise.resolve();
  let p = loading.get(src);
  if (!p) {
    p = new Promise<void>((resolve, reject) => {
      const s = document.createElement('script');
      s.src = src;
      s.async = true;
      s.onerror = () => {
        loading.delete(src);
        reject(new Error(`지도 스크립트를 불러오지 못했어요: ${new URL(src).host}`));
      };
      s.onload = () => {
        // 일부 SDK는 onload 뒤 비동기로 준비된다
        const started = Date.now();
        const wait = () => {
          if (ready()) resolve();
          else if (Date.now() - started > 10_000) {
            // 실패한 약속을 남겨 두면 다음에 열 때도 바로 실패한다 → 다시 시도할 수 있게 지운다
            loading.delete(src);
            reject(new Error('지도 준비 시간이 지났어요'));
          } else setTimeout(wait, 50);
        };
        wait();
      };
      document.head.appendChild(s);
    });
    loading.set(src, p);
  }
  return p;
}

/** 원 안에 숫자가 있는 핀 (SVG) — 두 제공자 모두 이미지로 쓴다 */
export function pinSvg(
  label: string,
  color: string,
  ink: string = color,
  shape: 'stop' | 'lodging' = 'stop',
): string {
  // 숙소: 진한 둥근 네모 + 흰 침대 그림 (번호 없음) — 일정 번호 점과 한눈에 구분 (2026-11-25)
  if (shape === 'lodging') {
    const bed = `<svg xmlns="http://www.w3.org/2000/svg" width="30" height="30" viewBox="0 0 30 30"><rect x="1" y="1" width="28" height="28" rx="8" fill="white"/><rect x="3.5" y="3.5" width="23" height="23" rx="6" fill="${color}"/><g transform="translate(7 7) scale(0.667)" fill="none" stroke="white" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M2 20v-8a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v8"/><path d="M4 10V6a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v4"/><path d="M12 4v6"/><path d="M2 18h20"/></g></svg>`;
    return `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(bed)}`;
  }
  // 일정의 역 점과 같은 모양 (docs/29 §7.6): 흰 바탕 + 노선 색 고리 + 진한 노선 색 번호, 바깥 흰 테두리로 지도 위에서도 또렷하게
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="30" height="30" viewBox="0 0 30 30"><circle cx="15" cy="15" r="14" fill="white"/><circle cx="15" cy="15" r="10.5" fill="white" stroke="${color}" stroke-width="4"/><text x="15" y="19.5" text-anchor="middle" font-family="sans-serif" font-size="12" font-weight="700" fill="${ink}">${label}</text></svg>`;
  return `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(svg)}`;
}
