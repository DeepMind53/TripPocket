import type { Transaction } from 'dexie';

/**
 * v21 (2026-12-07): 일정 사이 이동 수단을 여러 개로 (items.legModes) — 예전 legMode 하나를 목록으로 옮긴다.
 * legMode는 예전 앱을 위해 legModes[0]으로 그대로 둔다. 기기 안 정리라 "안 올림"으로 표시하지 않는다
 */
export async function upgradeToV21(tx: Transaction): Promise<void> {
  await tx
    .table('items')
    .toCollection()
    .modify((row: Record<string, unknown>) => {
      if (typeof row.legMode === 'string' && row.legModes === undefined)
        row.legModes = [row.legMode];
    });
}
