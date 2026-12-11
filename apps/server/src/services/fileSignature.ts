/**
 * 올린 파일의 실제 내용이 알린 형식과 같은지 첫 바이트(파일 서명)로 확인한다 (2026-12-12 보안 점검, OWASP File Upload).
 * 형식 이름(Content-Type)은 보내는 쪽이 마음대로 정하므로, 이름만 이미지로 바꾼 HTML·스크립트·실행 파일을 막는다.
 * 저장한 파일은 늘 알린 형식 + nosniff + CSP default-src 'none'으로만 내려 주므로 서명 검사는 겹친 방어다
 */
const ascii = (buf: Buffer, start: number, end: number) =>
  buf.subarray(start, end).toString('latin1');

/** HEIF 계열 ftyp 브랜드 (아이폰 사진) */
const HEIF_BRANDS = new Set([
  'heic',
  'heix',
  'hevc',
  'hevx',
  'heim',
  'heis',
  'hevm',
  'hevs',
  'mif1',
  'msf1',
]);

const CHECKS: Record<string, (b: Buffer) => boolean> = {
  'image/jpeg': (b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff,
  'image/png': (b) => ascii(b, 0, 8) === '\x89PNG\r\n\x1a\n',
  'image/gif': (b) => ascii(b, 0, 6) === 'GIF87a' || ascii(b, 0, 6) === 'GIF89a',
  'image/webp': (b) => ascii(b, 0, 4) === 'RIFF' && ascii(b, 8, 12) === 'WEBP',
  'image/heic': (b) => ascii(b, 4, 8) === 'ftyp' && HEIF_BRANDS.has(ascii(b, 8, 12)),
  'image/heif': (b) => ascii(b, 4, 8) === 'ftyp' && HEIF_BRANDS.has(ascii(b, 8, 12)),
  // PDF는 앞에 쓰레기 바이트가 조금 붙는 경우가 있어 처음 1KB 안에서 찾는다 (PDF 규격이 허용)
  'application/pdf': (b) => ascii(b, 0, 1024).includes('%PDF-'),
};

/** 알린 형식(mime)과 내용이 맞으면 true. 모르는 형식은 false */
export function matchesSignature(mime: string, body: Buffer): boolean {
  const check = CHECKS[mime];
  return !!check && body.length >= 3 && check(body);
}
