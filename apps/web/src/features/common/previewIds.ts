import { PLAN_FEATURES, type PlanFeature } from '@trippocket/shared';
import { LABS, type LabId } from '../../data/labsStore';

/**
 * [샘플]이 있는 기능 = 설정 "일정" 항목과 실험실 항목 (열 수 있는 곳이 이 둘뿐).
 * 2026-12-16 점검 X1: 정식이 되어 열 곳이 없어진 미리보기 56개를 지우고 목록을 이 둘에서 바로 만든다
 */
export type PreviewId = PlanFeature | LabId;

const IDS: readonly string[] = [...PLAN_FEATURES, ...LABS];

export const hasPreview = (id: string): id is PreviewId => IDS.includes(id);
