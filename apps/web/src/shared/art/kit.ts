/** 직접 그린 여행 그림 한 장 (96×96 칸 안쪽 SVG) */
export interface ArtDef {
  /** 화면 읽기·툴팁용 이름 */
  name: string;
  /** 글로 보낼 때·예전 앱에서 대신 보이는 이모지 */
  emoji: string;
  /** <svg> 안쪽 내용 */
  svg: string;
}

/** 애니메이션풍 굵은 테두리 (모든 그림 공통) */
export const L =
  'stroke="#2b2b33" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round"';

/** 그림 한 장 → 완성된 SVG 글 */
export const artSvg = (a: ArtDef) =>
  `<svg viewBox="0 0 96 96" xmlns="http://www.w3.org/2000/svg" fill="none" aria-hidden="true">${a.svg}</svg>`;
