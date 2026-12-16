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
}

/** 다른 출처에서도 확인됨: 네이버 카페 글, 한국관광공사 소개, Wikivoyage(여행 백과) */
export type AlsoSource = 'cafe' | 'tour' | 'wikivoyage';
/** 협찬 글의 점수 비율 (docs/14 §6) */
export const SPONSORED_WEIGHT = 0.3;

/** AI 출력 (검증 전) */
export interface ExtractedPlace {
  name: string;
  category: AiCategory;
  sourceIds: string[];
  adSuspect: boolean;
  summary: string;
  /** 현지어·영어 이름 (AI가 알 때만) — 지도 검색 결과와 맞추는 데 쓴다 */
  localName?: string | undefined;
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
        const counted = opts.byBlogger ? onePerBlogger(inPeriod, now) : inPeriod;
        const anySponsored = opts.byBlogger && counted.some((s) => s.sponsored);
        const score =
          counted.reduce(
            (sum, s) =>
              sum +
              weight(s.postdate, now) * (opts.byBlogger && s.sponsored ? SPONSORED_WEIGHT : 1),
            0,
          ) *
          // 글마다 협찬을 따졌으면 AI의 장소 단위 광고 의심으로 또 깎지 않는다
          (e.adSuspect && !anySponsored ? 0.5 : 1);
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
        };
      })
      .filter((r) => r.mentions > 0)
      .sort((a, b) => b.score - a.score || b.mentions - a.mentions)
      .slice(0, top);
    out[category] = { months, enough, places, ...(opts.byBlogger ? { byBlogger: true } : {}) };
  }
  return out;
}

/** 블로거마다 글 하나: 협찬이 아닌 글 → 최근 글 순으로 고른다 (블로거를 모르면 글마다 따로) */
function onePerBlogger(posts: readonly SourcePost[], now: Date): SourcePost[] {
  const best = new Map<string, SourcePost>();
  const value = (s: SourcePost) => weight(s.postdate, now) * (s.sponsored ? SPONSORED_WEIGHT : 1);
  for (const s of posts) {
    const key = s.blogger ? `b:${s.blogger}` : `p:${s.id}`;
    const prev = best.get(key);
    if (!prev || value(s) > value(prev) || (value(s) === value(prev) && s.postdate > prev.postdate))
      best.set(key, s);
  }
  return [...best.values()];
}
