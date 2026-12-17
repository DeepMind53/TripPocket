/**
 * 아이콘 없는 제목 앞의 작은 원 (2026-12-17 사용자 요청 — 제목임을 알아보게).
 * 아이콘 제목(InlineIcon)과 글자 시작이 맞도록 같은 폭(16px + 4px)을 차지한다
 */
export function HeadingDot() {
  return (
    <span aria-hidden="true" className="mr-1 inline-flex w-4 justify-center align-middle">
      <span className="size-1.5 rounded-full bg-primary" />
    </span>
  );
}
