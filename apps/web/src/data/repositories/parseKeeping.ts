/**
 * 이미 있는 행을 고칠 때 쓰는 스키마 검사 (2026-12-22 — 예약 완료 체크가 풀린 일).
 * zod 객체는 모르는 칸을 버린다. 업데이트 안 된 옛 앱이 새 버전에서 추가된 칸(예: 일정 reserved)이 있는 행을 고치면
 * 그 칸이 빠진 채 올라가고, 동기화는 행 전체를 덮어써서 다른 기기에서도 사라졌다.
 * 아는 칸은 검사한 값으로, 모르는 칸은 그대로 두고, undefined(지우기로 한 칸)는 뺀다
 */
export function parseKeeping<T>(
  schema: { parse: (value: unknown) => T },
  source: Record<string, unknown>,
): T {
  const out: Record<string, unknown> = { ...source, ...(schema.parse(source) as object) };
  for (const key of Object.keys(out)) if (out[key] === undefined) delete out[key];
  return out as T;
}
