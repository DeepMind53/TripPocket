import { flagEmoji } from '@trippocket/shared';
import { COUNTRY_EMOJIS, DEFAULT_EMOJIS } from './coverColors';

/**
 * 여행 이모지 고르기 줄 (사용자 요청 2026-10-27): 첫 줄 = 여행 나라 국기 + 그 나라 이모지 10종(첫 나라 기준),
 * 다음 줄 = 공통 10종. 순서는 고정 — 고른 이모지가 맨 앞으로 옮겨 가지 않는다.
 * 지금 이모지가 어느 줄에도 없으면(예전에 고른 것) 공통 줄 맨 끝에 붙인다.
 * 맨 위 도시 줄 (2026-12-13 사용자 요청 "나가사키는 짬뽕, 천안은 호두과자"): 여행 도시의 특색 이모지 — 아래 줄에서 겹치는 것은 뺀다
 */
export function emojiRows(
  countryCodes: readonly string[],
  current?: string,
  cityEmojis: readonly string[] = [],
): { city: string[]; country: string[]; common: string[] } {
  const codes = [...new Set(countryCodes)];
  const city = [...new Set(cityEmojis)];
  const country = [
    ...new Set([...codes.map(flagEmoji), ...(codes[0] ? (COUNTRY_EMOJIS[codes[0]] ?? []) : [])]),
  ].filter((e) => !city.includes(e));
  const common = (DEFAULT_EMOJIS as readonly string[]).filter(
    (e) => !country.includes(e) && !city.includes(e),
  );
  if (current && ![...city, ...country, ...common].includes(current)) common.push(current);
  return { city, country, common };
}
