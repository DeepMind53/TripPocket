/** 숙소 떠나기 전 확인 (실험실 5차 2026-12-24): 놓고 가기 쉬운 것 — 순서 = 화면 순서, 글은 i18n lab5.checkoutItem.<id> */
export const CHECKOUT_ITEMS = [
  'charger',
  'safe',
  'fridge',
  'bath',
  'closet',
  'passport',
  'key',
] as const;
export type CheckoutItem = (typeof CHECKOUT_ITEMS)[number];
