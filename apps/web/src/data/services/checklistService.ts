import { db } from '../db';
import { checklistRepo, type DraftEntry } from '../repositories/checklistRepo';
import { loadSchemas } from '../repositories/schemas';
import { settingsRepo } from '../repositories/settingsRepo';

/** 여행별 준비물 카테고리 순서 (사용자가 추가·삭제) */
export const categoriesKey = (tripId: string) => `checklistCategories:${tripId}`;

/** 준비 탭 [저장]: 준비물·할 일·카테고리를 한 번에 (전부 저장되거나 전부 취소). 저장된 id를 초안 순서대로 돌려준다 */
export async function saveChecklistDraft(
  tripId: string,
  draft: {
    packing: readonly DraftEntry[];
    todo: readonly DraftEntry[];
    categories: readonly string[];
    /** 편집을 시작할 때 있던 항목 id */
    seen?: ReadonlySet<string> | undefined;
  },
) {
  // 트랜잭션 안에서 처음 불러오면 트랜잭션이 끝나므로 미리 (repositories/schemas.ts)
  await loadSchemas();
  return db.transaction('rw', db.checklistItems, db.settings, async () => {
    const packing = await checklistRepo.applyDraft(tripId, 'packing', draft.packing, draft.seen);
    const todo = await checklistRepo.applyDraft(tripId, 'todo', draft.todo, draft.seen);
    await settingsRepo.set(categoriesKey(tripId), [...draft.categories]);
    return { packing, todo };
  });
}
