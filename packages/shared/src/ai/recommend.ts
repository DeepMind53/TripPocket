import { choosePeriod, withinMonths, type PeriodMonths } from './periods';

/**
 * AI 추천 ② 점수·정리 (docs/14 §5~6) — AI가 뽑은 장소를 근거 글과 묶어 점수를 매긴다. 순수 함수
 */
/** custom = 사용자가 입력한 키워드 (예: 라멘, 야경) */
export type AiCategory = 'food' | 'cafe' | 'play' | 'custom';
export const AI_CATEGORIES: readonly AiCategory[] = ['food', 'cafe', 'play', 'custom'];

/** 가까운 곳부터: 5km 안에 충분하면 5km, 아니면 10km. 10km 밖은 보여 주지 않는다 (사용자 요청 2026-10-24, 2026-10-27 최대 10km) */
export const RADIUS_TIERS_KM = [5, 10] as const;

/**
 * 거리 단계 고르기: 가장 작은 반경에 min곳 이상이면 그 반경, 아니면 다음 반경. 마지막 반경 밖은 버린다.
 * km = 기준점까지 거리 (모르면 null). keepUnknown = 위치를 모르는 곳을 맨 뒤에 붙일지
 * (기준점 위치를 알면 false — 10km 안인지 확인할 수 없는 곳은 보여 주지 않는다, 2026-10-27)
 */
export function pickRadius<T>(
  list: readonly T[],
  km: (item: T) => number | null,
  min = 3,
  tiers: readonly number[] = RADIUS_TIERS_KM,
  keepUnknown = true,
): { radiusKm: number; items: T[] } {
  const known = list.filter((x) => km(x) !== null);
  const unknown = keepUnknown ? list.filter((x) => km(x) === null) : [];
  const last = tiers[tiers.length - 1]!;
  for (const r of tiers) {
    const inside = known.filter((x) => km(x)! <= r);
    if (inside.length >= min || r === last) {
      // 가까운 단계에 모자라면 위치 모르는 곳으로 채운다 (순서는 원래 점수순 유지)
      return { radiusKm: r, items: [...inside, ...unknown] };
    }
  }
  return { radiusKm: last, items: [...unknown] };
}

export interface SourcePost {
  id: string;
  title: string;
  link: string;
  postdate: string;
  /** 글쓴이 (블로그 아이디) — 있으면 같은 사람의 글은 한 번만 센다 (정확도 높이기, 2026-12-17) */
  blogger?: string | undefined;
  /** 협찬·체험단 글 — 점수를 낮춘다 */
  sponsored?: boolean | undefined;
  /** 내돈내산·영수증 인증 글 — 점수를 조금 올린다 (2026-12-17) */
  selfPaid?: boolean | undefined;
}

/** 다른 출처에서도 확인됨: 네이버 카페 글, 한국관광공사 소개, Wikivoyage(여행 백과) */
export type AlsoSource = 'cafe' | 'tour' | 'wikivoyage';
/** 협찬 글의 점수 비율 (docs/14 §6) */
export const SPONSORED_WEIGHT = 0.3;
/** 내돈내산·영수증 글의 점수 비율 */
export const SELF_PAID_WEIGHT = 1.2;
/** 협찬 글이 이 비율 이상인 블로거(글 3개 이상)는 다른 글도 협찬처럼 센다 (블로거 신뢰도) */
export const LOW_TRUST_RATIO = 0.5;
/** 몰아쓰기: 글 4개 이상이 7일 안에 80% 넘게 몰리면 홍보로 보고 점수 × 0.5 */
export const BURST_MIN = 4;
export const BURST_DAYS = 7;
export const BURST_SHARE = 0.8;
export const BURST_WEIGHT = 0.5;
/** 요즘 뜨는 곳: 최근 1개월 블로거 3명 이상이고, 그 전 3개월의 한 달 평균보다 2배 이상 */
export const RISING_MIN = 3;

/** AI 출력 (검증 전) */
export interface ExtractedPlace {
  name: string;
  category: AiCategory;
  sourceIds: string[];
  adSuspect: boolean;
  summary: string;
  /** 현지어·영어 이름 (AI가 알 때만) — 지도 검색 결과와 맞추는 데 쓴다 */
  localName?: string | undefined;
  /** 아쉬운 점 (정확도 높이기에서만 보여 준다) */
  cons?: string | undefined;
}

