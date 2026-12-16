import { uuidv7, type ParsedBackup } from '@trippocket/shared';

type Parsed = Extract<ParsedBackup, { ok: true }>;

/**
 * 다른 계정이 내보낸 파일을 합칠 때 모든 행 id를 새로 바꾼 사본 (2026-12-16 점검 Q4).
 * 같은 id면 서버가 남의 것으로 보고 거부해 내 계정·다른 기기로 가지 않는다.
 * id는 겹치지 않으므로 행 안의 참조(tripId·itemId·bookingId 등)도 글자 그대로 바꾼다.
 * 서버 버전(rev)·만든 사람(ownerId)은 뺀다 — 내 새 행이니까. 같은 파일을 두 번 가져오면 사본이 둘
 */
export function asCopy(parsed: Parsed, newId: () => string = () => uuidv7()): Parsed {
  const map = new Map<string, string>();
  for (const rows of Object.values(parsed.data)) for (const r of rows) map.set(r.id, newId());
  for (const p of parsed.photos) map.set(p.id, newId());
  const swap = <T>(row: T): T => {
    const text = JSON.stringify(row).replace(/"([^"\\]{1,80})"/g, (whole, id: string) =>
      map.has(id) ? `"${map.get(id)}"` : whole,
    );
    const out = JSON.parse(text) as T & { rev?: unknown; ownerId?: unknown };
    delete out.rev;
    delete out.ownerId;
    return out;
  };
  const data = {} as Parsed['data'];
  for (const [t, rows] of Object.entries(parsed.data))
    data[t as keyof Parsed['data']] = rows.map(swap);
  return { ...parsed, data, photos: parsed.photos.map(swap) };
}
