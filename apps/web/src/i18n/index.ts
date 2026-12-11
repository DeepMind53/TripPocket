import { useSyncExternalStore } from 'react';
import core from 'virtual:ko-core';
import type ko from './ko.json';

/**
 * 화면 문구 (한국어 우선, docs/08 A3). i18next 대신 직접 만든 작은 함수 — 번들 크기 약 18KB 절약.
 * - 키는 ko.json 구조에서 자동으로 만들어진 타입이라, 없는 키는 타입 검사에서 걸린다.
 * - {{name}} 자리에 값을 넣는다. React가 화면에 넣을 때 이스케이프하므로 여기서는 하지 않는다.
 * - 영어를 추가할 때는 en.json을 같은 구조로 만들고 언어 선택만 붙이면 된다.
 * - ko.json은 둘로 나눠 싣는다 (2026-12-11): 첫 화면 묶음(coreNs.ts)만 먼저, 나머지는 loadAllText()로.
 *   나중에 여는 화면은 나머지를 받은 뒤 그린다 (app/router.tsx). 그 전에 없는 문구를 찾으면 빈칸 → 받은 뒤 다시 그린다
 */
type Leaves<T, P extends string = ''> = {
  [K in keyof T & string]: T[K] extends string ? `${P}${K}` : Leaves<T[K], `${P}${K}.`>;
}[keyof T & string];

export type TKey = Leaves<typeof ko>;
export type TVars = Record<string, string | number>;

let dict: Record<string, unknown> = core;
let ready = false;
let loading: Promise<void> | undefined;
const listeners = new Set<() => void>();

/** 나머지 문구 받기 (한 번만). 실패하면 다음에 다시 */
export function loadAllText(): Promise<void> {
  loading ??= import('virtual:ko-rest').then(
    (m) => {
      dict = { ...dict, ...m.default };
      ready = true;
      found.clear();
      listeners.forEach((l) => l());
    },
    (e: unknown) => {
      loading = undefined;
      throw e;
    },
  );
  return loading;
}

/** 지금 실린 문구 전체 (관찰 기록이 버튼 글자 → 문구 키로 바꿀 때, ADR-0015) */
export const allText = (): Record<string, unknown> => dict;

/** 찾은 문구 기억 — 화면마다 같은 키를 수백 번 찾는다 */
const found = new Map<string, string>();

function lookup(key: string): string {
  const hit = found.get(key);
  if (hit !== undefined) return hit;
  let node: unknown = dict;
  for (const part of key.split('.')) {
    node = (node as Record<string, unknown> | undefined)?.[part];
  }
  if (typeof node !== 'string' && !ready) {
    // 첫 화면 묶음에 없는 문구 — 받은 뒤 다시 그린다 (빈칸은 기억하지 않음)
    if (import.meta.env.DEV)
      console.warn(`[i18n] 첫 화면 묶음에 없는 문구: ${key} (i18n/coreNs.ts)`);
    void loadAllText().catch(() => {});
    return '';
  }
  const text = typeof node === 'string' ? node : key;
  found.set(key, text);
  return text;
}

export function t(key: TKey, vars?: TVars): string {
  const text = lookup(key);
  return vars
    ? text.replace(/\{\{(\w+)\}\}/g, (_, name: string) => String(vars[name] ?? ''))
    : text;
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};
const isReady = () => ready;

/** 컴포넌트에서 쓰는 형태 (기존 react-i18next와 같은 모양). 나머지 문구가 오면 다시 그린다 */
export function useTranslation() {
  useSyncExternalStore(subscribe, isReady, isReady);
  return { t };
}

const i18n = { t };
export default i18n;
