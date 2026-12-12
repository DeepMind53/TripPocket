import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { CHECKED_DATES } from './checkedDates';
import { monthlyUpdateRequest } from './monthlyUpdate.ko';

const ROOT = join(__dirname, '../../../../..');

function tsFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    if (statSync(p).isDirectory()) return n === 'node_modules' ? [] : tsFiles(p);
    return /\.tsx?$/.test(n) && !/\.test\.tsx?$/.test(n) ? [p] : [];
  });
}

describe('월간 갱신 확인 날짜 (2026-12-12)', () => {
  it('코드의 *_CHECKED_AT 상수가 모두 목록에 있다 (새로 만들면 checkedDates.ts에 더하기)', () => {
    const found = ['packages/shared/src', 'apps/web/src', 'apps/server/src']
      .flatMap((d) => tsFiles(join(ROOT, d)))
      .flatMap((f) =>
        [...readFileSync(f, 'utf8').matchAll(/export const (\w+_CHECKED_AT)\s*=/g)].map(
          (m) => m[1],
        ),
      );
    expect(found.length).toBeGreaterThan(5);
    const listed = new Set(CHECKED_DATES.map((d) => d.name));
    expect(found.filter((n) => !listed.has(n!))).toEqual([]);
  });

  it('요청문에 오늘 날짜와 날짜 목록이 들어간다', () => {
    const text = monthlyUpdateRequest('2026-12', '2026-12-31');
    expect(text).toContain('오늘 2026-12-31');
    expect(text).toContain('값을 2026-12-31로 바꾼다');
    for (const d of CHECKED_DATES) expect(text).toContain(d.name);
  });
});
