/**
 * 기온 범위 막대 (실험실 5차 2026-12-24): 그날 최저~최고를 여행 전체 기온 폭에 맞춰 왼쪽·너비(%)로
 */
export function tempRange(
  days: readonly { min: number; max: number }[],
): { lo: number; hi: number } | null {
  if (!days.length) return null;
  return {
    lo: Math.min(...days.map((d) => d.min)),
    hi: Math.max(...days.map((d) => d.max)),
  };
}

export function tempBarSpan(
  day: { min: number; max: number },
  range: { lo: number; hi: number },
): { left: number; width: number } {
  const span = Math.max(1, range.hi - range.lo);
  const left = ((day.min - range.lo) / span) * 100;
  const width = Math.max(4, ((day.max - day.min) / span) * 100);
  const l = Math.min(100 - width, Math.max(0, left));
  return { left: Math.round(l * 10) / 10, width: Math.round(Math.min(100, width) * 10) / 10 };
}
