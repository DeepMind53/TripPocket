/** 브라우저가 아는 한국어 나라 이름표 — 한 번만 만든다 (undefined = 아직, null = 이 브라우저에 없음) */
let names: Intl.DisplayNames | null | undefined;

/** 나라 코드 → 한국어 이름 (기기 글꼴·데이터 없이 브라우저가 아는 이름). 모르면 코드 그대로 */
export function countryName(code: string): string {
  if (names === undefined) {
    try {
      names = new Intl.DisplayNames(['ko'], { type: 'region' });
    } catch {
      names = null;
    }
  }
  try {
    return names?.of(code) ?? code;
  } catch {
    // 형식이 틀린 코드
    return code;
  }
}
