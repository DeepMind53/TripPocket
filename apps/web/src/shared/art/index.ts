import { artSvg, type ArtDef } from './kit';
import { KR_ART } from './kr';
import { CITY_PICS, COUNTRY_PICS, PICS } from './pics';

/**
 * 직접 그린 여행 그림 모음 (실험실 tripArt, 2026-12-13 사용자 요청 "견본 그림체대로 이모지 전부 새로").
 * 이 파일은 그림을 쓸 때만 불러온다 (첫 화면 크기에 안 들어감). 저장값은 `cover.mark` = `art:<id>` (id 12자 이내)
 */
/** 예전에 직접 그린 SVG 그림: 이미 고른 여행 표시용으로만 남긴다 (고르기 화면에는 사진 그림만) */
export const ART: Record<string, ArtDef> = KR_ART;

/** 그림 id → 완성된 SVG 글 (없으면 null) */
export const artMarkup = (id: string): string | null => {
  const a = ART[id];
  return a ? artSvg(a) : null;
};

/** 사진을 보고 만든 그림 id: `<code>-p`(실물) 또는 `<code>-s`(스케치) — 2026-12-14 사용자 결정 */
const PIC_ID = /^([0-9a-f]{7})-([ps])$/;

/** 그림 id → 파일 주소 (모르는 id면 null). 파일은 고를 때만 받는다 (미리 받기 목록 밖) */
export function picSrc(id: string): string | null {
  const m = PIC_ID.exec(id);
  const p = m ? PICS[m[1]!] : undefined;
  return m && p ? `/art/${m[1]}-${m[2]}.${p[1]}.webp` : null;
}

/** 그림 이름 (소재 이름, 화면 읽기용) */
export const picName = (code: string): string => PICS[code]?.[0] ?? '';

/** 고른 도시·나라의 그림 줄 (code 목록, 겹치면 앞쪽만) */
export function picRows(
  cityIds: readonly string[],
  countryCodes: readonly string[],
): { city: string[]; country: string[] } {
  const city = [...new Set(cityIds.flatMap((id) => CITY_PICS[id] ?? []))];
  const seen = new Set(city);
  const country = [...new Set(countryCodes.flatMap((cc) => COUNTRY_PICS[cc] ?? []))].filter(
    (c) => !seen.has(c),
  );
  return { city, country };
}
