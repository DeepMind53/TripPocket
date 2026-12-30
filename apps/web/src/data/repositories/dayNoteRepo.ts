import { uuidv7, type DayNote } from '@trippocket/shared';
import { loadSchemas } from './schemas';
import { nowIso } from '../clock';
import { db, toDomain } from '../db';
import { DAY_NOTE_MAX } from '../../domain/dayNotes';
import { parseKeeping } from './parseKeeping';

/**
 * 내 하루 한 줄 기록 (2026-11-25 사용자 요청 — 계정마다 따로): 여행·날짜마다 한 줄.
 * 공유 여행이어도 나만 보고 나만 동기화한다 (서버가 내 것만 내려줌). 보기 전용 여행에서도 쓸 수 있다
 */
const byWritten = (a: DayNote, b: DayNote) =>
  a.date.localeCompare(b.date) ||
  a.createdAt.localeCompare(b.createdAt) ||
  a.id.localeCompare(b.id);

/**
 * 두 기기가 오프라인에서 같은 날에 따로 쓰면 줄이 둘이다 — 쓴 차례로 이어 한 줄로 보여 준다 (2026-12-30 사용자 결정).
 * 글이 같으면 한 번만
 */
function joinSameDay(notes: DayNote[]): DayNote[] {
  const out = new Map<string, DayNote>();
  for (const n of [...notes].sort(byWritten)) {
    const key = `${n.tripId}|${n.date}`;
    const cur = out.get(key);
    if (!cur) out.set(key, n);
    else if (!cur.text.includes(n.text)) out.set(key, { ...cur, text: `${cur.text} ${n.text}` });
  }
  return [...out.values()];
}

/** 한 줄(140자)을 넘는 글은 띄어쓰기에서 나눈다 — 이어 보인 긴 글을 고쳐도 잘리지 않게 */
function splitText(text: string): string[] {
  const out: string[] = [];
  for (let rest = text; rest;) {
    const space = rest.lastIndexOf(' ', DAY_NOTE_MAX);
    const cut = rest.length <= DAY_NOTE_MAX ? rest.length : space > 0 ? space : DAY_NOTE_MAX;
    out.push(rest.slice(0, cut).trim());
    rest = rest.slice(cut).trim();
  }
  return out;
}

export const dayNoteRepo = {
  /** 여행의 내 기록, 날짜 순 */
  async listByTrip(tripId: string): Promise<DayNote[]> {
    const rows = await db.dayNotes
      .where('tripId')
      .equals(tripId)
      .filter((r) => !r.deletedAt)
      .toArray();
    return joinSameDay(rows.map(toDomain));
  },

  /** 모든 여행의 내 기록 (기록 탭), 날짜 순 */
  async listAll(): Promise<DayNote[]> {
    const rows = await db.dayNotes.filter((r) => !r.deletedAt).toArray();
    return joinSameDay(rows.map(toDomain));
  },

  /** 그 날짜의 한 줄 바꾸기. 앞뒤 공백·줄바꿈은 한 칸으로, 빈 글이면 지운다 */
  async set(tripId: string, date: string, text: string): Promise<void> {
    const { DayNoteSchema } = await loadSchemas();
    const clean = text.replace(/\s+/g, ' ').trim();
    await db.transaction('rw', db.dayNotes, async () => {
      const rows = await db.dayNotes
        .where('[tripId+date]')
        .equals([tripId, date])
        .filter((r) => !r.deletedAt)
        .toArray();
      rows.sort(byWritten);
      const now = nowIso();
      // 같은 날짜 줄이 둘 이상이면 보이던 글(이어 붙인 것)을 하나로 모은다. 140자를 넘을 때만 다음 줄에 이어 둔다
      const parts = splitText(clean);
      for (const r of rows.slice(parts.length))
        await db.dayNotes.put({ ...r, deletedAt: now, updatedAt: now, dirty: 1 });
      for (const [i, part] of parts.entries()) {
        const keep = rows[i];
        const note = parseKeeping(DayNoteSchema, {
          ...(keep ? toDomain(keep) : { id: uuidv7(), createdAt: now }),
          tripId,
          date,
          text: part,
          updatedAt: now,
        });
        await db.dayNotes.put({ ...note, dirty: 1 });
      }
    });
  },
};
