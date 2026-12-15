/**
 * 실험실 계산 (2026-12-14) — 공항 코드·환율 목표. React 없이 순수 함수
 */

/** 예약 공항 코드(앞 3글자) — "SFO 샌프란시스코" → SFO */
export const airportCode = (place?: string): string | undefined => {
  const c = place?.trim().toUpperCase().slice(0, 3);
  return c && /^[A-Z]{3}$/.test(c) ? c : undefined;
};

/**
 * 환율 목표 (실험실 "fxTarget"): 원화 기준 표시 단위(엔화 100엔 등)당 목표 환율.
 * below = 이 값 이하가 되면(외화가 싸지면), 아니면 이상이 되면
 */
export interface FxTarget {
  currency: string;
  rate: number;
  below: boolean;
}
export const fxTargetHit = (t: FxTarget, rate: number): boolean =>
  t.below ? rate <= t.rate : rate >= t.rate;
