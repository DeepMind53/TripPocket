import { RESERVE_APPS, type ReserveApp, type ReserveLinks } from '@trippocket/shared';

/**
 * 음식점 예약 앱 연결 (실험실 "음식점 예약 앱", 사용자 결정 2026-12-04).
 * 가게가 앱에 있는지 알려 주는 공개 API가 없어서, 붙여 둔 링크가 있으면 그 예약 페이지를, 없으면 이름으로 찾기를 연다.
 * 외부 호출 없음 — 누를 때 그 앱·웹으로 넘길 뿐
 */
export { RESERVE_APPS, type ReserveApp };

export interface ReserveLink {
  /** 앱 전용 주소 (네이버 지도 앱) */
  app?: string;
  web: string;
  /** direct = 붙여 둔 가게 링크, search = 이름으로 찾기 */
  how: 'direct' | 'search';
}

/** 앱 로고 (각 서비스 아이콘, public/reserve — 오프라인에도 보이게 서비스 워커가 미리 받는다) */
export const RESERVE_LOGO: Record<ReserveApp, string> = {
  naver: '/reserve/naver.png',
  catchtable: '/reserve/catchtable.png',
  tabling: '/reserve/tabling.png',
};

const HOSTS: Record<ReserveApp, RegExp> = {
  naver: /(^|\.)naver\.(com|me)$/,
  catchtable: /(^|\.)catchtable\.(co\.kr|net|com)$/,
  tabling: /(^|\.)tabling\.(co\.kr|com|link)$/,
};

/** 공유 글("가게 이름 https://naver.me/xx")에서 첫 https 주소 */
export function firstUrl(text: string): string | null {
  const m = /https:\/\/[^\s<>"']+/.exec(text);
  return m ? m[0].replace(/[).,]+$/, '').slice(0, 500) : null;
}

/** 어느 앱 링크인지 (주소 이름으로) — 모르면 null */
export function reserveAppOf(url: string): ReserveApp | null {
  let host: string;
  try {
    const u = new URL(url);
    if (u.protocol !== 'https:') return null;
    host = u.hostname.toLowerCase();
  } catch {
    return null;
  }
  return RESERVE_APPS.find((app) => HOSTS[app].test(host)) ?? null;
}

const enc = encodeURIComponent;

/** 누르면 열 주소: 붙여 둔 링크 → 그대로, 없으면 이름으로 찾기 */
export function reserveLink(
  app: ReserveApp,
  name: string,
  links: ReserveLinks | undefined,
  appName: string,
): ReserveLink {
  const saved = links?.[app];
  if (saved) return { web: saved, how: 'direct' };
  const q = name.trim();
  switch (app) {
    case 'naver':
      // 네이버 지도 앱 공식 검색 링크 — 가게 화면의 [예약]으로 네이버 예약
      return {
        app: `nmap://search?query=${enc(q)}&appname=${enc(appName)}`,
        web: `https://map.naver.com/p/search/${enc(q)}`,
        how: 'search',
      };
    case 'catchtable':
      // 공식 문서는 없는 웹 검색 주소 (2026-12-04 확인) — 바뀌면 첫 화면이 열린다
      return {
        web: `https://app.catchtable.co.kr/ct/map/COMMON?showTabs=true&serviceType=INTEGRATION&keyword=${enc(q)}&keywordSearch=${enc(q)}`,
        how: 'search',
      };
    case 'tabling':
      // 테이블링 웹 검색 화면 (2026-12-04 사이트에서 확인한 keyword 주소, 공식 문서는 없다)
      return { web: `https://www.tabling.co.kr/search?keyword=${enc(q)}`, how: 'search' };
  }
}

/** 링크 하나 넣기·빼기 (빈 객체면 undefined) */
export function withReserveLink(
  links: ReserveLinks | undefined,
  app: ReserveApp,
  url: string | null,
): ReserveLinks | undefined {
  const next: ReserveLinks = { ...links };
  if (url) next[app] = url;
  else delete next[app];
  return Object.keys(next).length ? next : undefined;
}
