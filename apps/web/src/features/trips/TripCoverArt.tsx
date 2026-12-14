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
import type { RouteShape, StampShape, TripConceptId } from '../../domain/tripCover';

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

export interface TripCoverArtProps {
  color: string;
  route: RouteShape | null;
  concept: TripConceptId | null;
  emoji: string;
  /** 지난 여행 도장 (없으면 노선·컨셉) */
  stamp?: { text: string; date: string; shape: StampShape } | null;
  /** 홈 맨 위 색 카드: 흰 선 */
  onColor?: boolean;
}

const STAMP_PATH: Record<StampShape, string> = {
  circle: 'M28 5a23 23 0 1 1 0 46a23 23 0 1 1 0-46Z',
  octagon: 'M19 5h18l14 14v18L37 51H19L5 37V19Z',
  rounded: 'M14 7h28a8 8 0 0 1 8 8v26a8 8 0 0 1-8 8H14a8 8 0 0 1-8-8V15a8 8 0 0 1 8-8Z',
};

/**
 * 여행 카드 표지 그림 (실험실 tripCover, 2026-12-14). 칸을 가득 채운다 — 크기·바탕은 칸이 정한다.
 * 지난 여행: 흐린 노선 위에 여권 도장 / 노선이 있으면: 노선 선 + 오른쪽 아래 컨셉(없으면 이모지) /
 * 노선이 없으면: 컨셉 아이콘(없으면 이모지) 크게
 */
export default function TripCoverArt({
  color,
  route,
  concept,
  emoji,
  stamp,
  onColor = false,
}: TripCoverArtProps) {
  const ink = onColor ? '#FFFFFF' : color;
  const line = route && (
    <svg viewBox="0 0 56 56" className="absolute inset-0 size-full" aria-hidden="true">
      <path
        d={route.d}
        fill="none"
        stroke={ink}
        strokeWidth={2.25}
        strokeLinecap="round"
        strokeLinejoin="round"
        opacity={stamp ? 0.22 : 1}
      />
      {!stamp && (
        <>
          <circle cx={route.start[0]} cy={route.start[1]} r={2.75} fill={ink} />
          <circle
            cx={route.end[0]}
            cy={route.end[1]}
            r={3}
            fill={onColor ? 'transparent' : '#FFFFFF'}
            stroke={ink}
            strokeWidth={1.75}
          />
        </>
      )}
    </svg>
  );
  if (stamp) {
    return (
      <span className="relative block size-full" style={{ color: ink }}>
        {line}
        <span className="absolute inset-0 -rotate-[10deg]">
          <svg viewBox="0 0 56 56" className="absolute inset-0 size-full" aria-hidden="true">
            <path d={STAMP_PATH[stamp.shape]} fill="none" stroke={ink} strokeWidth={1.75} />
            <path
              d={STAMP_PATH[stamp.shape]}
              fill="none"
              stroke={ink}
              strokeWidth={0.75}
              transform="translate(28 28) scale(0.84) translate(-28 -28)"
            />
          </svg>
          <span className="absolute inset-0 flex flex-col items-center justify-center leading-none">
            <span className="text-[13px] font-semibold tracking-tight">{stamp.text}</span>
            <span className="tabular mt-0.5 text-micro">{stamp.date}</span>
          </span>
        </span>
      </span>
    );
  }
  if (route) {
    return (
      <span className="relative block size-full">
        {line}
        <span
          className="absolute -right-1 -bottom-1 grid size-[22px] place-items-center rounded-full text-[12px] leading-none text-white shadow-card"
          style={{ background: onColor ? 'rgba(255,255,255,0.3)' : color }}
        >
          {concept ? <ConceptIcon id={concept} className="size-3" /> : emoji}
        </span>
      </span>
    );
  }
  return (
    <span className="grid size-full place-items-center" style={{ color: ink }}>
      {concept ? <ConceptIcon id={concept} /> : emoji}
    </span>
  );
}
