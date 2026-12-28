/**
 * 숙소 후기 세부 항목 (2026-12-28 사용자 요청): 별점 말고 "있다·없다"로 적는 것. 안 고르면 모름.
 * 순서 = 화면 순서, 글은 i18n review.fact.<id>. 항목을 더해도 옛 후기는 그대로 보인다
 */
export const LODGING_FACT_GROUPS = {
  power: ['usbA', 'usbC', 'bedOutlet', 'krPlug'],
  free: ['toothbrush', 'shampoo', 'water', 'slippers', 'pajamas'],
  room: ['fridge', 'kettle', 'hairDryer', 'bathtub', 'bidet', 'safe'],
  service: ['laundry', 'breakfast', 'luggage', 'elevator', 'parking', 'desk24'],
} as const;

export type LodgingFactGroup = keyof typeof LODGING_FACT_GROUPS;
export type LodgingFact = (typeof LODGING_FACT_GROUPS)[LodgingFactGroup][number];
export const LODGING_FACTS: readonly LodgingFact[] = Object.values(LODGING_FACT_GROUPS).flat();
export const isLodgingFact = (k: string): k is LodgingFact =>
  (LODGING_FACTS as readonly string[]).includes(k);

/** true = 있음, false = 없음 */
export type LodgingFacts = Partial<Record<LodgingFact, boolean>>;

/** 누를 때마다 모름 → 있음 → 없음 → 모름 */
export function cycleFact(facts: LodgingFacts, id: LodgingFact): LodgingFacts {
  const { [id]: cur, ...rest } = facts;
  return cur === undefined ? { ...rest, [id]: true } : cur ? { ...rest, [id]: false } : rest;
}

export interface FactSummary {
  id: LodgingFact;
  yes: number;
  no: number;
  /** 마지막으로 확인된 날 "YYYY-MM-DD" (묵은 날, 없으면 쓴 날) */
  lastOn: string;
}

/** 여러 후기의 세부 항목 모으기 — 많이 답한 것부터, 같으면 화면 순서 */
export function summarizeFacts(
  list: readonly { facts?: LodgingFacts; visitedOn?: string | null; createdAt?: string }[],
): FactSummary[] {
  return LODGING_FACTS.flatMap((id) => {
    const told = list.filter((r) => typeof r.facts?.[id] === 'boolean');
    if (!told.length) return [];
    const yes = told.filter((r) => r.facts![id]).length;
    const lastOn = told
      .map((r) => r.visitedOn ?? r.createdAt?.slice(0, 10) ?? '')
      .reduce((a, b) => (a > b ? a : b));
    return [{ id, yes, no: told.length - yes, lastOn }];
  }).sort((a, b) => b.yes + b.no - (a.yes + a.no));
}
