import { toast } from '../ui/toastStore';

/**
 * 누른 동작이 실패하면 짧은 안내 (docs/35 A5, 2026-12-04) — "눌렀는데 아무 일도 없음"을 없앤다.
 * work가 예외를 던지거나 서버 결과가 `{ ok: false }`이면 fail 문구를 띄운다. 결과는 그대로 돌려준다(실패면 undefined)
 */
export async function runWithToast<T>(
  work: () => Promise<T>,
  fail: string,
): Promise<T | undefined> {
  try {
    const result = await work();
    if (isFailed(result)) toast(fail);
    return result;
  } catch {
    toast(fail);
    return undefined;
  }
}

function isFailed(result: unknown): boolean {
  return (
    typeof result === 'object' &&
    result !== null &&
    'ok' in result &&
    (result as { ok: unknown }).ok === false
  );
}
