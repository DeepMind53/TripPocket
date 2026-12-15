import {
  Bike,
  Briefcase,
  Landmark,
  Mountain,
  ShoppingBag,
  TreePalm,
  Users,
  UtensilsCrossed,
  type LucideIcon,
} from 'lucide-react';
import { conceptColor, type TripConceptId } from '../../domain/tripCover';

const CONCEPT_ICONS: Record<TripConceptId, LucideIcon> = {
  food: UtensilsCrossed,
  rest: TreePalm,
  city: Landmark,
  nature: Mountain,
  shopping: ShoppingBag,
  business: Briefcase,
  family: Users,
  activity: Bike,
};

export function ConceptIcon({ id, className }: { id: TripConceptId; className?: string }) {
  const Icon = CONCEPT_ICONS[id];
  return <Icon aria-hidden="true" strokeWidth={1.75} className={className ?? 'size-[1em]'} />;
}

/** 배지 자리: 왼쪽 위 → 오른쪽 위 → 왼쪽 아래 → 오른쪽 아래 */
const CORNERS = ['-top-1 -left-1', '-top-1 -right-1', '-bottom-1 -left-1', '-bottom-1 -right-1'];

export interface TripCoverArtProps {
  emoji: string;
  concepts: readonly TripConceptId[];
}

/**
 * 여행 카드 표지 (실험실 tripCover, 2026-12-15 바꿈): 가운데 이모지 + 모서리마다 작은 컨셉 배지 (최대 4개).
 * 칸을 가득 채운다 — 크기·바탕·글자 크기는 칸이 정한다
 */
export default function TripCoverArt({ emoji, concepts }: TripCoverArtProps) {
  return (
    <span className="relative grid size-full place-items-center">
      {emoji}
      {concepts.slice(0, CORNERS.length).map((id, i) => (
        <span
          key={id}
          className={`absolute ${CORNERS[i]} grid size-[18px] place-items-center rounded-full text-white ring-2 ring-surface`}
          style={{ background: conceptColor(id) }}
        >
          <ConceptIcon id={id} className="size-[11px]" />
        </span>
      ))}
    </span>
  );
}
