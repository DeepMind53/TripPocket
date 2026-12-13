import { artMarkup } from '../art';

/**
 * 직접 그린 여행 그림 한 장 (실험실 tripArt) — 둘레 글자 크기(em)를 따른다.
 * 그림 글은 앱에 함께 든 고정 SVG(shared/art)만 넣는다 (사용자 입력 아님, art.test.ts가 스크립트·링크 없음을 확인)
 */
export default function TripArtImage({ id, fallback }: { id: string; fallback: string }) {
  const svg = artMarkup(id);
  if (!svg) return <>{fallback}</>;
  return (
    <span
      className="inline-block size-[1.25em] align-middle leading-none [&>svg]:size-full"
      // reason: 앱에 든 고정 SVG 글만 (shared/art)
      dangerouslySetInnerHTML={{ __html: svg }}
    />
  );
}
