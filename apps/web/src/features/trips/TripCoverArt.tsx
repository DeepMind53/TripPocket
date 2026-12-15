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
import { conceptColor, type TripConceptId, type TripRing } from '../../domain/tripCover';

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
  /** 진행 고리 (없으면 안 그림) */
  ring?: TripRing | null;
  /** 고리 색 (여행 색) */
  color?: string;
  /** 홈 맨 위 색 카드: 흰 고리 */
  onColor?: boolean;
}

/** 칸 테두리를 따라 위 가운데에서 시작해 시계 방향으로 도는 둥근 네모 (56 칸) */
const RING_PATH =
  'M28 1.5H44.5A10 10 0 0 1 54.5 11.5V44.5A10 10 0 0 1 44.5 54.5H11.5A10 10 0 0 1 1.5 44.5V11.5A10 10 0 0 1 11.5 1.5Z';

/**
 * 여행 카드 표지 (실험실 tripCover, 2026-12-15 바꿈): 가운데 이모지 + 모서리마다 작은 컨셉 배지 (최대 4개)
 * + 테두리 진행 고리 (출발 30일 전부터 차오름 · 여행 중 며칠째 · 지난 여행은 흐리게).
 * 칸을 가득 채운다 — 크기·바탕·글자 크기는 칸이 정한다
 */
export default function TripCoverArt({
  emoji,
  concepts,
  ring,
  color = '#2F6BFF',
  onColor = false,
}: TripCoverArtProps) {
  const ink = onColor ? '#FFFFFF' : color;
  return (
    <span className="relative grid size-full place-items-center">
      {ring && (
        <svg viewBox="0 0 56 56" className="absolute inset-0 size-full" aria-hidden="true">
          <path d={RING_PATH} fill="none" stroke={ink} strokeOpacity={0.18} strokeWidth={2.5} />
          {ring.ratio > 0 && (
            <path
              d={RING_PATH}
              fill="none"
              stroke={ink}
              strokeOpacity={ring.stage === 'past' ? 0.45 : 1}
              strokeWidth={2.5}
              strokeLinecap="round"
              pathLength={100}
              strokeDasharray={`${Math.round(ring.ratio * 100)} 100`}
            />
          )}
        </svg>
      )}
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
