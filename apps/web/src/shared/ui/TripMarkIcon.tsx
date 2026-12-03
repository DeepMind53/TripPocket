import {
  Camera,
  Car,
  Coffee,
  Heart,
  Landmark,
  Luggage,
  Mountain,
  Plane,
  Ship,
  Snowflake,
  Sun,
  Tent,
  TrainFront,
  TreePalm,
  UtensilsCrossed,
  Waves,
  type LucideIcon,
} from 'lucide-react';
import type { TripIconName } from '../lib/tripMark';

const ICONS: Record<TripIconName, LucideIcon> = {
  plane: Plane,
  luggage: Luggage,
  mountain: Mountain,
  palm: TreePalm,
  waves: Waves,
  tent: Tent,
  camera: Camera,
  ship: Ship,
  train: TrainFront,
  car: Car,
  landmark: Landmark,
  utensils: UtensilsCrossed,
  coffee: Coffee,
  snowflake: Snowflake,
  sun: Sun,
  heart: Heart,
};

/** 여행 표시 선 아이콘 — 고른 여행이 있을 때만 불러오도록 TripMark가 지연 로딩한다 */
export default function TripMarkIcon({ name }: { name: TripIconName }) {
  const Icon = ICONS[name];
  return <Icon aria-hidden="true" strokeWidth={1.75} className="size-[1em]" />;
}
