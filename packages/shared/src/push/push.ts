/** 알림 종류 — 기기마다 켜고 끈다 (docs/20 G1, 웹·서버 공용). 새 종류는 여기만 고친다 */
export const PUSH_KINDS = [
  'departure',
  'entry',
  'itemSoon',
  'sharing',
  'alert',
  // docs/35 B9·B10 (2026-12-05): 항공편 변경 · 서버 문서 정리 전날
  'flight',
  'docs',
] as const;
export type PushKind = (typeof PUSH_KINDS)[number];
export type PushPrefs = Record<PushKind, boolean>;
export const DEFAULT_PUSH_PREFS: PushPrefs = {
  departure: true,
  entry: true,
  itemSoon: true,
  sharing: true,
  alert: true,
  flight: true,
  docs: true,
};
