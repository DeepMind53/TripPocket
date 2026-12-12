// 공공데이터포털 참고문서(xlsx)에서 작은 코드표를 만든다 — 외부 라이브러리 없이 (zip은 node:zlib로).
//   node scripts/gen-kr-codes.mjs beach   <기상청48_전국해수욕장_날씨_조회서비스_위경도.xlsx>
//     → src/data/krBeaches.ts   (기상청 전국 해수욕장 날씨 15102239 "참고문서" zip 안의 위경도 표)
//   node scripts/gen-kr-codes.mjs sigungu <한국관광공사_OpenAPI_관광지_시군구_코드정보_v1.0.xlsx>
//     → src/data/krSigungu.ts   (한국관광공사 관광지 집중률 15128555 "참고문서" zip 안의 시군구 코드표)
import { readFileSync, writeFileSync } from 'node:fs';
import { inflateRawSync } from 'node:zlib';

const [mode, file] = process.argv.slice(2);
if (!['beach', 'sigungu'].includes(mode) || !file) throw new Error('beach|sigungu <xlsx>');
const here = new URL('../src/data/', import.meta.url);

/** zip 안 파일 하나 (중앙 디렉터리로 찾는다) */
function unzip(buf, name) {
  let eocd = buf.length - 22;
  while (eocd >= 0 && buf.readUInt32LE(eocd) !== 0x06054b50) eocd--;
  let p = buf.readUInt32LE(eocd + 16);
  const count = buf.readUInt16LE(eocd + 10);
  for (let i = 0; i < count; i++) {
    const method = buf.readUInt16LE(p + 10);
    const size = buf.readUInt32LE(p + 20);
    const nameLen = buf.readUInt16LE(p + 28);
    const extra = buf.readUInt16LE(p + 30);
    const comment = buf.readUInt16LE(p + 32);
    const local = buf.readUInt32LE(p + 42);
    const n = buf.toString('utf8', p + 46, p + 46 + nameLen);
    if (n === name) {
      const start = local + 30 + buf.readUInt16LE(local + 26) + buf.readUInt16LE(local + 28);
      const data = buf.subarray(start, start + size);
      return (method === 8 ? inflateRawSync(data) : data).toString('utf8');
    }
    p += 46 + nameLen + extra + comment;
  }
  return '';
}

const unxml = (s) =>
  s
    .replace(/<[^>]+>/g, '')
    .replaceAll('&lt;', '<')
    .replaceAll('&gt;', '>')
    .replaceAll('&quot;', '"')
    .replaceAll('&apos;', "'")
    .replaceAll('&amp;', '&');

/** 첫 시트 → 행마다 { A: 값, B: 값 … } */
function sheetRows(path) {
  const buf = readFileSync(path);
  const shared = [...unzip(buf, 'xl/sharedStrings.xml').matchAll(/<si>([\s\S]*?)<\/si>/g)].map(
    (m) => unxml(m[1]),
  );
  const xml = unzip(buf, 'xl/worksheets/sheet1.xml');
  return [...xml.matchAll(/<row[^>]*>([\s\S]*?)<\/row>/g)].map((r) => {
    const row = {};
    for (const c of r[1].matchAll(/<c r="([A-Z]+)\d+"([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      const v = /<v>([\s\S]*?)<\/v>/.exec(c[3] ?? '')?.[1];
      const inline = /<is>([\s\S]*?)<\/is>/.exec(c[3] ?? '')?.[1];
      row[c[1]] = /t="s"/.test(c[2])
        ? shared[Number(v)]
        : v !== undefined
          ? unxml(v)
          : unxml(inline ?? '');
    }
    return row;
  });
}

const rows = sheetRows(file).slice(1);
const clean = (s) =>
  String(s ?? '')
    .replace(/\s+/g, ' ')
    .trim();
const fixed = (n) => String(Math.round(Number(n) * 10000) / 10000);

if (mode === 'beach') {
  // 열: B 번호 · C 해수욕장 이름 · F 경도 · G 위도
  const lines = rows
    .filter((r) => /^\d+$/.test(clean(r.B)) && clean(r.C))
    .map((r) => `${clean(r.B)},${clean(r.C).replaceAll(',', ' ')},${fixed(r.G)},${fixed(r.F)}`);
  writeFileSync(
    new URL('krBeaches.ts', here),
    `// 자동 생성 파일 — 고치지 말고 scripts/gen-kr-codes.mjs beach 를 다시 실행하세요.
// 출처: 기상청 전국 해수욕장 날씨 조회서비스 (공공데이터포털 15102239) 참고문서 위경도 표.
// 줄 = "해수욕장 번호(beach_num),이름,위도,경도" — ${lines.length}곳

export const KR_BEACHES = \`${lines.join('\n')}\`;
`,
  );
} else {
  // 열: A 시도 코드 · B 시도 이름 · C 시군구 코드 · D 시군구 이름
  const lines = rows
    .filter((r) => /^\d{2}$/.test(clean(r.A)) && /^\d{5}$/.test(clean(r.C)))
    .map((r) => `${clean(r.C)},${clean(r.B)},${clean(r.D)}`);
  writeFileSync(
    new URL('krSigungu.ts', here),
    `// 자동 생성 파일 — 고치지 말고 scripts/gen-kr-codes.mjs sigungu 를 다시 실행하세요.
// 출처: 한국관광공사 관광지 집중률 방문자 추이 예측 (공공데이터포털 15128555) 참고문서 시군구 코드표.
// 줄 = "시군구 코드(앞 두 자리 = 시도 코드),시도 이름,시군구 이름" — ${lines.length}곳

export const KR_SIGUNGU = \`${lines.join('\n')}\`;
`,
  );
}
