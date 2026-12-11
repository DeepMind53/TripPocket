import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { CORE_NS } from './coreNs';
import ko from './ko.json';

// 첫 화면 파일(main.tsx에서 정적 import로 닿는 파일)이 쓰는 문구 묶음은 모두 첫 화면 묶음에 있어야 한다
const SRC = resolve(import.meta.dirname, '..');

function resolveImport(from: string, spec: string): string | null {
  const base = resolve(dirname(from), spec);
  for (const c of [
    base,
    `${base}.ts`,
    `${base}.tsx`,
    join(base, 'index.ts'),
    join(base, 'index.tsx'),
  ])
    if (/\.tsx?$/.test(c) && existsSync(c)) return c;
  return null;
}

function firstScreenFiles(): string[] {
  const seen = new Set<string>();
  const visit = (file: string) => {
    if (seen.has(file)) return;
    seen.add(file);
    const code = readFileSync(file, 'utf8');
    // import type·import()는 제외 (나중에 받는 파일)
    for (const m of code.matchAll(
      /^\s*(?:import|export)\s+(?!type\b)(?:[^;]*?\sfrom\s+)?['"](\.[^'"]+)['"]/gm,
    )) {
      const next = resolveImport(file, m[1]!);
      if (next) visit(next);
    }
  };
  visit(join(SRC, 'main.tsx'));
  return [...seen];
}

describe('첫 화면 문구 묶음 (i18n/coreNs.ts)', () => {
  it('첫 화면 파일이 쓰는 묶음은 모두 들어 있다', () => {
    const files = firstScreenFiles();
    expect(files.length).toBeGreaterThan(50);
    const missing = new Set<string>();
    for (const f of files) {
      const code = readFileSync(f, 'utf8');
      for (const m of code.matchAll(/['"`]([a-zA-Z]+)\.[\w.${}]+['"`]/g)) {
        const ns = m[1]!;
        if (ns in ko && !CORE_NS.includes(ns)) missing.add(`${ns} (${f.slice(SRC.length + 1)})`);
      }
    }
    expect([...missing]).toEqual([]);
  });

  it('목록의 묶음은 ko.json에 있다', () => {
    expect(CORE_NS.filter((ns) => !(ns in ko))).toEqual([]);
  });
});
