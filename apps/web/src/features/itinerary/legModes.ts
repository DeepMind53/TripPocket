import { LEG_MODES, type LegMode } from '@trippocket/shared';
import {
  Bike,
  Bus,
  Car,
  CarTaxiFront,
  Ellipsis,
  Footprints,
  Minus,
  Plane,
  TrainFront,
  TrainFrontTunnel,
  type LucideIcon,
} from 'lucide-react';

/** 일정 사이 이동 수단 → 선 아이콘 (사용자 요청 2026-12-06) */
export const LEG_MODE_ICON: Record<LegMode, LucideIcon> = {
  walk: Footprints,
  subway: TrainFrontTunnel,
  train: TrainFront,
  car: Car,
  flight: Plane,
  bus: Bus,
  taxi: CarTaxiFront,
  bike: Bike,
  other: Ellipsis,
  none: Minus,
};

export { LEG_MODES };
