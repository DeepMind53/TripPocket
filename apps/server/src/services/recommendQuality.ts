import type { ExtractedPlace, SourcePost } from '@trippocket/shared';
import { namesOf, norm } from './basicRecommend';

/**
 * AI 추천 "정확도 높이기" (실험실 aiQuality, 2026-12-17 사용자 요청, docs/14 §6.1).
 * 블로그 글마다 글쓴이·협찬·AI 작성 여부를 붙이고, AI가 고른 근거가 정말 그 가게를 말하는지 확인한다. 순수 함수
 */

/** 글 주소에서 블로그 아이디: blog.naver.com/{id}/…, m.blog.naver.com/{id}/…, {id}.tistory.com. 모르면 주소의 호스트 */
export function bloggerOf(link: string): string | undefined {
  try {
    const u = new URL(link);
    const host = u.hostname.toLowerCase();
    if (host === 'blog.naver.com' || host === 'm.blog.naver.com') {
      const id = u.pathname.split('/').filter(Boolean)[0] ?? u.searchParams.get('blogId');
      return id ? `naver:${id.toLowerCase()}` : undefined;
    }
    return host;
  } catch {
    return undefined;
  }
}

/** 협찬·체험단 표시 (공정위 지침상 글 앞쪽에 적는 말). "내돈내산"이면 협찬이 아니다 */
const SPONSORED =
  /원고료|협찬|체험단|제공\s?받|지원\s?받|업체로부터|소정의|광고\s?포함|유료\s?광고|#\s?광고|\[광고\]|파트너스\s?활동|수수료를\s?제공/;
const SELF_PAID = /내돈내산|내\s?돈으로|직접\s?결제/;

/** 내돈내산·영수증 인증 글 — 협찬이 아니고 직접 냈다고 밝힌 글 (점수 1.2) */
export function isSelfPaid(text: string): boolean {
  return SELF_PAID.test(text) || (/영수증\s?(인증|리뷰)/.test(text) && !SPONSORED.test(text));
}

export function isSponsored(text: string): boolean {
  return SPONSORED.test(text) && !SELF_PAID.test(text);
}

/**
 * AI가 쓴 것 같은 글: 직접 다녀온 후기가 아니라 정보를 짜깁기한 글에 흔한 말투.
 * 사람 글도 걸릴 수 있어 두 가지 이상 맞을 때만 (오탐을 줄인다)
 */
const AI_HINTS = [
  /알아보겠습니다|알아볼까요|알아보도록\s?하겠습니다/,
  /살펴보겠습니다|살펴볼까요/,
  /소개해\s?드리겠습니다|정리해\s?드리겠습니다|정리해\s?보았습니다|정리했습니다/,
  /도움이\s?되(셨|었)기를|도움이\s?되길\s?바랍니다/,
  /결론적으로|요약하자면|마무리하며/,
  /총정리|완벽\s?가이드|모든\s?것|꿀팁\s?\d+가지|\d+곳\s?추천|TOP\s?\d+|BEST\s?\d+/i,
  /에\s?대해\s?(알아|소개|정리)/,
];

export function isAiWritten(text: string): boolean {
  return AI_HINTS.filter((r) => r.test(text)).length >= 2;
}

export interface TaggedPost extends SourcePost {
  description?: string;
}

/** 글마다 글쓴이·협찬 표시를 붙이고, AI가 쓴 것 같은 글은 뺀다 */
export function tagPosts<T extends TaggedPost>(posts: readonly T[]): T[] {
  return posts
    .filter((p) => !isAiWritten(`${p.title} ${p.description ?? ''}`))
    .map((p) => {
      const blogger = bloggerOf(p.link);
      return {
        ...p,
        ...(blogger ? { blogger } : {}),
        ...(isSponsored(`${p.title} ${p.description ?? ''}`) ? { sponsored: true } : {}),
        ...(isSelfPaid(`${p.title} ${p.description ?? ''}`) ? { selfPaid: true } : {}),
      };
    });
}

/**
 * 원문 확인: AI가 이은 근거 글 중 가게 이름(또는 현지어 이름)이 제목·요약에 실제로 있는 글만 남긴다.
 * AI가 쓴 글로 본 id(aiLike)도 뺀다. 근거가 하나도 안 남은 장소는 버린다
 */
export function keepNamed(
  places: readonly ExtractedPlace[],
  posts: readonly TaggedPost[],
  aiLike: ReadonlySet<string> = new Set(),
): ExtractedPlace[] {
  const texts = new Map(posts.map((p) => [p.id, norm(`${p.title} ${p.description ?? ''}`)]));
  return places.flatMap((x) => {
    const names = [...namesOf(x.name), ...(x.localName ? namesOf(x.localName) : [])];
    if (names.length === 0) return [];
    const sourceIds = x.sourceIds.filter((id) => {
      const text = texts.get(id);
      return !aiLike.has(id) && !!text && names.some((n) => text.includes(n));
    });
    return sourceIds.length ? [{ ...x, sourceIds }] : [];
  });
}

/** 다른 출처에서도 확인되면 점수에 더한다 (출처마다 30%) */
export const ALSO_BONUS = 0.3;

/**
 * 이름이 들어 있는 글이 있나 (카페 글 맞추기, texts는 norm한 글). 전체 이름으로만 —
 * 첫 단어("규카츠 모토무라"의 "규카츠")로 맞추면 다른 가게 글에도 걸린다 (widenSources와 같은 규칙)
 */
export function mentionedIn(
  name: string,
  localName: string | undefined,
  texts: readonly string[],
): boolean {
  const names = [name, localName ?? ''].map(norm).filter((n) => n.length >= 3);
  return names.length > 0 && texts.some((t) => names.some((n) => t.includes(n)));
}