export interface Recommendation {
  name: string;
  category: AiCategory;
  mentions: number;
  lastMentioned: string;
  score: number;
  adSuspect: boolean;
  summary: string;
  sources: SourcePost[];
  localName?: string | undefined;
  /** 다른 출처에서도 확인된 곳 (정확도 높이기) */
  also?: AlsoSource[] | undefined;
  /** 아쉬운 점 — 있으면 summary를 "좋은 점"으로 보여 준다 */
  cons?: string | undefined;
  /** 요즘 뜨는 곳 (최근 1개월 블로거가 크게 늘어남) */
  rising?: boolean | undefined;
}

export interface CategoryResult {
  months: PeriodMonths;
  /** 12개월까지 넓혀도 부족 → "정보가 적은 지역" 안내 */
  enough: boolean;
  places: Recommendation[];
  /** mentions가 글 수가 아니라 블로거 수 (정확도 높이기) */
  byBlogger?: boolean | undefined;
}

/** 최근 언급에 가중치 (오래된 인기 장소가 최근 핫플을 덮지 않게) */
const weight = (postdate: string, now: Date) =>
  withinMonths(postdate, 1, now)
    ? 1
    : withinMonths(postdate, 3, now)
      ? 0.7
      : withinMonths(postdate, 6, now)
        ? 0.5
        : 0.3;

/**
 * AI가 준 근거 id 중 실제 수집한 글만 남기고(없는 id는 버림), 카테고리별 기간을 고른 뒤 점수순 상위 5곳
 */
export function buildRecommendations(
  extracted: readonly ExtractedPlace[],
  posts: readonly SourcePost[],
  now: Date,
  top = 5,
  /** byBlogger: 같은 블로거의 글은 점수가 가장 높은 한 개만, 협찬 글은 SPONSORED_WEIGHT (2026-12-17 사용자 요청) */
  opts: { byBlogger?: boolean } = {},
): Record<AiCategory, CategoryResult> {
  const byId = new Map(posts.map((p) => [p.id, p]));
  const lowTrust = opts.byBlogger ? lowTrustBloggers(posts) : new Set<string>();
  const value = (s: SourcePost) =>
    weight(s.postdate, now) * (opts.byBlogger ? trust(s, lowTrust) : 1);
  const out = {} as Record<AiCategory, CategoryResult>;
  for (const category of AI_CATEGORIES) {
    // 같은 이름은 합친다
    const merged = new Map<string, ExtractedPlace>();
    for (const e of extracted.filter((x) => x.category === category && x.name.trim())) {
      const key = e.name.replace(/\s+/g, '').toLowerCase();
      const prev = merged.get(key);
      merged.set(
        key,
        prev
          ? {
              ...prev,
              sourceIds: [...new Set([...prev.sourceIds, ...e.sourceIds])],
              adSuspect: prev.adSuspect && e.adSuspect,
            }
          : e,
      );
    }
    const withSources = [...merged.values()]
      .map((e) => ({
        e,
        sources: e.sourceIds.map((id) => byId.get(id)).filter((p): p is SourcePost => !!p),
      }))
      .filter((x) => x.sources.length > 0);
    const mentions = new Map(withSources.map((x) => [x.e.name, x.sources.map((s) => s.postdate)]));
    const { months, enough } = choosePeriod(mentions, now);
    const places = withSources
      .map(({ e, sources }) => {
        const inPeriod = sources.filter((s) => withinMonths(s.postdate, months, now));
        const counted = opts.byBlogger ? onePerBlogger(inPeriod, value) : inPeriod;
        const anySponsored = opts.byBlogger && counted.some((s) => s.sponsored);
        const score =
          counted.reduce((sum, s) => sum + value(s), 0) *
          // 글마다 협찬을 따졌으면 AI의 장소 단위 광고 의심으로 또 깎지 않는다
          (e.adSuspect && !anySponsored ? 0.5 : 1) *
          (opts.byBlogger && isBurst(counted) ? BURST_WEIGHT : 1);
        const rising = opts.byBlogger && isRising(onePerBlogger(sources, value), now);
        const allSponsored =
          opts.byBlogger && counted.length > 0 && counted.every((s) => s.sponsored);
        return {
          name: e.name.trim(),
          category,
          mentions: counted.length,
          lastMentioned: [...sources].sort((a, b) => b.postdate.localeCompare(a.postdate))[0]!
            .postdate,
          score: Math.round(score * 100) / 100,
          adSuspect: e.adSuspect || !!allSponsored,
          summary: e.summary.slice(0, 80),
          sources: inPeriod.sort((a, b) => b.postdate.localeCompare(a.postdate)).slice(0, 5),
          ...(e.localName?.trim() ? { localName: e.localName.trim().slice(0, 60) } : {}),
          ...(opts.byBlogger && e.cons?.trim() ? { cons: e.cons.trim().slice(0, 60) } : {}),
          ...(rising ? { rising: true } : {}),
        };
      })
      .filter((r) => r.mentions > 0)
      .sort((a, b) => b.score - a.score || b.mentions - a.mentions)
      .slice(0, top);
    out[category] = { months, enough, places, ...(opts.byBlogger ? { byBlogger: true } : {}) };
  }
  return out;
}

