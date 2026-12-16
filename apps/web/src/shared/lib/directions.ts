import { countUse } from './usageCount';

/**
 * 길찾기 · 지도 열기 딥링크 (docs/10 §5). 외부 API·비용 없이 사용자가 쓰는 지도 앱으로 넘긴다.
 * 출발지를 비워 두면 지도 앱이 "현재 위치"를 출발지로 쓴다 → 위치 권한이 필요 없다.
 */
export type MapApp = 'naver' | 'google' | 'kakao';
export type TravelMode = 'transit' | 'walk' | 'car';

export interface Destination {
  name: string;
  address?: string | undefined;
  coords?: { lat: number; lng: number } | undefined;
  googlePlaceId?: string | undefined;
}

export interface MapLink {
  /** 앱 전용 주소 (nmap://, kakaomap://). Google은 웹 주소가 앱도 연다 */
  app?: string;
  /** 앱이 없거나 PC일 때 여는 웹 주소 */
  web: string;
}

const enc = encodeURIComponent;

/** 검색어: 주소가 있으면 "이름 주소"가 가장 정확하다 (Google) */
function queryOf(dest: Destination): string {
  return dest.address ? `${dest.name} ${dest.address}` : dest.name;
}

/**
 * 주소에서 지역 이름만 (시·군·구·읍·면·동, 최대 2개): "제주 서귀포시 표선면 민속해안로 73" → "서귀포시 표선면".
 * 도로명·번지가 나오면 멈춘다. 특별시·광역시·도 같은 큰 단위는 뺀다
 */
export function regionOf(address: string | undefined): string {
  const out: string[] = [];
  for (const w of (address ?? '').split(/[\s,]+/)) {
    if (/\d/.test(w)) break;
    if (/(특별시|광역시|특별자치시|도)$/.test(w)) continue;
    if (/^[가-힣]+(시|군|구|읍|면|동)$/.test(w)) out.push(w);
    if (out.length === 2) break;
  }
  return out.join(' ');
}

/**
 * 국내 지도(네이버·카카오) 검색어: 가게 이름 + 지역 이름 (2026-12-17 사용자 제보 — 긴 주소를 붙이면 네이버가 못 찾음).
 * 이름이 중심이고 지역은 같은 이름의 다른 가게를 거르는 보조. 이름이 없으면 주소
 */
function localQueryOf(dest: Destination): string {
  const name = dest.name.trim();
  if (!name) return dest.address ?? '';
  const region = regionOf(dest.address);
  return region ? `${name} ${region}` : name;
}

const GOOGLE_MODE: Record<TravelMode, string> = {
  transit: 'transit',
  walk: 'walking',
  car: 'driving',
};
const NAVER_MODE: Record<TravelMode, string> = { transit: 'public', walk: 'walk', car: 'car' };
const KAKAO_MODE: Record<TravelMode, string> = {
  transit: 'PUBLICTRANSIT',
  walk: 'FOOT',
  car: 'CAR',
};

/**
 * 현재 위치 → 목적지 길찾기.
 * 좌표가 없으면 네이버·카카오는 길찾기 대신 장소 검색으로 연다 (앱에서 '길찾기'를 한 번 더 누름).
 */
export function directionsLink(
  app: MapApp,
  mode: TravelMode,
  dest: Destination,
  appName: string,
): MapLink {
  const c = dest.coords;
  switch (app) {
    case 'google': {
      // Google 장소 id가 있으면 이름으로(id가 정확한 장소를 고정), 없으면 길 정확도를 위해 좌표
      const target = dest.googlePlaceId || !c ? queryOf(dest) : `${c.lat},${c.lng}`;
      const placeId = dest.googlePlaceId ? `&destination_place_id=${enc(dest.googlePlaceId)}` : '';
      return {
        web: `https://www.google.com/maps/dir/?api=1&destination=${enc(target)}${placeId}&travelmode=${GOOGLE_MODE[mode]}`,
      };
    }
    case 'naver':
      return c
        ? {
            app: `nmap://route/${NAVER_MODE[mode]}?dlat=${c.lat}&dlng=${c.lng}&dname=${enc(dest.name)}&appname=${enc(appName)}`,
            web: `https://map.naver.com/p/search/${enc(localQueryOf(dest))}`,
          }
        : {
            app: `nmap://search?query=${enc(localQueryOf(dest))}&appname=${enc(appName)}`,
            web: `https://map.naver.com/p/search/${enc(localQueryOf(dest))}`,
          };
    case 'kakao':
      return c
        ? {
            app: `kakaomap://route?ep=${c.lat},${c.lng}&by=${KAKAO_MODE[mode]}`,
            web: `https://map.kakao.com/link/to/${enc(dest.name)},${c.lat},${c.lng}`,
          }
        : {
            app: `kakaomap://search?q=${enc(localQueryOf(dest))}`,
            web: `https://map.kakao.com/link/search/${enc(localQueryOf(dest))}`,
          };
  }
}

/** 여러 곳 길찾기 지점 */
export interface Stop {
  name: string;
  lat: number;
  lng: number;
}

/** 앱 주소가 받는 최대 지점 수 (출발·도착 포함): 네이버 경유 5곳, 카카오 경유 2곳(vp·vp2) */
export const ROUTE_MAX: Record<Exclude<MapApp, 'google'>, number> = { naver: 7, kakao: 4 };

