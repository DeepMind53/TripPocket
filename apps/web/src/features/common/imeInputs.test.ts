import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

/**
 * 한글 입력이 자모로 풀리던 문제 (2026-12-16 사용자 제보, 도시 축제 검색 "ㅌㅏㅇㅣㅂㅔㅇㅣ"):
 * 입력 칸의 값이 주소(?q=)를 거쳐 늦게 돌아오면 휴대폰 자판의 글자 조합이 끊긴다.
 * 테스트 환경에서는 주소가 바로 바뀌어 재현되지 않으므로, 코드에서 그런 연결을 찾아 막는다.
 * 또 Enter로 저장하는 칸은 조합 중 Enter를 빼야 한다 (shared/lib/keys.ts isSubmitEnter)
 */
const root = join(__dirname, '..', '..');
function files(dir: string): string[] {
  return readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    if (statSync(p).isDirectory()) return files(p);
    return /\.tsx$/.test(f) && !/\.test\.tsx$/.test(f) ? [p] : [];
  });
}
const sources = files(root).map((p) => ({
  path: relative(root, p).replace(/\\/g, '/'),
  text: readFileSync(p, 'utf8'),
}));

it('입력 칸 값을 주소 값으로 바로 채우지 않는다', () => {
  const bad: string[] = [];
  for (const { path, text } of sources) {
    const fromUrl = [...text.matchAll(/const (\w+) = (?:params|searchParams)\.get\(/g)].map(
      (m) => m[1]!,
    );
    for (const v of fromUrl)
      if (new RegExp(`value=\\{${v}\\}`).test(text)) bad.push(`${path}: value={${v}}`);
    if (/value=\{(?:params|searchParams)\.get\(/.test(text))
      bad.push(`${path}: value={params.get}`);
  }
  expect(bad).toEqual([]);
});

it('Enter로 저장하는 칸은 isSubmitEnter를 쓴다 (한글 조합 중 Enter 제외)', () => {
  const bad = sources
    .filter(({ path }) => path !== 'shared/lib/keys.ts')
    .filter(({ text }) => /key === 'Enter'/.test(text))
    .map(({ path }) => path);
  expect(bad).toEqual([]);
});
