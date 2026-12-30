import { uuidv7, type ParsedBackup } from '@trippocket/shared';

type Parsed = Extract<ParsedBackup, { ok: true }>;

/** 옛 id → 새 id로 바꾸는 함수들. 행 안의 참조(tripId 등)와 "item:<id>"처럼 앞에 붙은 것도 바꾼다 */
export function idSwapper(map: ReadonlyMap<string, string>) {
  const swapId = (v: string): string => {
    const at = v.lastIndexOf(':') + 1;
    const id = map.get(v) ?? map.get(v.slice(at));
    return id === undefined ? v : map.has(v) ? id : v.slice(0, at) + id;
  };
  const swap = <T>(row: T): T => {
    // 글자째 찾아 바꾸면 따옴표·줄바꿈·긴 글 뒤의 id를 놓친다 — 값을 하나씩 본다
    const out = JSON.parse(JSON.stringify(row), (_k, v: unknown) =>
      typeof v === 'string' ? swapId(v) : v,
    ) as T & { rev?: unknown; ownerId?: unknown };
    delete out.rev;
    delete out.ownerId;
    return out;
  };
  return { swapId, swap };
}

/**
 * 다른 계정이 내보낸 파일을 합치거나 전체 바꾸기 할 때 모든 행 id를 새로 바꾼 사본 (2026-12-16 점검 Q4).
 * 같은 id면 서버가 남의 것으로 보고 거부해 내 계정·다른 기기로 가지 않는다.
 * id는 겹치지 않으므로 행 안의 참조(tripId·itemId·bookingId 등)도 값이 id와 똑같으면 바꾼다 ("item:<id>"처럼 앞에 붙은 것도).
 * 서버 버전(rev)·만든 사람(ownerId)은 뺀다 — 내 새 행이니까. 같은 파일을 두 번 가져오면 사본이 둘
 */
export function asCopy(parsed: Parsed, newId: () => string = () => uuidv7()): Parsed {
  const map = new Map<string, string>();
  const { swapId, swap } = idSwapper(map);
  for (const rows of Object.values(parsed.data)) for (const r of rows) map.set(r.id, newId());
  for (const p of parsed.photos) map.set(p.id, newId());
  const data = {} as Parsed['data'];
  for (const [t, rows] of Object.entries(parsed.data))
    data[t as keyof Parsed['data']] = rows.map(swap);
  return {
    ...parsed,
    data,
    // 공유 표시는 뺀다 — 서버 사진은 앞 계정이 앞 id로 올린 것
    photos: parsed.photos.map(({ sharedAt: _s, ...p }) => swap(p)),
    // 여행마다 둔 설정(준비물 분류 순서 등)의 여행 id도
    settings: parsed.settings.map((s) => ({ ...s, key: swapId(s.key) })),
  };
}
