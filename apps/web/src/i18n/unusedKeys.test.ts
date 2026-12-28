/// <reference types="node" />
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { LABS } from '../data/labsStore';
import ko from './ko.json';

/**
 * 안 쓰는 문구 키가 쌓이지 않게 (2026-12-16 점검 X2 — 정식이 된 실험실 이름·설명 등 120여 개를 지웠다).
 * 키는 소스에 글자 그대로('a.b'), 또는 `a.b.${x}` 같은 앞부분으로 쓰여야 한다.
 * 예외: stats.names(통계 이름 표를 직접 읽음), labs.item.<id>(실험실 목록 LABS 에 있거나 글자 그대로 쓰일 때만)
 */
function keys(o: unknown, path = ''): string[] {
  if (typeof o === 'string') return [path];
  if (o && typeof o === 'object')
    return Object.entries(o).flatMap(([k, v]) => keys(v, path ? `${path}.${k}` : k));
  return [];
}

function sources(dir: string): string[] {
  return readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    if (statSync(p).isDirectory()) return p.endsWith('i18n') ? [] : sources(p);
    return /\.tsx?$/.test(f) ? [readFileSync(p, 'utf8')] : [];
  });
}

it('ko.json 키는 모두 어딘가에서 쓴다', () => {
  const src = sources(join(__dirname, '..')).join('\n');
  const prefixes = [...src.matchAll(/`([a-zA-Z0-9_.]+)\$\{/g)]
    .map((m) => m[1]!)
    // 점이 없는 앞부분(`tool${n}` 등)은 문구 키가 아니라 다른 글자 — 받아 주면 안 쓰는 키를 놓친다
    .filter((p) => p.includes('.'));
  // 따옴표로 감싼 키 모양 글자를 한 번에 모아 둔다 (키마다 소스를 다시 훑으면 PC가 바쁠 때 시간 초과, 2026-12-28)
  const quoted = new Set([...src.matchAll(/(?<=(['"`]))[a-zA-Z0-9_.-]+(?=\1)/g)].map((m) => m[0]));
  const labs: readonly string[] = LABS;
  const unused = keys(ko).filter((k) => {
    if (k.startsWith('stats.names.')) return false;
    const base = k.replace(/_(one|other|zero|few|many|two)$/, '');
    if (quoted.has(base)) return false;
    const lab = /^labs\.item\.([^.]+)\./.exec(k);
    if (lab) return !labs.includes(lab[1]!);
    return !prefixes.some((p) => base.startsWith(p));
  });
  expect(unused).toEqual([]);
});
