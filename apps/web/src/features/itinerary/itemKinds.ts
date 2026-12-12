import type { ItemKind } from '@trippocket/shared';
import { routeColor } from '../../shared/ui/routeColor';
import {
  BedDouble,
  CarTaxiFront,
  Coffee,
  Landmark,
  ShoppingBag,
  StickyNote,
  Ticket,
  TrainFront,
  Utensils,
  type LucideIcon,
} from 'lucide-react';

/** 일정 종류별 아이콘 (docs/11 §3.4). 라벨은 i18n `kind.*` */
export const KIND_ICON: Record<ItemKind, LucideIcon> = {
  place: Landmark,
  food: Utensils,
  cafe: Coffee,
  shopping: ShoppingBag,
  transport: TrainFront,
  lodging: BedDouble,
  activity: Ticket,
  note: StickyNote,
};

/** 공항 픽업·드랍 예약에서 온 이동 일정 그림 (사용자 요청 2026-12-13) */
export const TRANSFER_ICON: LucideIcon = CarTaxiFront;

/** 일차 색 (8색 순환, docs/11 §3.3) */
export function dayColor(dayIndex: number): string {
  return routeColor(dayIndex).line;
}
