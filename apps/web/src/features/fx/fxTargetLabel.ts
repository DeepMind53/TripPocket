import { HUNDRED_UNIT } from '@trippocket/shared';
import { t, type TKey } from '../../i18n';

/** 원화 환율 표시 단위 (엔화·동 등은 100) */
export const fxUnit = (code: string): number => (HUNDRED_UNIT.has(code) ? 100 : 1);

/** "일본 엔 100" · "미국 달러" — 이름표가 없으면 코드 */
export function fxTargetLabel(code: string): string {
  const key = `currencyName.${code}` as TKey;
  const named = t(key);
  const name = named !== key ? named : code;
  return fxUnit(code) === 100 ? `${name} 100` : name;
}

/** 짧은 단위 이름 "100엔" · "1달러" (환율 2주 흐름, 2026-12-15 사용자 요청) — 이름의 마지막 낱말 */
export function fxShortLabel(code: string): string {
  const key = `currencyName.${code}` as TKey;
  const named = t(key);
  const word = named !== key ? (named.split(' ').at(-1) ?? code) : ` ${code}`;
  return `${fxUnit(code)}${word}`;
}
