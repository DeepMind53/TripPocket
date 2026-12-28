/** "2026.10.24" */
export const reviewDate = (iso: string) => iso.slice(0, 10).replaceAll('-', '.');

/** 숙소 후기 날짜 (2026-12-28): 묵은 달 "2026.12"과 쓴 날 — 같은 해면 "12.28", 다르면 "2027.01.03" */
export function stayDates(visitedOn: string, createdAt: string): { stay: string; wrote: string } {
  const wrote = reviewDate(createdAt);
  return {
    stay: reviewDate(visitedOn).slice(0, 7),
    wrote: visitedOn.slice(0, 4) === createdAt.slice(0, 4) ? wrote.slice(5) : wrote,
  };
}