const KAKAO_WEB_MODE: Record<TravelMode, string> = { transit: 'traffic', walk: 'walk', car: 'car' };

/**
 * 국내 하루 동선 (2026-12-15 사용자 요청, 국내는 Google 지도가 잘 안 됨): 첫 곳 → 경유 → 마지막 곳을
 * 네이버·카카오 지도 앱으로. 지점이 많으면 앞쪽 + 마지막 곳만 (ROUTE_MAX). 2곳보다 적으면 null.
 * PC(앱 없음): 네이버는 마지막 곳 검색, 카카오는 웹 길찾기
 */
export function routeLink(
  app: Exclude<MapApp, 'google'>,
  mode: TravelMode,
  stops: readonly Stop[],
  appName: string,
): MapLink | null {
  if (stops.length < 2) return null;
  const max = ROUTE_MAX[app];
  const r = stops.length > max ? [...stops.slice(0, max - 1), stops[stops.length - 1]!] : stops;
  const first = r[0]!;
  const last = r[r.length - 1]!;
  const way = r.slice(1, -1);
  if (app === 'naver') {
    const q = new URLSearchParams({
      slat: String(first.lat),
      slng: String(first.lng),
      sname: first.name,
      dlat: String(last.lat),
      dlng: String(last.lng),
      dname: last.name,
    });
    way.forEach((s, i) => {
      q.set(`v${i + 1}lat`, String(s.lat));
      q.set(`v${i + 1}lng`, String(s.lng));
      q.set(`v${i + 1}name`, s.name);
    });
    q.set('appname', appName);
    return {
      app: `nmap://route/${NAVER_MODE[mode]}?${q.toString()}`,
      web: `https://map.naver.com/p/search/${enc(last.name)}`,
    };
  }
  const q = new URLSearchParams({ sp: `${first.lat},${first.lng}`, ep: `${last.lat},${last.lng}` });
  way.forEach((s, i) => q.set(i === 0 ? 'vp' : `vp${i + 1}`, `${s.lat},${s.lng}`));
  q.set('by', KAKAO_MODE[mode]);
  const webPts = r.map((s) => `${enc(s.name.replaceAll(',', ' ') || '-')},${s.lat},${s.lng}`);
  return {
    app: `kakaomap://route?${q.toString()}`,
    web: `https://map.kakao.com/link/by/${KAKAO_WEB_MODE[mode]}/${webPts.join('/')}`,
  };
}

/** 지도에서 장소 보기 (길찾기 없이) */
export function placeLink(app: MapApp, dest: Destination, appName: string): MapLink {
  const q = queryOf(dest);
  switch (app) {
    case 'google': {
      // 이름(+주소)으로 찾게 해 Google 지도에 좌표 숫자 대신 장소 이름이 보이게 (사용자 요청 2026-10-27).
      // Google 장소 id가 있으면 그 장소로 바로, 이름이 없을 때만 좌표.
      // id 없이 이름·좌표만 있으면 그 좌표 근처에서 이름으로 찾는다 ("스타벅스"가 다른 지점으로 가지 않게)
      if (dest.name.trim() && dest.coords && !dest.googlePlaceId)
        return {
          web: `https://www.google.com/maps/search/${enc(q)}/@${dest.coords.lat},${dest.coords.lng},17z`,
        };
      const target = dest.name.trim()
        ? q
        : dest.coords
          ? `${dest.coords.lat},${dest.coords.lng}`
          : q;
      const placeId = dest.googlePlaceId ? `&query_place_id=${enc(dest.googlePlaceId)}` : '';
      return { web: `https://www.google.com/maps/search/?api=1&query=${enc(target)}${placeId}` };
    }
    case 'naver':
      return {
        app: `nmap://search?query=${enc(localQueryOf(dest))}&appname=${enc(appName)}`,
        web: `https://map.naver.com/p/search/${enc(localQueryOf(dest))}`,
      };
    case 'kakao':
      return {
        app: `kakaomap://search?q=${enc(localQueryOf(dest))}`,
        web: `https://map.kakao.com/link/search/${enc(localQueryOf(dest))}`,
      };
  }
}

/** 길찾기에 보여 줄 앱: 국내는 네이버·카카오, 해외는 구글만 (사용자 요청 2026-10-26) */
export function directionApps(isDomestic: boolean): MapApp[] {
  return isDomestic ? ['naver', 'kakao'] : ['google'];
}

/**
 * 링크 열기: 휴대폰이면 앱을 먼저 시도하고, 1.5초 안에 화면이 바뀌지 않으면(앱 없음) 웹으로.
 * PC·앱 주소가 없으면 바로 웹을 새 탭으로.
 */
export function openMapLink(link: MapLink): void {
  countUse(`map.open.${link.app ? 'app' : 'web'}`);
  const isTouch = window.matchMedia('(pointer: coarse)').matches;
  if (!link.app || !isTouch) {
    window.open(link.web, '_blank', 'noopener');
    return;
  }
  const fallback = window.setTimeout(() => {
    if (document.visibilityState === 'visible') window.location.href = link.web;
  }, 1500);
  const cancel = () => {
    if (document.visibilityState === 'hidden') window.clearTimeout(fallback);
  };
  document.addEventListener('visibilitychange', cancel, { once: true });
  window.location.href = link.app;
}
