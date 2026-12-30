/** 글로 정해지는 id (UUID v8) — 기기 여러 대가 따로 만들어도 같은 행이 되게. Dexie 거래 밖에서 부른다 */
export async function stableId(text: string): Promise<string> {
  const data = new TextEncoder().encode(text);
  const b = new Uint8Array(await crypto.subtle.digest('SHA-256', data)).slice(0, 16);
  b[6] = ((b[6] ?? 0) & 0x0f) | 0x80;
  b[8] = ((b[8] ?? 0) & 0x3f) | 0x80;
  const h = [...b].map((x) => x.toString(16).padStart(2, '0')).join('');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}
