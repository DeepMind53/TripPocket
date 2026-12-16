/**
 * 장소 검색 결과 공통 형식 (docs/10 §3.1) — 카카오·네이버·Google 응답을 서버에서 이 모양으로 바꾼다.
 * 평점·리뷰·영업시간은 여기 넣지 않는다 (저장 금지, 상세를 볼 때만 따로 받음 — docs/10 §2.1)
 */
/** osm = Geoapify(OpenStreetMap 데이터) — Google 무료량이 끝났을 때 백업 (docs/23) */
export type PlaceSource = 'kakao' | 'naver' | 'google' | 'osm';

export interface PlaceSummary {
  source: PlaceSource;
  /** 제공자 장소 id (google = place id, 영구 저장 허용) */
  id: string;
  name: string;
  address: string;
  coords: { lat: number; lng: number } | null;
  category?: string | undefined;
  /** 제공자 지도에서 보기 */
  url?: string | undefined;
  /** 폐업 (Google businessStatus CLOSED_PERMANENTLY) */
  closed?: boolean | undefined;
  /** 전화 (카카오·네이버 검색 결과에 있을 때만 — Google은 상세 요금 등급이 올라가 받지 않음) */
  phone?: string | undefined;
  /**
   * Google 자동완성 백업 결과: 좌표·주소가 아직 없음 → 고를 때 이 세션으로 상세(Essentials)를 받는다.
   * 같은 세션이면 자동완성 요청은 무료 처리 (Google 세션 요금 규칙, docs/23 §1)
   */
  session?: string | undefined;
}

export interface PlaceDetails {
  rating?: number | undefined;
  userRatingCount?: number | undefined;
  /** 요일별 영업시간 문장 (월요일부터) */
  weekdayText?: string[] | undefined;
  openNow?: boolean | undefined;
  /** 요일(0=일)별 열고 닫는 시각 "HH:mm" — 입력한 시간이 영업시간 밖인지 경고용 */
  periods?: { day: number; open: string; close: string }[] | undefined;
  phone?: string | undefined;
  website?: string | undefined;
  googleMapsUrl?: string | undefined;
  /** trippocket = Google 무료량이 끝나 트립포켓 후기 별점으로 대신 보여 줌 (docs/23 §2) */
  source?: 'google' | 'trippocket' | undefined;
}

const norm = (s: string) => s.toLowerCase().replace(/[\s()·\-_,.]/g, '');

/** 검색어와 얼마나 비슷한가 (같음 > 앞부분 > 포함 > 나머지) */
export function similarity(query: string, name: string): number {
  const q = norm(query);
  const n = norm(name);
  if (!q) return 0;
  if (n === q) return 100;
  if (n.startsWith(q)) return 80;
  if (n.includes(q)) return 60;
  // 글자가 많이 겹치면 조금
  const common = [...new Set(q)].filter((c) => n.includes(c)).length;
  return Math.round((common / new Set(q).size) * 40);
}

/** 비슷한 순으로, 같은 곳(이름이 같고 200m 안)은 하나로 — 먼저 온 출처 우선 */
export function rankPlaces(
  query: string,
  list: readonly PlaceSummary[],
  limit = 8,
): PlaceSummary[] {
  const near = (a: PlaceSummary, b: PlaceSummary) =>
    !!a.coords &&
    !!b.coords &&
    Math.abs(a.coords.lat - b.coords.lat) < 0.002 &&
    Math.abs(a.coords.lng - b.coords.lng) < 0.0025;
  const out: PlaceSummary[] = [];
  for (const p of list)
    if (!out.some((o) => norm(o.name) === norm(p.name) && (near(o, p) || !o.coords || !p.coords)))
      out.push(p);
  return out
    .map((p, i) => ({ p, i, s: similarity(query, p.name) }))
    .sort((a, b) => b.s - a.s || a.i - b.i)
    .slice(0, limit)
    .map((x) => x.p);
}

/**
 * 입력한 시간이 영업시간 밖인가 (요일 0=일). periods가 없으면 모름(null).
 * 밤을 넘기는 영업(닫는 시각 <= 여는 시각)은 여는 날 밤과 다음 날 새벽에 걸친다.
 * 24시간 영업은 Google이 일요일 00:00 하나만 주고(닫는 시각 없음 → 서버가 '24:00') 다른 요일은 비어 있다
 */
export function isOutsideHours(
  periods: PlaceDetails['periods'],
  weekday: number,
  time: string,
): boolean | null {
  if (!periods || periods.length === 0) return null;
  const only = periods.length === 1 ? periods[0] : undefined;
  if (only && only.open === '00:00' && only.close === '24:00') return false;
  const prevDay = (weekday + 6) % 7;
  return !periods.some((p) => {
    const overnight = p.close <= p.open;
    if (p.day === weekday) return overnight ? time >= p.open : time >= p.open && time < p.close;
    // 전날 밤에 열어 오늘 새벽에 닫는 영업
    return overnight && p.day === prevDay && time < p.close;
  });
}
