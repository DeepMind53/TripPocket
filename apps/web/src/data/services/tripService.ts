import { addDays } from '@trippocket/shared';
import { db } from '../db';
import { itemRepo } from '../repositories/itemRepo';
import { loadSchemas } from '../repositories/schemas';
import { tripRepo, type TripPatch } from '../repositories/tripRepo';
import type { DateMove } from '../../domain/schedule';

/**
 * 여행 정보 수정 + 기간 변경에 따른 일정 이동을 한 번에 (전부 저장되거나 전부 취소).
 * 이동 계획은 domain/schedule.planReflow로 미리 계산해 사용자에게 보여준 것을 그대로 쓴다.
 */
export async function updateTripWithReflow(
  tripId: string,
  patch: TripPatch,
  moves: readonly DateMove[],
  /** 1일차를 1일차로 두고 옮긴 날수 — 대안 플랜(Plan B)의 날짜도 함께 옮긴다 (2026-12-28) */
  shiftDays = 0,
) {
  // 트랜잭션 안에서 처음 불러오면 트랜잭션이 끝나므로 미리 (repositories/schemas.ts)
  await loadSchemas();
  return db.transaction('rw', db.trips, db.items, async () => {
    await itemRepo.setDates(tripId, moves, { keepPlan: true });
    const plans = shiftDays ? (await tripRepo.get(tripId))?.dayPlans : undefined;
    return tripRepo.update(tripId, {
      ...patch,
      ...(plans
        ? { dayPlans: plans.map((p) => ({ ...p, date: addDays(p.date, shiftDays) })) }
        : {}),
    });
  });
}