/** 글 하나의 신뢰 비율: 협찬·신뢰 낮은 블로거 0.3, 내돈내산 1.2, 나머지 1 */
function trust(s: SourcePost, lowTrust: ReadonlySet<string>): number {
  if (s.sponsored || (s.blogger && lowTrust.has(s.blogger))) return SPONSORED_WEIGHT;
  return s.selfPaid ? SELF_PAID_WEIGHT : 1;
}

/** 모은 글 전체에서 협찬 글 비율이 높은 블로거 (글 3개 이상일 때만 판단) */
export function lowTrustBloggers(posts: readonly SourcePost[]): Set<string> {
  const count = new Map<string, { all: number; ad: number }>();
  for (const p of posts) {
    if (!p.blogger) continue;
    const c = count.get(p.blogger) ?? { all: 0, ad: 0 };
    c.all += 1;
    if (p.sponsored) c.ad += 1;
    count.set(p.blogger, c);
  }
  return new Set(
    [...count].filter(([, c]) => c.all >= 3 && c.ad / c.all >= LOW_TRUST_RATIO).map(([b]) => b),
  );
}

/** 글 날짜(YYYYMMDD 또는 YYYY-MM-DD) → 일 수 */
const dayOf = (postdate: string) => {
  const d = postdate.replace(/-/g, '');
  return Date.UTC(+d.slice(0, 4), +d.slice(4, 6) - 1, +d.slice(6, 8)) / 86_400_000;
};

/** 몰아쓰기: 글 BURST_MIN개 이상 중 BURST_SHARE 넘게 BURST_DAYS일 안에 몰림 (체험단·홍보 의심) */
export function isBurst(posts: readonly SourcePost[]): boolean {
  if (posts.length < BURST_MIN) return false;
  const days = posts.map((p) => dayOf(p.postdate)).sort((a, b) => a - b);
  let most = 0;
  for (let i = 0, j = 0; j < days.length; j++) {
    while (days[j]! - days[i]! >= BURST_DAYS) i++;
    most = Math.max(most, j - i + 1);
  }
  return most / days.length > BURST_SHARE;
}

/** 요즘 뜨는 곳: 최근 1개월 블로거 수가 RISING_MIN 이상이고, 그 전 3개월 한 달 평균의 2배 이상 */
export function isRising(posts: readonly SourcePost[], now: Date): boolean {
  const recent = posts.filter((p) => withinMonths(p.postdate, 1, now)).length;
  const before = posts.filter(
    (p) => !withinMonths(p.postdate, 1, now) && withinMonths(p.postdate, 4, now),
  ).length;
  return recent >= RISING_MIN && recent >= (2 * before) / 3;
}

/** 블로거마다 글 하나: 점수가 가장 높은 글 → 최근 글 순으로 고른다 (블로거를 모르면 글마다 따로) */
function onePerBlogger(
  posts: readonly SourcePost[],
  value: (s: SourcePost) => number,
): SourcePost[] {
  const best = new Map<string, SourcePost>();
  for (const s of posts) {
    const key = s.blogger ? `b:${s.blogger}` : `p:${s.id}`;
    const prev = best.get(key);
    if (!prev || value(s) > value(prev) || (value(s) === value(prev) && s.postdate > prev.postdate))
      best.set(key, s);
  }
  return [...best.values()];
}
