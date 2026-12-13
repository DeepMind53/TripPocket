import { artSvg, type ArtDef } from './kit';
import { KR_ART } from './kr';

/**
 * 직접 그린 여행 그림 모음 (실험실 tripArt, 2026-12-13 사용자 요청 "견본 그림체대로 이모지 전부 새로").
 * 이 파일은 그림을 쓸 때만 불러온다 (첫 화면 크기에 안 들어감). 저장값은 `cover.mark` = `art:<id>` (id 12자 이내)
 */
export const ART: Record<string, ArtDef> = { ...KR_ART };

/** 도시(data/cities.ts id) → 그 도시 그림 (앞쪽이 대표) */
export const CITY_ART: Record<string, readonly string[]> = {
  seoul: ['k-palace', 'k-ntower', 'k-hanok'],
  busan: ['k-gwangan', 'k-beach'],
  jeju: ['k-hareubang', 'k-tangerine', 'k-hallasan'],
  seogwipo: ['k-waterfall', 'k-tangerine', 'k-hareubang'],
  gangneung: ['k-coffee', 'k-sunrise'],
  sokcho: ['k-mountain', 'k-squid'],
  yangyang: ['k-surf', 'k-sunrise'],
  gyeongju: ['k-cheomseong', 'k-crown', 'k-blossom'],
  jeonju: ['k-bibim', 'k-hanok', 'k-makgeolli'],
  yeosu: ['k-nightsea', 'k-cablecar', 'k-turtleship'],
  tongyeong: ['k-gimbap', 'k-cablecar', 'k-turtleship'],
  geoje: ['k-island', 'k-turtleship'],
  namhae: ['k-terrace', 'k-island'],
  suncheon: ['k-reeds', 'k-tulip'],
  mokpo: ['k-octopus', 'k-cablecar'],
  daegu: ['k-apple'],
  incheon: ['k-jajang', 'k-plane'],
  suwon: ['k-hwaseong', 'k-chicken', 'k-galbi'],
  gapyeong: ['k-tent'],
  chuncheon: ['k-dakgalbi', 'k-railbike'],
  pyeongchang: ['k-ski', 'k-sheep', 'k-potato'],
  jeongseon: ['k-railbike', 'k-potato'],
  donghae: ['k-sunrise', 'k-beach'],
  samcheok: ['k-railbike', 'k-beach'],
  danyang: ['k-paraglide', 'k-garlic'],
  andong: ['k-hahoe', 'k-hanok'],
  pohang: ['k-crab', 'k-sunrise'],
  ulsan: ['k-whale', 'k-sunrise'],
  daejeon: ['k-bread'],
  gongju: ['k-chestnut', 'k-crown'],
  buyeo: ['k-crown', 'k-blossom'],
  boryeong: ['k-mud', 'k-beach'],
  taean: ['k-tulip', 'k-beach'],
  gwangju: ['k-dove', 'k-galbi'],
  damyang: ['k-bamboo'],
  gunsan: ['k-bread', 'k-jajang'],
  hadong: ['k-tea', 'k-blossom'],
  jinju: ['k-lantern'],
  mungyeong: ['k-apple', 'k-tea'],
  ulleung: ['k-squid', 'k-dokdo'],
  paju: ['k-books', 'k-dove'],
  ganghwa: ['k-shrimp', 'k-sunrise'],
  yangpyeong: ['k-tree', 'k-railbike'],
  yongin: ['k-ferris', 'k-panda'],
  pocheon: ['k-makgeolli', 'k-hotspring'],
  hongcheon: ['k-tent'],
  yeongwol: ['k-stars'],
  wando: ['k-abalone', 'k-island'],
  changwon: ['k-blossom'],
  cheonan: ['k-walnut', 'k-indep', 'k-chestnut'],
};

/** 나라(ISO 코드) → 나라 특색 그림 5개 이상 */
export const COUNTRY_ART: Record<string, readonly string[]> = {
  KR: ['k-palace', 'k-hanok', 'k-bibim', 'k-hahoe', 'k-blossom', 'k-makgeolli'],
};

/** 그림 id → 완성된 SVG 글 (없으면 null) */
export const artMarkup = (id: string): string | null => {
  const a = ART[id];
  return a ? artSvg(a) : null;
};

/** 고른 도시·나라의 그림 줄 (겹치면 앞쪽만) */
export function artRows(
  cityIds: readonly string[],
  countryCodes: readonly string[],
): { city: string[]; country: string[] } {
  const city = [...new Set(cityIds.flatMap((id) => CITY_ART[id] ?? []))].filter((id) => ART[id]);
  const seen = new Set(city);
  const country = [...new Set(countryCodes.flatMap((cc) => COUNTRY_ART[cc] ?? []))].filter(
    (id) => ART[id] && !seen.has(id),
  );
  return { city, country };
}
