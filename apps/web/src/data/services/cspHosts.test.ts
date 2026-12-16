import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * 기기가 직접 부르는 외부 주소는 모두 운영 CSP connect-src 에 있어야 한다.
 * 빠지면 오류 없이 표시만 사라진다 (2026-12-16 점검 F02: 해변 파도)
 */
const dir = join(__dirname);
const headers = readFileSync(join(__dirname, '../../../public/_headers'), 'utf8');
const connect = /connect-src ([^;]+);/.exec(headers)![1]!.split(/\s+/);
const allowed = (host: string) =>
  connect.some((src) =>
    src.startsWith('https://*.')
      ? host.endsWith(src.slice('https://*'.length))
      : src === `https://${host}`,
  );

describe('CSP connect-src', () => {
  it('data/services 의 외부 주소가 모두 허용돼 있다', () => {
    const hosts = new Set<string>();
    for (const f of readdirSync(dir).filter((f) => f.endsWith('.ts') && !f.includes('.test.')))
      for (const m of readFileSync(join(dir, f), 'utf8').matchAll(/['`]https:\/\/([a-z0-9.-]+)\//g))
        hosts.add(m[1]!);
    expect(hosts.size).toBeGreaterThan(3);
    expect([...hosts].filter((h) => !allowed(h))).toEqual([]);
  });
});
