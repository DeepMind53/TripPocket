/**
 * 그림(SVG)으로 저장하는 카드의 글자 맞추기 (docs/35 A12, 2026-12-04): 긴 여행 이름·도시가 그림 밖으로 넘치지 않게.
 * 브라우저 없이 폭을 어림한다 — 한글·한자·가나는 글자 크기만큼, 나머지는 약 0.6배
 */
const WIDE = /[\u1100-\u11ff\u3000-\u30ff\u3130-\u318f\u3400-\u9fff\uac00-\ud7af\uff00-\uffef]/;

export function textWidth(s: string, fontSize: number): number {
  let w = 0;
  for (const ch of s) w += WIDE.test(ch) ? fontSize : fontSize * 0.6;
  return w;
}

/**
 * 폭 안에 들어가게: 먼저 글자를 minSize까지 줄이고, 그래도 넘치면 끝을 "…"로 자른다
 */
export function fitText(
  s: string,
  maxWidth: number,
  fontSize: number,
  minSize = fontSize,
): { text: string; size: number } {
  let size = fontSize;
  while (size > minSize && textWidth(s, size) > maxWidth) size = Math.max(minSize, size - 1);
  if (textWidth(s, size) <= maxWidth) return { text: s, size };
  const chars = [...s];
  while (chars.length > 1 && textWidth(`${chars.join('')}…`, size) > maxWidth) chars.pop();
  return { text: `${chars.join('').trimEnd()}…`, size };
}
