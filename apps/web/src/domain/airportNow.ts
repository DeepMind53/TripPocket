import type { DepartureGateQueue } from '@trippocket/shared';

/** 출국장 번호마다 한 칸: 같은 출국장의 여러 줄(동·서, A~D)은 대기 시간은 긴 쪽, 인원은 합 (받은 값만 쓴다) */
export interface GateSummary {
  gate: string;
  waitMin: number;
  waitPeople: number;
}

export function groupGates(gates: readonly DepartureGateQueue[]): GateSummary[] {
  const by = new Map<string, GateSummary>();
  for (const g of gates) {
    const cur = by.get(g.gate);
    if (cur) {
      cur.waitMin = Math.max(cur.waitMin, g.waitMin);
      cur.waitPeople += g.waitPeople;
    } else by.set(g.gate, { gate: g.gate, waitMin: g.waitMin, waitPeople: g.waitPeople });
  }
  return [...by.values()].sort((a, b) => Number(a.gate) - Number(b.gate));
}
