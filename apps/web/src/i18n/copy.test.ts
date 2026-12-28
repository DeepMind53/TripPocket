/// <reference types="node" />
import { readdirSync, readFileSync } from 'node:fs';
import ko from './ko.json';

/**
 * 문구 규칙 (docs/20 §1.1): 한 줄 = 한 문장 → 문장 사이는 줄바꿈(\n), 줄 끝 마침표 없음.
 * 새 문구도 이 규칙을 따르게 (어기면 실패)
 */
function strings(o: unknown, path = ''): [string, string][] {
  if (typeof o === 'string') return [[path, o]];
  if (o && typeof o === 'object')
    return Object.entries(o).flatMap(([k, v]) => strings(v, path ? `${path}.${k}` : k));
  return [];
}

const midSentence = /(요|다|세요|니다)\. +\S/;
const trailingPeriod = /(요|다|세요|니다)\.(\n|$)/;

it('ko.json: 문장 사이는 줄바꿈, 줄 끝 마침표 없음', () => {
  const bad = strings(ko).filter(([, s]) => midSentence.test(s) || trailingPeriod.test(s));
  expect(bad.map(([k, s]) => `${k}: ${s}`)).toEqual([]);
});

it('공용 데이터 문구(필수 항목·수하물·건강 카드·교통·항공 등)도 같은 규칙 (docs/35 A12)', () => {
  const dir = '../../packages/shared/src/data/';
  // 자동 생성 도시 목록은 이름뿐이라 뺀다
  const files = readdirSync(dir).filter(
    (f) => f.endsWith('.ts') && !f.endsWith('.test.ts') && f !== 'placesGen.ts',
  );
  expect(files).toContain('essentials.ts');
  const bad = files.flatMap((f) => {
    const src = readFileSync(dir + f, 'utf8');
    // 소스 안의 "\n"(두 글자)을 실제 줄바꿈으로 바꿔 줄마다 본다
    return [...src.matchAll(/['`]([^'`\n]*[가-힣][^'`\n]*)['`]/g)]
      .map((m) => m[1]!.replaceAll('\\n', '\n'))
      .filter((s) => midSentence.test(s) || trailingPeriod.test(s))
      .map((s) => `${f}: ${s}`);
  });
  expect(bad).toEqual([]);
});

it('가운뎃점: 같은 종류 묶음은 붙이고, 다른 정보 나열만 띄운다 (docs/31 U7)', () => {
  // 띄운 " · " 양쪽이 모두 짧은 낱말(숫자 없음)이면 묶음 이름 — "일정·화면", "카페·맛집"
  // 예외: 관리자 통계 이름(나라 범위 · 결과 상태는 서로 다른 정보), 현지 정보 한 줄
  const allow = /^stats\.names\.|^localInfo\./;
  const bad = strings(ko).filter(
    ([k, s]) =>
      !allow.test(k) &&
      s.split('\n').some((line) => {
        const parts = line.split(' · ');
        return parts.length > 1 && parts.every((x) => x.length <= 6 && !/[0-9{]/.test(x));
      }),
  );
  expect(bad.map(([k, s]) => `${k}: ${s}`)).toEqual([]);
});

it('한 줄은 짧게 — 휴대폰 한 줄(한글 약 22자) 안쪽 (2026-12-29 사용자 요청)', () => {
  // 한글 1칸, 영문·숫자·기호 0.55칸으로 어림. 넣는 값({{…}})은 2글자로 본다
  const width = (line: string) =>
    [...line.replace(/\{\{\w+\}\}/g, '00')].reduce((n, c) => n + (c > '\u2000' ? 1 : 0.55), 0);
  // 예외: 줄일 수 없는 요금·한도 숫자, 현지 정보, 출처 표기, 외국어 문장
  const allow = /^(apiUsage|localInfo|phrases)\./;
  const bad = strings(ko).filter(
    ([k, s]) => !allow.test(k) && s.split('\n').some((line) => width(line) > 22),
  );
  expect(bad.map(([k, s]) => `${k}: ${s}`)).toEqual([]);
});
