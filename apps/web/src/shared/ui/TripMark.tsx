import { lazy, Suspense } from 'react';
import { parseTripMark } from '../lib/tripMark';

const TripMarkIcon = lazy(() => import('./TripMarkIcon'));
const TripArtImage = lazy(() => import('./TripArtImage'));

/**
 * 여행 표시 (실험실 tripMark, 2026-12-03): 선 아이콘·글자 도장을 골랐으면 그것, 아니면 이모지.
 * 크기는 둘레 글자 크기(em)를 따른다. tile = 네모 칸 안(목록·홈), inline = 글 줄 안(달력·시트)
 */
export function TripMark({
  cover,
  variant = 'tile',
  fallback = '🧳',
}: {
  cover: { emoji?: string | undefined; mark?: string | undefined; color?: string | undefined };
  variant?: 'tile' | 'inline';
  fallback?: string;
}) {
  const emoji = cover.emoji ?? fallback;
  const mark = parseTripMark(cover.mark);
  if (!mark) return <>{emoji}</>;
  if (mark.kind === 'art') {
    return (
      <Suspense fallback={emoji}>
        <TripArtImage id={mark.id} fallback={emoji} />
      </Suspense>
    );
  }
  if (mark.kind === 'icon') {
    return (
      <Suspense fallback={emoji}>
        <span className="inline-flex leading-none">
          <TripMarkIcon name={mark.name} />
        </span>
      </Suspense>
    );
  }
  if (variant === 'inline') {
    return <span className="font-semibold">{mark.text}</span>;
  }
  // 글자 도장: 둥근 테두리 안 굵은 글자 (색은 둘레 글자색) — 글자는 0.5em(칸 22px 이상이면 11px 이상)
  return (
    <span className="inline-grid h-[1.3em] min-w-[1.3em] place-items-center rounded-[0.35em] border-[0.07em] border-current px-[0.12em] leading-none">
      <span className="text-[0.5em] font-semibold tracking-tight whitespace-nowrap">
        {mark.text}
      </span>
    </span>
  );
}
